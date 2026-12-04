import { query, withTransaction } from '../config/db.js';
import { calculateTotals, getOrCreateCartId } from './cartModel.js';
import { evaluateCouponForSubtotal } from './couponModel.js';
import { getStoreSettings } from './settingsModel.js';
import {
  appendInventoryMovement,
  computeAvailableQty,
  ensureInventoryLevelRow,
  expireStaleReservationsModel,
  getDefaultLocationId,
  syncCatalogAvailableStock,
} from './inventoryModel.js';
import {
  appendPaymentAttempt,
  findPaymentAttemptsByOrderId,
  findReturnsByOrderId,
  findShipmentsByOrderId,
} from './fulfillmentModel.js';
import AppError from '../utils/AppError.js';

function mapOrderItem(row) {
  return {
    id: row.id,
    productId: row.product_id,
    variantId: row.variant_id || null,
    variantTitle: row.variant_title_snapshot || null,
    variantOptions: row.variant_options_snapshot || null,
    productName: row.product_name_snapshot,
    sku: row.product_sku_snapshot,
    primaryImage: row.product_image_snapshot,
    unitPrice: Number(row.unit_price_snapshot),
    quantity: row.quantity,
    lineTotal: Number(row.line_total),
  };
}

function mapPayment(row) {
  if (!row || !row.payment_id) return null;
  return {
    id: row.payment_id,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    amount: Number(row.payment_amount),
    refundedAmount: Number(row.payment_refunded_amount || 0),
    transactionRef: row.transaction_ref,
    collectedAt: row.payment_collected_at || null,
    paidAt: row.paid_at,
    createdAt: row.payment_created_at,
  };
}

function mapOrder(
  row,
  items = [],
  payment = null,
  { paymentAttempts = [], shipments = [], returns = [] } = {}
) {
  if (!row) return null;
  return {
    id: row.id,
    orderNumber: row.order_number,
    userId: row.user_id,
    idempotencyKey: row.idempotency_key || null,
    couponCode: row.coupon_code || null,
    customerName: row.customer_name || null,
    customerEmail: row.customer_email || null,
    status: row.status,
    fulfillmentStatus: row.fulfillment_status || 'unfulfilled',
    returnStatus: row.return_status || 'none',
    subtotal: Number(row.subtotal),
    discountAmount: Number(row.discount_amount || 0),
    shippingFee: Number(row.shipping_fee),
    taxAmount: Number(row.tax_amount),
    totalAmount: Number(row.total_amount),
    shippingAddress: row.shipping_address_snapshot,
    notes: row.notes,
    itemsCount: row.items_count !== undefined ? Number(row.items_count) : items.length,
    items,
    payment,
    paymentAttempts,
    shipments,
    returns,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function generateOrderNumber(prefix = 'KM') {
  const cleanPrefix = String(prefix || 'KM').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'KM';
  const year = new Date().getFullYear();
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `${cleanPrefix}-${year}-${rand}`;
}

export async function commitOrderFulfillmentInventory(client, orderId, actorUserId = null) {
  const resRows = await client.query(
    `SELECT sr.*, p.name AS product_name, COALESCE(pv.sku, p.sku) AS sku, pv.title AS variant_title
     FROM stock_reservations sr
     JOIN products p ON p.id = sr.product_id
     LEFT JOIN product_variants pv ON pv.id = sr.variant_id
     WHERE sr.order_id = $1 AND sr.status = 'active'
     FOR UPDATE OF sr`,
    [orderId]
  );

  for (const r of resRows.rows) {
    const level = await ensureInventoryLevelRow(client, {
      locationId: r.location_id,
      productId: r.product_id,
      variantId: r.variant_id || null,
    });

    const prevOnHand = level.on_hand_quantity;
    const prevAvailable = computeAvailableQty(level);
    const deductQty = Math.min(r.quantity, prevOnHand);
    const releaseReserved = Math.min(r.quantity, level.reserved_quantity);
    const nextOnHand = prevOnHand - deductQty;
    const nextReserved = level.reserved_quantity - releaseReserved;
    const nextAvailable = Math.max(nextOnHand - nextReserved - level.unavailable_quantity, 0);

    await client.query(
      `UPDATE inventory_levels
       SET on_hand_quantity = $1,
           reserved_quantity = $2,
           updated_at = NOW()
       WHERE id = $3`,
      [nextOnHand, nextReserved, level.id]
    );

    await client.query(
      `UPDATE stock_reservations SET status = 'committed', updated_at = NOW() WHERE id = $1`,
      [r.id]
    );

    await appendInventoryMovement(client, {
      locationId: r.location_id,
      productId: r.product_id,
      variantId: r.variant_id || null,
      productNameSnapshot: r.variant_title
        ? `${r.product_name} (${r.variant_title})`
        : r.product_name,
      skuSnapshot: r.sku,
      movementType: 'fulfillment_deduction',
      quantityDelta: -deductQty,
      previousOnHand: prevOnHand,
      resultingOnHand: nextOnHand,
      reservedDelta: -releaseReserved,
      previousAvailable: prevAvailable,
      resultingAvailable: nextAvailable,
      reason: `Dispatched for order #${orderId}`,
      referenceType: 'order',
      referenceId: orderId,
      createdBy: actorUserId,
    });

    await syncCatalogAvailableStock(client, r.product_id, r.variant_id || null);
  }
}

export async function restoreOrderInventory(client, orderId, actorUserId = null) {
  const resRows = await client.query(
    `SELECT sr.*, p.name AS product_name, COALESCE(pv.sku, p.sku) AS sku, pv.title AS variant_title
     FROM stock_reservations sr
     JOIN products p ON p.id = sr.product_id
     LEFT JOIN product_variants pv ON pv.id = sr.variant_id
     WHERE sr.order_id = $1 AND sr.status IN ('active', 'committed')
     FOR UPDATE OF sr`,
    [orderId]
  );

  if (resRows.rows.length > 0) {
    for (const r of resRows.rows) {
      const level = await ensureInventoryLevelRow(client, {
        locationId: r.location_id,
        productId: r.product_id,
        variantId: r.variant_id || null,
      });

      const prevOnHand = level.on_hand_quantity;
      const prevAvailable = computeAvailableQty(level);
      const nameSnap = r.variant_title ? `${r.product_name} (${r.variant_title})` : r.product_name;

      if (r.status === 'active') {
        const releaseQty = Math.min(r.quantity, level.reserved_quantity);
        const nextReserved = level.reserved_quantity - releaseQty;
        const nextAvailable = Math.max(prevOnHand - nextReserved - level.unavailable_quantity, 0);

        await client.query(
          `UPDATE inventory_levels SET reserved_quantity = $1, updated_at = NOW() WHERE id = $2`,
          [nextReserved, level.id]
        );
        await appendInventoryMovement(client, {
          locationId: r.location_id,
          productId: r.product_id,
          variantId: r.variant_id || null,
          productNameSnapshot: nameSnap,
          skuSnapshot: r.sku,
          movementType: 'reservation_release',
          quantityDelta: 0,
          previousOnHand: prevOnHand,
          resultingOnHand: prevOnHand,
          reservedDelta: -releaseQty,
          previousAvailable: prevAvailable,
          resultingAvailable: nextAvailable,
          reason: `Reservation released on cancellation of order #${orderId}`,
          referenceType: 'order',
          referenceId: orderId,
          createdBy: actorUserId,
        });
      } else {
        const nextOnHand = prevOnHand + r.quantity;
        const nextAvailable = Math.max(
          nextOnHand - level.reserved_quantity - level.unavailable_quantity,
          0
        );
        await client.query(
          `UPDATE inventory_levels SET on_hand_quantity = $1, updated_at = NOW() WHERE id = $2`,
          [nextOnHand, level.id]
        );
        await appendInventoryMovement(client, {
          locationId: r.location_id,
          productId: r.product_id,
          variantId: r.variant_id || null,
          productNameSnapshot: nameSnap,
          skuSnapshot: r.sku,
          movementType: 'return_restock',
          quantityDelta: r.quantity,
          previousOnHand: prevOnHand,
          resultingOnHand: nextOnHand,
          previousAvailable: prevAvailable,
          resultingAvailable: nextAvailable,
          reason: `Restocked after cancellation of order #${orderId}`,
          referenceType: 'order',
          referenceId: orderId,
          createdBy: actorUserId,
        });
      }

      await client.query(
        `UPDATE stock_reservations SET status = 'released', released_at = NOW() WHERE id = $1`,
        [r.id]
      );
      await syncCatalogAvailableStock(client, r.product_id, r.variant_id || null);
    }
    return;
  }

  const itemsRes = await client.query(
    `SELECT oi.product_id, oi.variant_id, oi.quantity, oi.product_name_snapshot, oi.product_sku_snapshot
     FROM order_items oi WHERE oi.order_id = $1`,
    [orderId]
  );
  const defaultLocId = await getDefaultLocationId(client);

  for (const item of itemsRes.rows) {
    const level = await ensureInventoryLevelRow(client, {
      locationId: defaultLocId,
      productId: item.product_id,
      variantId: item.variant_id || null,
    });
    const prevOnHand = level.on_hand_quantity;
    const prevAvailable = computeAvailableQty(level);
    const nextOnHand = prevOnHand + item.quantity;

    await client.query(
      `UPDATE inventory_levels SET on_hand_quantity = $1, updated_at = NOW() WHERE id = $2`,
      [nextOnHand, level.id]
    );
    await appendInventoryMovement(client, {
      locationId: defaultLocId,
      productId: item.product_id,
      variantId: item.variant_id || null,
      productNameSnapshot: item.product_name_snapshot,
      skuSnapshot: item.product_sku_snapshot,
      movementType: 'return_restock',
      quantityDelta: item.quantity,
      previousOnHand: prevOnHand,
      resultingOnHand: nextOnHand,
      previousAvailable: prevAvailable,
      resultingAvailable: prevAvailable + item.quantity,
      reason: `Restocked legacy order #${orderId} upon cancellation`,
      referenceType: 'order',
      referenceId: orderId,
      createdBy: actorUserId,
    });
    await syncCatalogAvailableStock(client, item.product_id, item.variant_id || null);
  }
}

export async function createOrderFromCart({
  userId,
  shippingAddress,
  paymentMethod,
  notes = null,
  couponCode = null,
  idempotencyKey = null,
}) {
  const cleanIdempotencyKey = idempotencyKey ? String(idempotencyKey).trim() : null;
  if (cleanIdempotencyKey) {
    const existingRes = await query(
      `SELECT id FROM orders WHERE user_id = $1 AND idempotency_key = $2`,
      [userId, cleanIdempotencyKey]
    );
    if (existingRes.rows[0]) {
      const replayOrder = await findOrderById(existingRes.rows[0].id, userId);
      return { order: replayOrder, idempotentReplay: true };
    }
  }

  const createdOrderId = await withTransaction(async (client) => {
    await expireStaleReservationsModel(client);

    // Recheck idempotency inside transaction boundary for concurrency safety
    if (cleanIdempotencyKey) {
      const raceRes = await client.query(
        `SELECT id FROM orders WHERE user_id = $1 AND idempotency_key = $2 FOR UPDATE`,
        [userId, cleanIdempotencyKey]
      );
      if (raceRes.rows[0]) {
        return { existingOrderId: raceRes.rows[0].id };
      }
    }

    const settings = await getStoreSettings('default', client);
    const defaultLocId = await getDefaultLocationId(client);

    if (paymentMethod === 'cash_on_delivery' && !settings.enableCod) {
      throw new AppError(400, 'Cash on Delivery is currently disabled in store settings.');
    }
    if (paymentMethod === 'simulated_card' && !settings.enableSimulatedCard) {
      throw new AppError(400, 'Simulated Demo Card payment is currently disabled in store settings.');
    }

    const cartId = await getOrCreateCartId(userId, client);
    const [cartMetaRes, cartItemsRes] = await Promise.all([
      client.query(`SELECT coupon_id FROM carts WHERE id = $1`, [cartId]),
      client.query(
        `SELECT ci.id, ci.product_id, ci.variant_id, ci.quantity
         FROM cart_items ci
         WHERE ci.cart_id = $1
         ORDER BY ci.id ASC`,
        [cartId]
      ),
    ]);

    if (cartItemsRes.rows.length === 0) {
      throw new AppError(400, 'Your shopping cart is empty.');
    }

    const orderLines = [];
    const pendingReservations = [];
    let rawSubtotal = 0;

    for (const item of cartItemsRes.rows) {
      const prodRes = await client.query(
        `SELECT id, name, sku, price, stock_quantity, low_stock_threshold, status, is_active, deleted_at, has_variants
         FROM products
         WHERE id = $1
         FOR UPDATE`,
        [item.product_id]
      );

      const product = prodRes.rows[0];
      if (!product || product.status !== 'active' || !product.is_active || product.deleted_at !== null) {
        throw new AppError(400, 'One or more products in your cart are no longer available.');
      }

      let lineSku = product.sku;
      let linePrice = Number(product.price);
      let lineVariantId = null;
      let lineVariantTitle = null;
      let lineVariantOptions = null;
      let lineImageOverride = null;
      let expectedAvailableStock = product.stock_quantity;
      let itemLabel = product.name;
      let reorderPoint = product.low_stock_threshold ?? 5;

      if (item.variant_id) {
        const varRes = await client.query(
          `SELECT id, sku, title, option_values, price, stock_quantity, low_stock_threshold, image_url, is_active
           FROM product_variants
           WHERE id = $1 AND product_id = $2
           FOR UPDATE`,
          [item.variant_id, product.id]
        );
        const variant = varRes.rows[0];
        if (!variant || !variant.is_active) {
          throw new AppError(400, `A selected option for "${product.name}" is no longer available.`);
        }
        expectedAvailableStock = variant.stock_quantity;
        itemLabel = `${product.name} (${variant.title})`;
        lineSku = variant.sku;
        linePrice = Number(variant.price);
        lineVariantId = variant.id;
        lineVariantTitle = variant.title;
        lineVariantOptions = variant.option_values || null;
        lineImageOverride = variant.image_url || null;
        reorderPoint = variant.low_stock_threshold ?? product.low_stock_threshold ?? 5;
      } else if (product.has_variants) {
        throw new AppError(
          400,
          `Please remove "${product.name}" from your cart and select a variant option before checking out.`
        );
      }

      let levelsRes = await client.query(
        `SELECT il.*
         FROM inventory_levels il
         JOIN inventory_locations loc ON loc.id = il.location_id
         WHERE loc.is_active = TRUE
           AND il.product_id = $1
           AND il.variant_id IS NOT DISTINCT FROM $2
         ORDER BY loc.is_default DESC,
                  GREATEST(il.on_hand_quantity - il.reserved_quantity - il.unavailable_quantity, 0) DESC,
                  il.id ASC
         FOR UPDATE OF il`,
        [product.id, lineVariantId]
      );

      if (levelsRes.rows.length === 0) {
        await ensureInventoryLevelRow(client, {
          locationId: defaultLocId,
          productId: product.id,
          variantId: lineVariantId,
          initialOnHand: expectedAvailableStock,
          reorderPoint,
        });
        levelsRes = await client.query(
          `SELECT il.*
           FROM inventory_levels il
           WHERE il.location_id = $1 AND il.product_id = $2 AND il.variant_id IS NOT DISTINCT FROM $3
           FOR UPDATE`,
          [defaultLocId, product.id, lineVariantId]
        );
      }

      const totalLocAvailable = levelsRes.rows.reduce(
        (sum, row) => sum + computeAvailableQty(row),
        0
      );
      if (totalLocAvailable < item.quantity) {
        throw new AppError(
          400,
          `Insufficient stock for "${itemLabel}". Only ${totalLocAvailable} available.`
        );
      }

      let remainingToReserve = item.quantity;
      for (const lvl of levelsRes.rows) {
        if (remainingToReserve <= 0) break;
        const avail = computeAvailableQty(lvl);
        if (avail <= 0) continue;

        const take = Math.min(avail, remainingToReserve);
        await client.query(
          `UPDATE inventory_levels SET reserved_quantity = reserved_quantity + $1, updated_at = NOW() WHERE id = $2`,
          [take, lvl.id]
        );

        pendingReservations.push({
          locationId: lvl.location_id,
          productId: product.id,
          variantId: lineVariantId,
          productNameSnapshot: itemLabel,
          skuSnapshot: lineSku,
          quantity: take,
          previousOnHand: lvl.on_hand_quantity,
          previousAvailable: avail,
          resultingAvailable: avail - take,
        });
        remainingToReserve -= take;
      }

      await syncCatalogAvailableStock(client, product.id, lineVariantId);

      const imgRes = await client.query(
        `SELECT image_url
         FROM product_images
         WHERE product_id = $1
         ORDER BY is_primary DESC, sort_order ASC, id ASC
         LIMIT 1`,
        [product.id]
      );

      const lineTotal = Number((linePrice * item.quantity).toFixed(2));
      rawSubtotal += lineTotal;

      orderLines.push({
        productId: product.id,
        variantId: lineVariantId,
        variantTitle: lineVariantTitle,
        variantOptions: lineVariantOptions,
        name: product.name,
        sku: lineSku,
        primaryImage: lineImageOverride || imgRes.rows[0]?.image_url || null,
        unitPrice: linePrice,
        quantity: item.quantity,
        lineTotal,
      });
    }

    // Lock and validate coupon if applied on checkout payload or cart
    let appliedCoupon = null;
    let couponDiscountAmount = 0;
    let freeShippingOverride = false;

    const cartCouponId = cartMetaRes.rows[0]?.coupon_id || null;
    if (couponCode && String(couponCode).trim()) {
      const cRes = await client.query(
        `SELECT * FROM coupons WHERE UPPER(code) = UPPER($1) FOR UPDATE`,
        [String(couponCode).trim()]
      );
      const row = cRes.rows[0];
      const mapped = row
        ? {
            id: row.id,
            code: row.code,
            description: row.description,
            discountType: row.discount_type,
            discountValue: Number(row.discount_value),
            minOrderAmount: Number(row.min_order_amount),
            maxDiscountAmount:
              row.max_discount_amount !== null ? Number(row.max_discount_amount) : null,
            usageLimit: row.usage_limit !== null ? Number(row.usage_limit) : null,
            usageCount: Number(row.usage_count || 0),
            startsAt: row.starts_at,
            expiresAt: row.expires_at,
            isActive: row.is_active,
          }
        : null;
      const evaluated = evaluateCouponForSubtotal(mapped, rawSubtotal);
      appliedCoupon = evaluated.coupon;
      couponDiscountAmount = evaluated.discountAmount;
      freeShippingOverride = evaluated.freeShippingOverride;
    } else if (cartCouponId) {
      const cRes = await client.query(`SELECT * FROM coupons WHERE id = $1 FOR UPDATE`, [
        cartCouponId,
      ]);
      const row = cRes.rows[0];
      if (row) {
        try {
          const mapped = {
            id: row.id,
            code: row.code,
            description: row.description,
            discountType: row.discount_type,
            discountValue: Number(row.discount_value),
            minOrderAmount: Number(row.min_order_amount),
            maxDiscountAmount:
              row.max_discount_amount !== null ? Number(row.max_discount_amount) : null,
            usageLimit: row.usage_limit !== null ? Number(row.usage_limit) : null,
            usageCount: Number(row.usage_count || 0),
            startsAt: row.starts_at,
            expiresAt: row.expires_at,
            isActive: row.is_active,
          };
          const evaluated = evaluateCouponForSubtotal(mapped, rawSubtotal);
          appliedCoupon = evaluated.coupon;
          couponDiscountAmount = evaluated.discountAmount;
          freeShippingOverride = evaluated.freeShippingOverride;
        } catch {
          // If a previously attached cart coupon ceased meeting subtotal minimum, ignore silently on checkout
        }
      }
    }

    const { subtotal, discountAmount, shippingFee, taxAmount, totalAmount } = calculateTotals(
      rawSubtotal,
      settings,
      { discountAmount: couponDiscountAmount, freeShippingOverride }
    );
    const orderNumber = generateOrderNumber(settings.orderNumberPrefix);

    const orderRes = await client.query(
      `INSERT INTO orders (
         order_number, user_id, idempotency_key, coupon_id, coupon_code,
         status, fulfillment_status, return_status,
         subtotal, discount_amount, shipping_fee, tax_amount, total_amount,
         shipping_address_snapshot, notes
       )
       VALUES ($1, $2, $3, $4, $5, 'pending', 'unfulfilled', 'none', $6, $7, $8, $9, $10, $11, $12)
       RETURNING id`,
      [
        orderNumber,
        userId,
        cleanIdempotencyKey,
        appliedCoupon?.id || null,
        appliedCoupon?.code || null,
        subtotal,
        discountAmount,
        shippingFee,
        taxAmount,
        totalAmount,
        JSON.stringify(shippingAddress),
        notes ? notes.trim() : null,
      ]
    );
    const orderId = orderRes.rows[0].id;

    if (appliedCoupon) {
      await client.query(`UPDATE coupons SET usage_count = usage_count + 1 WHERE id = $1`, [
        appliedCoupon.id,
      ]);
    }

    for (const resv of pendingReservations) {
      await client.query(
        `INSERT INTO stock_reservations (
           location_id, product_id, variant_id, order_id, user_id, quantity, status, notes
         )
         VALUES ($1, $2, $3, $4, $5, $6, 'active', $7)`,
        [
          resv.locationId,
          resv.productId,
          resv.variantId,
          orderId,
          userId,
          resv.quantity,
          `Reserved for order ${orderNumber}`,
        ]
      );

      await appendInventoryMovement(client, {
        locationId: resv.locationId,
        productId: resv.productId,
        variantId: resv.variantId,
        productNameSnapshot: resv.productNameSnapshot,
        skuSnapshot: resv.skuSnapshot,
        movementType: 'reservation',
        quantityDelta: 0,
        previousOnHand: resv.previousOnHand,
        resultingOnHand: resv.previousOnHand,
        reservedDelta: resv.quantity,
        previousAvailable: resv.previousAvailable,
        resultingAvailable: resv.resultingAvailable,
        reason: `Stock reserved for order ${orderNumber}`,
        referenceType: 'order',
        referenceId: orderId,
        createdBy: userId,
      });
    }

    for (const line of orderLines) {
      await client.query(
        `INSERT INTO order_items (
           order_id, product_id, variant_id, product_name_snapshot, product_sku_snapshot,
           variant_title_snapshot, variant_options_snapshot, product_image_snapshot,
           unit_price_snapshot, quantity, line_total
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11)`,
        [
          orderId,
          line.productId,
          line.variantId,
          line.name,
          line.sku,
          line.variantTitle,
          line.variantOptions ? JSON.stringify(line.variantOptions) : null,
          line.primaryImage,
          line.unitPrice,
          line.quantity,
          line.lineTotal,
        ]
      );
    }

    const isSimulatedPaid = paymentMethod === 'simulated_card';
    const paymentStatus = isSimulatedPaid ? 'simulated_paid' : 'pending';
    const transactionRef = isSimulatedPaid ? `SIM-${orderNumber}` : `COD-${orderNumber}`;
    const paidAt = isSimulatedPaid ? new Date() : null;

    await client.query(
      `INSERT INTO payments (
         order_id, payment_method, payment_status, amount, refunded_amount, transaction_ref, paid_at
       )
       VALUES ($1, $2, $3, $4, 0.00, $5, $6)`,
      [orderId, paymentMethod, paymentStatus, totalAmount, transactionRef, paidAt]
    );

    await appendPaymentAttempt(client, {
      orderId,
      paymentMethod,
      status: paymentStatus,
      amount: totalAmount,
      providerReference: transactionRef,
      actorUserId: userId,
      notes: isSimulatedPaid
        ? 'Instant simulated demo card authorization captured'
        : 'Cash on Delivery scheduled for collection at delivery',
    });

    if (isSimulatedPaid) {
      await client.query(`UPDATE orders SET status = 'confirmed' WHERE id = $1`, [orderId]);
    }

    await client.query(`DELETE FROM cart_items WHERE cart_id = $1`, [cartId]);
    await client.query(`UPDATE carts SET coupon_id = NULL, updated_at = NOW() WHERE id = $1`, [
      cartId,
    ]);

    return { existingOrderId: orderId, created: true };
  });

  const order = await findOrderById(createdOrderId.existingOrderId, userId);
  return { order, idempotentReplay: !createdOrderId.created };
}

export async function findOrdersByUserId(userId, { page = 1, limit = 10, status } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 50);
  const safePage = Math.max(Number(page) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const conditions = ['o.user_id = $1'];
  const params = [userId];

  if (status) {
    params.push(status);
    conditions.push(`o.status = $${params.length}`);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const countRes = await query(
    `SELECT COUNT(*)::int AS total FROM orders o ${whereClause}`,
    params
  );
  const total = countRes.rows[0].total;

  params.push(safeLimit, offset);
  const limitIdx = params.length - 1;
  const offsetIdx = params.length;

  const ordersRes = await query(
    `SELECT o.*,
            p.id AS payment_id,
            p.payment_method,
            p.payment_status,
            p.amount AS payment_amount,
            p.refunded_amount AS payment_refunded_amount,
            p.transaction_ref,
            p.collected_at AS payment_collected_at,
            p.paid_at,
            p.created_at AS payment_created_at,
            COUNT(oi.id)::int AS items_count
     FROM orders o
     LEFT JOIN payments p ON p.order_id = o.id
     LEFT JOIN order_items oi ON oi.order_id = o.id
     ${whereClause}
     GROUP BY o.id, p.id
     ORDER BY o.created_at DESC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    params
  );

  const orders = ordersRes.rows.map((row) => mapOrder(row, [], mapPayment(row)));

  return {
    orders,
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(Math.ceil(total / safeLimit), 1),
    },
  };
}

export async function findOrderById(orderId, userId = null) {
  const conditions = ['o.id = $1'];
  const params = [orderId];

  if (userId !== null) {
    params.push(userId);
    conditions.push(`o.user_id = $2`);
  }

  const orderRes = await query(
    `SELECT o.*,
            u.full_name AS customer_name,
            u.email AS customer_email,
            p.id AS payment_id,
            p.payment_method,
            p.payment_status,
            p.amount AS payment_amount,
            p.refunded_amount AS payment_refunded_amount,
            p.transaction_ref,
            p.collected_at AS payment_collected_at,
            p.paid_at,
            p.created_at AS payment_created_at
     FROM orders o
     JOIN users u ON u.id = o.user_id
     LEFT JOIN payments p ON p.order_id = o.id
     WHERE ${conditions.join(' AND ')}`,
    params
  );

  const orderRow = orderRes.rows[0];
  if (!orderRow) return null;

  const [itemsRes, paymentAttempts, shipments, returns] = await Promise.all([
    query(`SELECT * FROM order_items WHERE order_id = $1 ORDER BY id ASC`, [orderRow.id]),
    findPaymentAttemptsByOrderId(orderRow.id),
    findShipmentsByOrderId(orderRow.id),
    findReturnsByOrderId(orderRow.id),
  ]);
  const items = itemsRes.rows.map(mapOrderItem);
  const payment = mapPayment(orderRow);

  return mapOrder(orderRow, items, payment, { paymentAttempts, shipments, returns });
}

export async function cancelOrderForUser(orderId, userId) {
  await withTransaction(async (client) => {
    const orderRes = await client.query(
      `SELECT o.id, o.status, o.user_id
       FROM orders o
       WHERE o.id = $1 AND o.user_id = $2
       FOR UPDATE`,
      [orderId, userId]
    );

    const order = orderRes.rows[0];
    if (!order) {
      throw new AppError(404, 'Order not found.');
    }

    if (order.status !== 'pending' && order.status !== 'confirmed') {
      throw new AppError(
        400,
        `Cannot cancel an order in "${order.status}" status. Only pending or confirmed orders may be cancelled.`
      );
    }

    await restoreOrderInventory(client, orderId, userId);

    await client.query(
      `UPDATE orders
       SET status = 'cancelled', fulfillment_status = 'cancelled', updated_at = NOW()
       WHERE id = $1`,
      [orderId]
    );

    const payRes = await client.query(`SELECT * FROM payments WHERE order_id = $1 FOR UPDATE`, [
      orderId,
    ]);
    const payRow = payRes.rows[0];
    if (payRow) {
      const wasSettled = ['simulated_paid', 'paid', 'collected'].includes(payRow.payment_status);
      const nextStatus = wasSettled ? 'refunded' : 'failed';
      const nextRefunded = wasSettled ? Number(payRow.amount) : Number(payRow.refunded_amount || 0);

      await client.query(
        `UPDATE payments
         SET payment_status = $1, refunded_amount = $2, updated_at = NOW()
         WHERE id = $3`,
        [nextStatus, nextRefunded, payRow.id]
      );

      await appendPaymentAttempt(client, {
        orderId,
        paymentMethod: payRow.payment_method,
        status: nextStatus,
        amount: Number(payRow.amount),
        providerReference: `CANC-${orderId}-${Date.now()}`,
        actorUserId: userId,
        notes: wasSettled
          ? 'Automatic refund recorded upon customer cancellation'
          : 'Unpaid payment voided upon customer cancellation',
      });
    }
  });

  return findOrderById(orderId, userId);
}
