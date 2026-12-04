import pool, { query, withTransaction } from '../config/db.js';
import AppError from '../utils/AppError.js';
import {
  appendInventoryMovement,
  computeAvailableQty,
  ensureInventoryLevelRow,
  getDefaultLocationId,
  syncCatalogAvailableStock,
} from './inventoryModel.js';
import { commitOrderFulfillmentInventory } from './orderModel.js';

function generateNumber(prefix) {
  const year = new Date().getFullYear();
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}-${year}-${rand}`;
}

export async function appendPaymentAttempt(
  client,
  { orderId, paymentMethod, status, amount, providerReference = null, actorUserId = null, notes = null }
) {
  const maxRes = await client.query(
    `SELECT COALESCE(MAX(attempt_number), 0)::int AS max_num FROM payment_attempts WHERE order_id = $1`,
    [orderId]
  );
  const nextAttempt = (maxRes.rows[0]?.max_num || 0) + 1;

  const res = await client.query(
    `INSERT INTO payment_attempts (
       order_id, payment_method, attempt_number, status, amount, provider_reference, actor_user_id, notes
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      orderId,
      paymentMethod,
      nextAttempt,
      status,
      amount,
      providerReference || null,
      actorUserId || null,
      notes || null,
    ]
  );
  return res.rows[0];
}

export async function findPaymentAttemptsByOrderId(orderId) {
  const res = await query(
    `SELECT pa.*, u.full_name AS actor_name
     FROM payment_attempts pa
     LEFT JOIN users u ON u.id = pa.actor_user_id
     WHERE pa.order_id = $1
     ORDER BY pa.attempt_number ASC, pa.id ASC`,
    [orderId]
  );
  return res.rows.map((r) => ({
    id: r.id,
    orderId: r.order_id,
    paymentMethod: r.payment_method,
    attemptNumber: r.attempt_number,
    status: r.status,
    amount: Number(r.amount),
    providerReference: r.provider_reference || null,
    actorName: r.actor_name || null,
    notes: r.notes || null,
    createdAt: r.created_at,
  }));
}

export async function findShipmentsByOrderId(orderId, dbClient = null) {
  const exec = dbClient ? dbClient.query.bind(dbClient) : query;
  const shipRes = await exec(
    `SELECT s.*, loc.name AS location_name, loc.code AS location_code
     FROM shipments s
     LEFT JOIN inventory_locations loc ON loc.id = s.location_id
     WHERE s.order_id = $1
     ORDER BY s.created_at ASC, s.id ASC`,
    [orderId]
  );
  if (shipRes.rows.length === 0) return [];

  const shipIds = shipRes.rows.map((s) => s.id);
  const itemsRes = await exec(
    `SELECT si.*, oi.product_id, oi.variant_id, oi.product_name_snapshot,
            oi.product_sku_snapshot, oi.variant_title_snapshot
     FROM shipment_items si
     JOIN order_items oi ON oi.id = si.order_item_id
     WHERE si.shipment_id = ANY($1::int[])
     ORDER BY si.id ASC`,
    [shipIds]
  );

  const itemsByShipment = new Map();
  for (const row of itemsRes.rows) {
    if (!itemsByShipment.has(row.shipment_id)) {
      itemsByShipment.set(row.shipment_id, []);
    }
    itemsByShipment.get(row.shipment_id).push({
      id: row.id,
      orderItemId: row.order_item_id,
      productId: row.product_id,
      variantId: row.variant_id || null,
      productName: row.product_name_snapshot,
      sku: row.product_sku_snapshot,
      variantTitle: row.variant_title_snapshot || null,
      quantity: row.quantity,
    });
  }

  return shipRes.rows.map((s) => ({
    id: s.id,
    orderId: s.order_id,
    shipmentNumber: s.shipment_number,
    carrier: s.carrier || null,
    trackingNumber: s.tracking_number || null,
    trackingUrl: s.tracking_url || null,
    locationId: s.location_id || null,
    locationName: s.location_name || null,
    status: s.status,
    notes: s.notes || null,
    shippedAt: s.shipped_at || null,
    deliveredAt: s.delivered_at || null,
    items: itemsByShipment.get(s.id) || [],
    createdAt: s.created_at,
  }));
}

export async function findReturnsByOrderId(orderId, dbClient = null) {
  const exec = dbClient ? dbClient.query.bind(dbClient) : query;
  const retRes = await exec(
    `SELECT r.*, loc.name AS restock_location_name, u.full_name AS customer_name, u.email AS customer_email
     FROM returns r
     LEFT JOIN inventory_locations loc ON loc.id = r.restock_location_id
     JOIN users u ON u.id = r.user_id
     WHERE r.order_id = $1
     ORDER BY r.created_at DESC, r.id DESC`,
    [orderId]
  );
  if (retRes.rows.length === 0) return [];

  const retIds = retRes.rows.map((r) => r.id);
  const itemsRes = await exec(
    `SELECT ri.*, oi.product_id, oi.variant_id, oi.product_name_snapshot,
            oi.product_sku_snapshot, oi.variant_title_snapshot
     FROM return_items ri
     JOIN order_items oi ON oi.id = ri.order_item_id
     WHERE ri.return_id = ANY($1::int[])
     ORDER BY ri.id ASC`,
    [retIds]
  );

  const itemsByReturn = new Map();
  for (const row of itemsRes.rows) {
    if (!itemsByReturn.has(row.return_id)) {
      itemsByReturn.set(row.return_id, []);
    }
    itemsByReturn.get(row.return_id).push({
      id: row.id,
      orderItemId: row.order_item_id,
      productId: row.product_id,
      variantId: row.variant_id || null,
      productName: row.product_name_snapshot,
      sku: row.product_sku_snapshot,
      variantTitle: row.variant_title_snapshot || null,
      quantity: row.quantity,
      unitRefundAmount: Number(row.unit_refund_amount),
    });
  }

  return retRes.rows.map((r) => ({
    id: r.id,
    rmaNumber: r.rma_number,
    orderId: r.order_id,
    userId: r.user_id,
    customerName: r.customer_name,
    customerEmail: r.customer_email,
    status: r.status,
    reason: r.reason,
    customerNotes: r.customer_notes || null,
    adminNotes: r.admin_notes || null,
    refundAmount: Number(r.refund_amount),
    restockLocationId: r.restock_location_id || null,
    restockLocationName: r.restock_location_name || null,
    restockCondition: r.restock_condition,
    reviewedAt: r.reviewed_at || null,
    refundedAt: r.refunded_at || null,
    items: itemsByReturn.get(r.id) || [],
    createdAt: r.created_at,
  }));
}

export async function collectCodPaymentModel(
  orderId,
  { actorUserId = null, reference = null, notes = null } = {}
) {
  return withTransaction(async (client) => {
    const payRes = await client.query(
      `SELECT p.*, o.order_number, o.status AS order_status
       FROM payments p
       JOIN orders o ON o.id = p.order_id
       WHERE p.order_id = $1
       FOR UPDATE OF p`,
      [orderId]
    );
    const payment = payRes.rows[0];
    if (!payment) {
      throw new AppError(404, 'Payment record not found for this order.');
    }
    if (payment.payment_method !== 'cash_on_delivery') {
      throw new AppError(400, 'Cash collection recording applies to Cash on Delivery orders only.');
    }
    if (payment.order_status === 'cancelled') {
      throw new AppError(400, 'Cannot collect payment on a cancelled order.');
    }
    if (payment.payment_status === 'collected' || payment.payment_status === 'paid') {
      throw new AppError(400, 'Cash payment has already been marked as collected.');
    }

    const ref = reference?.trim() || `CASH-COL-${payment.order_number}`;
    const updRes = await client.query(
      `UPDATE payments
       SET payment_status = 'collected',
           collected_by = $1,
           collected_at = NOW(),
           paid_at = COALESCE(paid_at, NOW()),
           notes = COALESCE($2, notes),
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [actorUserId, notes?.trim() || null, payment.id]
    );

    await appendPaymentAttempt(client, {
      orderId,
      paymentMethod: 'cash_on_delivery',
      status: 'collected',
      amount: Number(payment.amount),
      providerReference: ref,
      actorUserId,
      notes: notes?.trim() || 'COD cash payment collected upon delivery',
    });

    const row = updRes.rows[0];
    return {
      id: row.id,
      orderId: row.order_id,
      paymentMethod: row.payment_method,
      paymentStatus: row.payment_status,
      amount: Number(row.amount),
      refundedAmount: Number(row.refunded_amount || 0),
      collectedAt: row.collected_at,
      paidAt: row.paid_at,
    };
  });
}

export async function applyRefundToOrderPayment(
  client,
  { orderId, amount, actorUserId = null, notes = null }
) {
  const payRes = await client.query(`SELECT * FROM payments WHERE order_id = $1 FOR UPDATE`, [
    orderId,
  ]);
  const payment = payRes.rows[0];
  if (!payment) {
    throw new AppError(404, 'Order payment record not found.');
  }

  const paidStates = new Set(['simulated_paid', 'paid', 'collected', 'partially_refunded']);
  if (!paidStates.has(payment.payment_status)) {
    return payment;
  }

  const cleanAmount = Number(Number(amount || 0).toFixed(2));
  const currentRefunded = Number(payment.refunded_amount || 0);
  const maxRefundable = Number((Number(payment.amount) - currentRefunded).toFixed(2));
  if (cleanAmount <= 0 || cleanAmount > maxRefundable + 0.01) {
    throw new AppError(
      400,
      `Refund amount (${cleanAmount}) exceeds remaining refundable balance (${maxRefundable}).`
    );
  }

  const nextRefunded = Math.min(Number(payment.amount), Number((currentRefunded + cleanAmount).toFixed(2)));
  const isFullRefund = nextRefunded >= Number(payment.amount) - 0.01;
  const nextStatus = isFullRefund ? 'refunded' : 'partially_refunded';

  const upd = await client.query(
    `UPDATE payments
     SET refunded_amount = $1,
         payment_status = $2,
         updated_at = NOW()
     WHERE id = $3
     RETURNING *`,
    [nextRefunded, nextStatus, payment.id]
  );

  await appendPaymentAttempt(client, {
    orderId,
    paymentMethod: payment.payment_method,
    status: 'refunded',
    amount: cleanAmount,
    providerReference: `REF-${orderId}-${Date.now()}`,
    actorUserId,
    notes: notes?.trim() || `Refund issued (${nextStatus})`,
  });

  return upd.rows[0];
}

export async function createShipmentModel(
  orderId,
  {
    carrier = null,
    trackingNumber = null,
    trackingUrl = null,
    locationId = null,
    status = 'shipped',
    items = null,
    notes = null,
    actorUserId = null,
  }
) {
  return withTransaction(async (client) => {
    const ordRes = await client.query(`SELECT * FROM orders WHERE id = $1 FOR UPDATE`, [orderId]);
    const order = ordRes.rows[0];
    if (!order) {
      throw new AppError(404, 'Order not found.');
    }
    if (order.status === 'cancelled') {
      throw new AppError(400, 'Cannot create a shipment for a cancelled order.');
    }

    const orderItemsRes = await client.query(
      `SELECT oi.id, oi.quantity, oi.product_name_snapshot,
              COALESCE((
                SELECT SUM(si.quantity)
                FROM shipment_items si
                JOIN shipments s ON s.id = si.shipment_id
                WHERE si.order_item_id = oi.id AND s.status <> 'returned'
              ), 0)::int AS shipped_qty
       FROM order_items oi
       WHERE oi.order_id = $1
       ORDER BY oi.id ASC`,
      [orderId]
    );
    const itemsMap = new Map(orderItemsRes.rows.map((r) => [r.id, r]));

    let requestedItems = items;
    if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
      requestedItems = orderItemsRes.rows
        .map((r) => ({ orderItemId: r.id, quantity: r.quantity - r.shipped_qty }))
        .filter((r) => r.quantity > 0);
    }

    if (requestedItems.length === 0) {
      throw new AppError(400, 'All line items on this order are already allocated to shipments.');
    }

    for (const line of requestedItems) {
      const oi = itemsMap.get(Number(line.orderItemId));
      if (!oi) {
        throw new AppError(400, `Order item #${line.orderItemId} does not belong to this order.`);
      }
      const remaining = oi.quantity - oi.shipped_qty;
      if (line.quantity <= 0 || line.quantity > remaining) {
        throw new AppError(
          400,
          `Cannot allocate ${line.quantity} unit(s) of "${oi.product_name_snapshot}"; only ${remaining} remaining unshipped.`
        );
      }
    }

    const resolvedLocationId = locationId || (await getDefaultLocationId(client));
    const isDispatched = ['shipped', 'in_transit', 'delivered'].includes(status);
    const isDelivered = status === 'delivered';
    const shipmentNumber = generateNumber('SHP');

    const shpInsert = await client.query(
      `INSERT INTO shipments (
         order_id, shipment_number, carrier, tracking_number, tracking_url,
         location_id, status, notes, shipped_at, delivered_at, created_by
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        orderId,
        shipmentNumber,
        carrier?.trim() || null,
        trackingNumber?.trim() || null,
        trackingUrl?.trim() || null,
        resolvedLocationId,
        status,
        notes?.trim() || null,
        isDispatched ? new Date() : null,
        isDelivered ? new Date() : null,
        actorUserId,
      ]
    );
    const shipment = shpInsert.rows[0];

    for (const line of requestedItems) {
      await client.query(
        `INSERT INTO shipment_items (shipment_id, order_item_id, quantity)
         VALUES ($1, $2, $3)`,
        [shipment.id, line.orderItemId, line.quantity]
      );
    }

    // Recompute fulfillment_status cleanly across all non-returned shipments
    const aggRes = await client.query(
      `SELECT COALESCE(SUM(oi.quantity), 0)::int AS total_ordered,
              COALESCE(SUM(shipped.ship_sum), 0)::int AS total_shipped
       FROM order_items oi
       LEFT JOIN (
         SELECT si.order_item_id, SUM(si.quantity)::int AS ship_sum
         FROM shipment_items si
         JOIN shipments s ON s.id = si.shipment_id
         WHERE s.status <> 'returned'
         GROUP BY si.order_item_id
       ) shipped ON shipped.order_item_id = oi.id
       WHERE oi.order_id = $1`,
      [orderId]
    );
    const totalOrd = aggRes.rows[0].total_ordered;
    const totalShip = aggRes.rows[0].total_shipped;
    const nextFulfillmentStatus = totalShip >= totalOrd ? 'fulfilled' : 'partially_fulfilled';

    let nextOrderStatus = order.status;
    if (isDispatched) {
      await commitOrderFulfillmentInventory(client, orderId, actorUserId);
      if (isDelivered && nextFulfillmentStatus === 'fulfilled') {
        nextOrderStatus = 'delivered';
      } else if (['pending', 'confirmed', 'processing'].includes(order.status)) {
        nextOrderStatus = 'shipped';
      }
    } else if (order.status === 'pending' || order.status === 'confirmed') {
      nextOrderStatus = 'processing';
    }

    await client.query(
      `UPDATE orders
       SET fulfillment_status = $1, status = $2, updated_at = NOW()
       WHERE id = $3`,
      [nextFulfillmentStatus, nextOrderStatus, orderId]
    );

    return {
      shipmentId: shipment.id,
      shipmentNumber: shipment.shipment_number,
      fulfillmentStatus: nextFulfillmentStatus,
      orderStatus: nextOrderStatus,
    };
  });
}

export async function updateShipmentStatusModel(
  shipmentId,
  { status, carrier, trackingNumber, trackingUrl, notes, actorUserId = null }
) {
  return withTransaction(async (client) => {
    const shpRes = await client.query(`SELECT * FROM shipments WHERE id = $1 FOR UPDATE`, [
      shipmentId,
    ]);
    const shp = shpRes.rows[0];
    if (!shp) {
      throw new AppError(404, 'Shipment not found.');
    }

    const isDispatched = ['shipped', 'in_transit', 'delivered'].includes(status);
    const isDelivered = status === 'delivered';

    await client.query(
      `UPDATE shipments
       SET status = $1,
           carrier = COALESCE($2, carrier),
           tracking_number = COALESCE($3, tracking_number),
           tracking_url = COALESCE($4, tracking_url),
           notes = COALESCE($5, notes),
           shipped_at = CASE WHEN $6::boolean THEN COALESCE(shipped_at, NOW()) ELSE shipped_at END,
           delivered_at = CASE WHEN $7::boolean THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END,
           updated_at = NOW()
       WHERE id = $8`,
      [
        status,
        carrier !== undefined ? carrier?.trim() || null : null,
        trackingNumber !== undefined ? trackingNumber?.trim() || null : null,
        trackingUrl !== undefined ? trackingUrl?.trim() || null : null,
        notes !== undefined ? notes?.trim() || null : null,
        isDispatched,
        isDelivered,
        shipmentId,
      ]
    );

    if (isDispatched) {
      await commitOrderFulfillmentInventory(client, shp.order_id, actorUserId);

      const ordRes = await client.query(`SELECT status, fulfillment_status FROM orders WHERE id = $1 FOR UPDATE`, [
        shp.order_id,
      ]);
      const ord = ordRes.rows[0];
      if (ord && ord.status !== 'cancelled') {
        const remainingActiveRes = await client.query(
          `SELECT COUNT(*) FILTER (WHERE status NOT IN ('delivered', 'returned'))::int AS open_cnt
           FROM shipments WHERE order_id = $1`,
          [shp.order_id]
        );
        const allShipmentsDelivered = Number(remainingActiveRes.rows[0].open_cnt) === 0;

        let nextOrderStatus = ord.status;
        if (allShipmentsDelivered && ord.fulfillment_status === 'fulfilled') {
          nextOrderStatus = 'delivered';
        } else if (['pending', 'confirmed', 'processing'].includes(ord.status)) {
          nextOrderStatus = 'shipped';
        }
        await client.query(`UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2`, [
          nextOrderStatus,
          shp.order_id,
        ]);
      }
    }

    const shipments = await findShipmentsByOrderId(shp.order_id, client);
    return shipments.find((s) => s.id === shipmentId);
  });
}

export async function createReturnRequestModel(
  orderId,
  userId,
  { reason, customerNotes = null, items = [] }
) {
  const createdId = await withTransaction(async (client) => {
    const ordRes = await client.query(
      `SELECT id, user_id, status, subtotal, discount_amount
       FROM orders
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [orderId, userId]
    );
    const order = ordRes.rows[0];
    if (!order) {
      throw new AppError(404, 'Order not found.');
    }
    if (order.status !== 'delivered') {
      throw new AppError(
        400,
        'Returns can only be requested once the order has been delivered.'
      );
    }

    const orderItemsRes = await client.query(
      `SELECT oi.id, oi.quantity, oi.unit_price_snapshot, oi.product_name_snapshot,
              COALESCE((
                SELECT SUM(ri.quantity)
                FROM return_items ri
                JOIN returns r ON r.id = ri.return_id
                WHERE ri.order_item_id = oi.id AND r.status <> 'rejected'
              ), 0)::int AS already_returned_qty
       FROM order_items oi
       WHERE oi.order_id = $1`,
      [orderId]
    );
    const oiMap = new Map(orderItemsRes.rows.map((r) => [r.id, r]));

    const subtotal = Number(order.subtotal || 0);
    const discount = Number(order.discount_amount || 0);
    const effectiveRatio = subtotal > 0 ? Math.max((subtotal - discount) / subtotal, 0) : 1;

    let totalSuggestedRefund = 0;
    const preparedLines = [];

    for (const reqItem of items) {
      const oi = oiMap.get(Number(reqItem.orderItemId));
      if (!oi) {
        throw new AppError(400, `Order item #${reqItem.orderItemId} not found on this order.`);
      }
      const remaining = oi.quantity - oi.already_returned_qty;
      if (reqItem.quantity <= 0 || reqItem.quantity > remaining) {
        throw new AppError(
          400,
          `Cannot return ${reqItem.quantity} unit(s) of "${oi.product_name_snapshot}"; ${remaining} eligible.`
        );
      }

      const unitRefund = Number((Number(oi.unit_price_snapshot) * effectiveRatio).toFixed(2));
      totalSuggestedRefund += unitRefund * reqItem.quantity;
      preparedLines.push({
        orderItemId: oi.id,
        quantity: reqItem.quantity,
        unitRefund,
      });
    }

    totalSuggestedRefund = Number(totalSuggestedRefund.toFixed(2));
    const rmaNumber = generateNumber('RMA');
    const defaultLocId = await getDefaultLocationId(client);

    const retInsert = await client.query(
      `INSERT INTO returns (
         rma_number, order_id, user_id, status, reason, customer_notes,
         refund_amount, restock_location_id, restock_condition
       )
       VALUES ($1, $2, $3, 'requested', $4, $5, $6, $7, 'sellable')
       RETURNING id`,
      [
        rmaNumber,
        orderId,
        userId,
        reason.trim(),
        customerNotes?.trim() || null,
        totalSuggestedRefund,
        defaultLocId,
      ]
    );
    const returnId = retInsert.rows[0].id;

    for (const line of preparedLines) {
      await client.query(
        `INSERT INTO return_items (return_id, order_item_id, quantity, unit_refund_amount)
         VALUES ($1, $2, $3, $4)`,
        [returnId, line.orderItemId, line.quantity, line.unitRefund]
      );
    }

    await client.query(
      `UPDATE orders SET return_status = 'requested', updated_at = NOW() WHERE id = $1`,
      [orderId]
    );

    return returnId;
  });

  const all = await findReturnsByOrderId(orderId);
  return all.find((r) => r.id === createdId);
}

export async function fetchAdminReturnsModel({ status = 'all', page = 1, limit = 15 } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 15, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];
  if (status && status !== 'all') {
    params.push(status);
    conditions.push(`r.status = $${params.length}`);
  }
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await pool.query(`SELECT COUNT(*)::int AS total FROM returns r ${whereClause}`, params);
  const total = countRes.rows[0]?.total || 0;

  params.push(safeLimit, offset);
  const res = await pool.query(
    `SELECT r.*, o.order_number, u.full_name AS customer_name, u.email AS customer_email,
            loc.name AS restock_location_name
     FROM returns r
     JOIN orders o ON o.id = r.order_id
     JOIN users u ON u.id = r.user_id
     LEFT JOIN inventory_locations loc ON loc.id = r.restock_location_id
     ${whereClause}
     ORDER BY r.created_at DESC, r.id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  const returnIds = res.rows.map((r) => r.id);
  let itemsMap = new Map();
  if (returnIds.length > 0) {
    const itemsRes = await pool.query(
      `SELECT ri.*, oi.product_name_snapshot, oi.product_sku_snapshot, oi.variant_title_snapshot
       FROM return_items ri
       JOIN order_items oi ON oi.id = ri.order_item_id
       WHERE ri.return_id = ANY($1::int[])`,
      [returnIds]
    );
    for (const row of itemsRes.rows) {
      if (!itemsMap.has(row.return_id)) itemsMap.set(row.return_id, []);
      itemsMap.get(row.return_id).push({
        id: row.id,
        orderItemId: row.order_item_id,
        productName: row.product_name_snapshot,
        sku: row.product_sku_snapshot,
        variantTitle: row.variant_title_snapshot || null,
        quantity: row.quantity,
        unitRefundAmount: Number(row.unit_refund_amount),
      });
    }
  }

  return {
    returns: res.rows.map((r) => ({
      id: r.id,
      rmaNumber: r.rma_number,
      orderId: r.order_id,
      orderNumber: r.order_number,
      userId: r.user_id,
      customerName: r.customer_name,
      customerEmail: r.customer_email,
      status: r.status,
      reason: r.reason,
      customerNotes: r.customer_notes || null,
      adminNotes: r.admin_notes || null,
      refundAmount: Number(r.refund_amount),
      restockLocationId: r.restock_location_id || null,
      restockLocationName: r.restock_location_name || null,
      restockCondition: r.restock_condition,
      reviewedAt: r.reviewed_at || null,
      refundedAt: r.refunded_at || null,
      items: itemsMap.get(r.id) || [],
      createdAt: r.created_at,
    })),
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(Math.ceil(total / safeLimit), 1),
    },
  };
}

export async function processReturnAdminModel(
  returnId,
  { status, adminNotes = null, refundAmount = undefined, restockLocationId = null, restockCondition = 'sellable', actorUserId = null }
) {
  return withTransaction(async (client) => {
    const retRes = await client.query(`SELECT * FROM returns WHERE id = $1 FOR UPDATE`, [returnId]);
    const ret = retRes.rows[0];
    if (!ret) {
      throw new AppError(404, 'Return request not found.');
    }

    if (ret.status === 'rejected' || ret.status === 'refunded') {
      throw new AppError(400, `Return ${ret.rma_number} is already finalized (${ret.status}).`);
    }

    const effectiveLocationId =
      restockLocationId || ret.restock_location_id || (await getDefaultLocationId(client));
    const finalRefundAmount =
      refundAmount !== undefined && refundAmount !== null
        ? Number(refundAmount)
        : Number(ret.refund_amount);

    const needsRestock =
      (status === 'received' || status === 'refunded') &&
      ret.status !== 'received' &&
      ret.status !== 'refunded';

    if (needsRestock) {
      const itemsRes = await client.query(
        `SELECT ri.*, oi.product_id, oi.variant_id, oi.product_name_snapshot, oi.product_sku_snapshot
         FROM return_items ri
         JOIN order_items oi ON oi.id = ri.order_item_id
         WHERE ri.return_id = $1`,
        [returnId]
      );

      for (const item of itemsRes.rows) {
        const level = await ensureInventoryLevelRow(client, {
          locationId: effectiveLocationId,
          productId: item.product_id,
          variantId: item.variant_id || null,
        });

        const prevOnHand = level.on_hand_quantity;
        const prevAvailable = computeAvailableQty(level);
        const nextOnHand = prevOnHand + item.quantity;
        const isDamaged = restockCondition === 'damaged';
        const nextUnavailable = level.unavailable_quantity + (isDamaged ? item.quantity : 0);
        const nextAvailable = Math.max(nextOnHand - level.reserved_quantity - nextUnavailable, 0);

        await client.query(
          `UPDATE inventory_levels
           SET on_hand_quantity = $1,
               unavailable_quantity = $2,
               updated_at = NOW()
           WHERE id = $3`,
          [nextOnHand, nextUnavailable, level.id]
        );

        await appendInventoryMovement(client, {
          locationId: effectiveLocationId,
          productId: item.product_id,
          variantId: item.variant_id || null,
          productNameSnapshot: item.product_name_snapshot,
          skuSnapshot: item.product_sku_snapshot,
          movementType: 'return_restock',
          quantityDelta: item.quantity,
          previousOnHand: prevOnHand,
          resultingOnHand: nextOnHand,
          unavailableDelta: isDamaged ? item.quantity : 0,
          previousAvailable: prevAvailable,
          resultingAvailable: nextAvailable,
          reason: `RMA ${ret.rma_number} (${restockCondition}) received into inventory`,
          referenceType: 'return',
          referenceId: ret.id,
          createdBy: actorUserId,
        });

        await syncCatalogAvailableStock(client, item.product_id, item.variant_id || null);
      }
    }

    if (status === 'refunded' && finalRefundAmount > 0) {
      await applyRefundToOrderPayment(client, {
        orderId: ret.order_id,
        amount: finalRefundAmount,
        actorUserId,
        notes: `Refund for ${ret.rma_number}`,
      });
    }

    await client.query(
      `UPDATE returns
       SET status = $1,
           admin_notes = COALESCE($2, admin_notes),
           refund_amount = $3,
           restock_location_id = $4,
           restock_condition = $5,
           reviewed_by = $6,
           reviewed_at = COALESCE(reviewed_at, NOW()),
           refunded_at = CASE WHEN $7::boolean THEN NOW() ELSE refunded_at END,
           updated_at = NOW()
       WHERE id = $8`,
      [
        status,
        adminNotes?.trim() || null,
        finalRefundAmount,
        effectiveLocationId,
        restockCondition,
        actorUserId,
        status === 'refunded',
        returnId,
      ]
    );

    await client.query(
      `UPDATE orders
       SET return_status = $1,
           fulfillment_status = CASE WHEN $2::boolean THEN 'returned' ELSE fulfillment_status END,
           updated_at = NOW()
       WHERE id = $3`,
      [status, status === 'refunded', ret.order_id]
    );

    const returnsList = await findReturnsByOrderId(ret.order_id, client);
    return returnsList.find((r) => r.id === returnId);
  });
}
