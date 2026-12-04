import { query, withTransaction } from '../config/db.js';
import { DEFAULT_STORE_SETTINGS, getStoreSettings } from './settingsModel.js';
import {
  evaluateCouponForSubtotal,
  findCouponByCodeModel,
  findCouponByIdModel,
} from './couponModel.js';

export function calculateTotals(
  subtotal,
  settings = DEFAULT_STORE_SETTINGS,
  { discountAmount = 0, freeShippingOverride = false } = {}
) {
  const cleanSubtotal = Number(Number(subtotal || 0).toFixed(2));
  const cleanDiscount = Math.min(
    Math.max(Number(Number(discountAmount || 0).toFixed(2)), 0),
    cleanSubtotal
  );
  const discountedSubtotal = Math.max(
    Number((cleanSubtotal - cleanDiscount).toFixed(2)),
    0
  );

  const freeThreshold = Number(
    settings.freeShippingThreshold ?? DEFAULT_STORE_SETTINGS.freeShippingThreshold
  );
  const stdShippingFee = Number(
    settings.standardShippingFee ?? DEFAULT_STORE_SETTINGS.standardShippingFee
  );
  const taxRate = Number(settings.taxRate ?? DEFAULT_STORE_SETTINGS.taxRate);
  const taxInclusive = Boolean(settings.taxInclusive);

  const qualifiesFreeShipping =
    cleanSubtotal === 0 ||
    freeShippingOverride ||
    (freeThreshold > 0 && discountedSubtotal >= freeThreshold);
  const shippingFee = qualifiesFreeShipping ? 0 : stdShippingFee;

  let taxAmount = 0;
  let totalAmount = 0;
  if (taxInclusive) {
    taxAmount = Number((discountedSubtotal - discountedSubtotal / (1 + taxRate)).toFixed(2));
    totalAmount = Number((discountedSubtotal + shippingFee).toFixed(2));
  } else {
    taxAmount = Number((discountedSubtotal * taxRate).toFixed(2));
    totalAmount = Number((discountedSubtotal + shippingFee + taxAmount).toFixed(2));
  }

  return {
    subtotal: cleanSubtotal,
    discountAmount: cleanDiscount,
    shippingFee,
    taxAmount,
    totalAmount,
  };
}

export async function getOrCreateCartId(userId, dbClient = null) {
  const exec = dbClient ? dbClient.query.bind(dbClient) : query;
  const existing = await exec(`SELECT id FROM carts WHERE user_id = $1`, [userId]);
  if (existing.rows[0]) {
    return existing.rows[0].id;
  }

  const inserted = await exec(
    `INSERT INTO carts (user_id)
     VALUES ($1)
     ON CONFLICT (user_id) DO UPDATE SET updated_at = NOW()
     RETURNING id`,
    [userId]
  );
  return inserted.rows[0].id;
}

export async function getCartByUserId(userId) {
  const cartId = await getOrCreateCartId(userId);
  const [cartRowRes, itemsRes] = await Promise.all([
    query(`SELECT coupon_id FROM carts WHERE id = $1`, [cartId]),
    query(
      `SELECT ci.id AS item_id,
              ci.quantity,
              ci.variant_id,
              p.id AS product_id,
              p.name,
              p.slug,
              COALESCE(pv.sku, p.sku) AS sku,
              COALESCE(pv.price, p.price) AS price,
              COALESCE(pv.compare_at_price, p.compare_at_price) AS compare_at_price,
              CASE
                WHEN ci.variant_id IS NOT NULL THEN COALESCE(pv.stock_quantity, 0)
                ELSE p.stock_quantity
              END AS stock_quantity,
              p.status,
              p.is_active,
              p.deleted_at,
              pv.title AS variant_title,
              pv.option_values AS variant_options,
              pv.is_active AS variant_is_active,
              COALESCE(NULLIF(pv.image_url, ''), img.image_url) AS primary_image
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
       LEFT JOIN product_variants pv ON pv.id = ci.variant_id
       LEFT JOIN LATERAL (
         SELECT image_url
         FROM product_images pi
         WHERE pi.product_id = p.id
         ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC
         LIMIT 1
       ) img ON TRUE
       WHERE ci.cart_id = $1
       ORDER BY ci.created_at ASC, ci.id ASC`,
      [cartId]
    ),
  ]);

  const items = itemsRes.rows.map((row) => {
    const price = Number(row.price);
    const variantValid = row.variant_id === null || Boolean(row.variant_is_active);
    return {
      itemId: row.item_id,
      productId: row.product_id,
      variantId: row.variant_id || null,
      variantTitle: row.variant_title || null,
      variantOptions: row.variant_options || null,
      name: row.name,
      slug: row.slug,
      sku: row.sku,
      price,
      compareAtPrice: row.compare_at_price !== null ? Number(row.compare_at_price) : null,
      stockQuantity: row.stock_quantity,
      isAvailable:
        row.status === 'active' &&
        row.is_active &&
        row.deleted_at === null &&
        variantValid &&
        row.stock_quantity > 0,
      primaryImage: row.primary_image || null,
      quantity: row.quantity,
      lineTotal: Number((price * row.quantity).toFixed(2)),
    };
  });

  const settings = await getStoreSettings('default');
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const rawSubtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);

  let appliedCoupon = null;
  let discountAmount = 0;
  let freeShippingOverride = false;
  let couponMessage = null;

  const couponId = cartRowRes.rows[0]?.coupon_id || null;
  if (couponId && itemCount > 0) {
    const couponRow = await findCouponByIdModel(couponId);
    if (couponRow) {
      try {
        const evalRes = evaluateCouponForSubtotal(couponRow, rawSubtotal);
        appliedCoupon = {
          id: evalRes.coupon.id,
          code: evalRes.coupon.code,
          description: evalRes.coupon.description,
          discountType: evalRes.coupon.discountType,
          discountValue: evalRes.coupon.discountValue,
        };
        discountAmount = evalRes.discountAmount;
        freeShippingOverride = evalRes.freeShippingOverride;
      } catch (err) {
        couponMessage = err.message;
      }
    }
  }

  const totals = calculateTotals(rawSubtotal, settings, {
    discountAmount,
    freeShippingOverride,
  });

  return {
    cartId,
    items,
    itemCount,
    coupon: appliedCoupon,
    couponMessage,
    ...totals,
  };
}

export async function applyCouponToUserCartModel(userId, code) {
  const cart = await getCartByUserId(userId);
  if (cart.items.length === 0) {
    throw new Error('Add items to your cart before applying a promo code.');
  }

  const coupon = await findCouponByCodeModel(code);
  const evaluation = evaluateCouponForSubtotal(coupon, cart.subtotal);

  await query(`UPDATE carts SET coupon_id = $1, updated_at = NOW() WHERE id = $2`, [
    evaluation.coupon.id,
    cart.cartId,
  ]);
  return getCartByUserId(userId);
}

export async function removeCouponFromUserCartModel(userId) {
  const cartId = await getOrCreateCartId(userId);
  await query(`UPDATE carts SET coupon_id = NULL, updated_at = NOW() WHERE id = $1`, [cartId]);
  return getCartByUserId(userId);
}

export async function findCartItemByIdForUser(itemId, userId) {
  const res = await query(
    `SELECT ci.id,
            ci.cart_id,
            ci.product_id,
            ci.variant_id,
            ci.quantity,
            CASE
              WHEN ci.variant_id IS NOT NULL THEN COALESCE(pv.stock_quantity, 0)
              ELSE p.stock_quantity
            END AS stock_quantity,
            p.status,
            p.is_active,
            p.deleted_at,
            pv.is_active AS variant_is_active,
            CASE
              WHEN pv.title IS NOT NULL THEN p.name || ' (' || pv.title || ')'
              ELSE p.name
            END AS name
     FROM cart_items ci
     JOIN carts c ON c.id = ci.cart_id
     JOIN products p ON p.id = ci.product_id
     LEFT JOIN product_variants pv ON pv.id = ci.variant_id
     WHERE ci.id = $1 AND c.user_id = $2`,
    [itemId, userId]
  );
  return res.rows[0] || null;
}

export async function findCartItemByProductForUser(productId, userId, variantId = null) {
  const res = await query(
    `SELECT ci.id, ci.quantity
     FROM cart_items ci
     JOIN carts c ON c.id = ci.cart_id
     WHERE ci.product_id = $1
       AND c.user_id = $2
       AND ci.variant_id IS NOT DISTINCT FROM $3`,
    [productId, userId, variantId || null]
  );
  return res.rows[0] || null;
}

export async function upsertCartItemForUser(userId, productId, quantity, variantId = null) {
  await withTransaction(async (client) => {
    const cartId = await getOrCreateCartId(userId, client);
    const normalizedVariantId = variantId || null;

    const existing = await client.query(
      `SELECT id
       FROM cart_items
       WHERE cart_id = $1
         AND product_id = $2
         AND variant_id IS NOT DISTINCT FROM $3
       FOR UPDATE`,
      [cartId, productId, normalizedVariantId]
    );

    if (existing.rows[0]) {
      await client.query(`UPDATE cart_items SET quantity = $1 WHERE id = $2`, [
        quantity,
        existing.rows[0].id,
      ]);
    } else {
      await client.query(
        `INSERT INTO cart_items (cart_id, product_id, variant_id, quantity)
         VALUES ($1, $2, $3, $4)`,
        [cartId, productId, normalizedVariantId, quantity]
      );
    }
  });

  return getCartByUserId(userId);
}

export async function updateCartItemQuantityForUser(itemId, userId, quantity) {
  const res = await query(
    `UPDATE cart_items ci
     SET quantity = $1
     FROM carts c
     WHERE ci.id = $2 AND ci.cart_id = c.id AND c.user_id = $3
     RETURNING ci.id`,
    [quantity, itemId, userId]
  );
  if (res.rowCount === 0) return null;
  return getCartByUserId(userId);
}

export async function removeCartItemForUser(itemId, userId) {
  const res = await query(
    `DELETE FROM cart_items ci
     USING carts c
     WHERE ci.id = $1 AND ci.cart_id = c.id AND c.user_id = $2
     RETURNING ci.id`,
    [itemId, userId]
  );
  if (res.rowCount === 0) return null;
  return getCartByUserId(userId);
}

export async function clearCartForUser(userId) {
  const cartId = await getOrCreateCartId(userId);
  await query(`DELETE FROM cart_items WHERE cart_id = $1`, [cartId]);
  await query(`UPDATE carts SET coupon_id = NULL, updated_at = NOW() WHERE id = $1`, [cartId]);
  return getCartByUserId(userId);
}

export async function mergeItemsIntoUserCart(userId, guestItems) {
  await withTransaction(async (client) => {
    const cartId = await getOrCreateCartId(userId, client);

    for (const item of guestItems) {
      const prodRes = await client.query(
        `SELECT id, stock_quantity, status, is_active, deleted_at, has_variants
         FROM products
         WHERE id = $1`,
        [item.productId]
      );
      const product = prodRes.rows[0];
      if (!product || product.status !== 'active' || !product.is_active || product.deleted_at !== null) {
        continue;
      }

      let resolvedVariantId = item.variantId ? Number(item.variantId) : null;
      let availableStock = product.stock_quantity;

      if (resolvedVariantId) {
        const varRes = await client.query(
          `SELECT id, stock_quantity, is_active
           FROM product_variants
           WHERE id = $1 AND product_id = $2`,
          [resolvedVariantId, product.id]
        );
        const variant = varRes.rows[0];
        if (!variant || !variant.is_active || variant.stock_quantity <= 0) {
          continue;
        }
        availableStock = variant.stock_quantity;
      } else if (product.has_variants) {
        continue;
      } else if (availableStock <= 0) {
        continue;
      }

      const existingRes = await client.query(
        `SELECT id, quantity
         FROM cart_items
         WHERE cart_id = $1
           AND product_id = $2
           AND variant_id IS NOT DISTINCT FROM $3`,
        [cartId, item.productId, resolvedVariantId]
      );
      const existingRow = existingRes.rows[0];
      const currentQty = existingRow?.quantity || 0;
      const mergedQty = Math.min(currentQty + Number(item.quantity), availableStock);

      if (mergedQty > 0) {
        if (existingRow) {
          await client.query(`UPDATE cart_items SET quantity = $1 WHERE id = $2`, [
            mergedQty,
            existingRow.id,
          ]);
        } else {
          await client.query(
            `INSERT INTO cart_items (cart_id, product_id, variant_id, quantity)
             VALUES ($1, $2, $3, $4)`,
            [cartId, item.productId, resolvedVariantId, mergedQty]
          );
        }
      }
    }
  });

  return getCartByUserId(userId);
}
