import pool, { query, withTransaction } from '../config/db.js';
import AppError from '../utils/AppError.js';
import {
  appendInventoryMovement,
  computeAvailableQty,
  ensureInventoryLevelRow,
  getProductTargetSnapshot,
  syncCatalogAvailableStock,
} from './inventoryModel.js';

function mapSupplier(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code || null,
    name: row.name,
    contactName: row.contact_name || null,
    email: row.email || null,
    phone: row.phone || null,
    address: row.address || null,
    paymentTerms: row.payment_terms || null,
    leadTimeDays: Number(row.lead_time_days ?? 7),
    notes: row.notes || null,
    isActive: row.is_active,
    purchaseOrderCount:
      row.purchase_order_count !== undefined ? Number(row.purchase_order_count) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPurchaseOrderItem(row) {
  const ordered = Number(row.quantity_ordered);
  const received = Number(row.quantity_received);
  return {
    id: row.id,
    purchaseOrderId: row.purchase_order_id,
    productId: row.product_id,
    variantId: row.variant_id || null,
    sku: row.sku_snapshot,
    productName: row.product_name_snapshot,
    quantityOrdered: ordered,
    quantityReceived: received,
    remainingQuantity: Math.max(ordered - received, 0),
    unitCost: Number(row.unit_cost),
    lineCost: Number(row.line_cost),
  };
}

function mapPurchaseOrder(row, items = []) {
  if (!row) return null;
  return {
    id: row.id,
    poNumber: row.po_number,
    supplierId: row.supplier_id,
    supplierName: row.supplier_name,
    supplierCode: row.supplier_code || null,
    locationId: row.location_id,
    locationCode: row.location_code,
    locationName: row.location_name,
    status: row.status,
    supplierReference: row.supplier_reference || null,
    expectedDeliveryDate: row.expected_delivery_date || null,
    subtotalCost: Number(row.subtotal_cost),
    notes: row.notes || null,
    orderedAt: row.ordered_at,
    receivedAt: row.received_at,
    createdBy: row.created_by || null,
    itemCount: row.item_count !== undefined ? Number(row.item_count) : items.length,
    totalUnitsOrdered:
      row.total_units_ordered !== undefined ? Number(row.total_units_ordered) : undefined,
    totalUnitsReceived:
      row.total_units_received !== undefined ? Number(row.total_units_received) : undefined,
    items,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function generatePoNumber() {
  const year = new Date().getFullYear();
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `PO-${year}-${rand}`;
}

export async function fetchSuppliersModel({ search = '', includeInactive = true } = {}) {
  const conditions = [];
  const params = [];

  if (!includeInactive) {
    conditions.push('s.is_active = TRUE');
  }
  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const idx = params.length;
    conditions.push(`(s.name ILIKE $${idx} OR COALESCE(s.code, '') ILIKE $${idx} OR COALESCE(s.contact_name, '') ILIKE $${idx})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const res = await query(
    `SELECT s.*,
            COUNT(po.id)::int AS purchase_order_count
     FROM suppliers s
     LEFT JOIN purchase_orders po ON po.supplier_id = s.id
     ${whereClause}
     GROUP BY s.id
     ORDER BY s.name ASC`,
    params
  );
  return res.rows.map(mapSupplier);
}

export async function findSupplierByIdModel(id) {
  const res = await query(
    `SELECT s.*, COUNT(po.id)::int AS purchase_order_count
     FROM suppliers s
     LEFT JOIN purchase_orders po ON po.supplier_id = s.id
     WHERE s.id = $1
     GROUP BY s.id`,
    [id]
  );
  return mapSupplier(res.rows[0]);
}

export async function createSupplierModel(payload) {
  const res = await query(
    `INSERT INTO suppliers (
       code, name, contact_name, email, phone, address, payment_terms, lead_time_days, notes, is_active
     )
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, TRUE)
     RETURNING id`,
    [
      payload.code ? payload.code.trim().toUpperCase() : null,
      payload.name.trim(),
      payload.contactName ? payload.contactName.trim() : null,
      payload.email ? payload.email.trim().toLowerCase() : null,
      payload.phone ? payload.phone.trim() : null,
      payload.address ? JSON.stringify(payload.address) : null,
      payload.paymentTerms ? payload.paymentTerms.trim() : null,
      payload.leadTimeDays ?? 7,
      payload.notes ? payload.notes.trim() : null,
    ]
  );
  return findSupplierByIdModel(res.rows[0].id);
}

export async function updateSupplierModel(id, payload) {
  const current = await findSupplierByIdModel(id);
  if (!current) return null;

  await query(
    `UPDATE suppliers
     SET code = $1,
         name = $2,
         contact_name = $3,
         email = $4,
         phone = $5,
         address = $6::jsonb,
         payment_terms = $7,
         lead_time_days = $8,
         notes = $9,
         is_active = $10
     WHERE id = $11`,
    [
      payload.code !== undefined
        ? payload.code
          ? payload.code.trim().toUpperCase()
          : null
        : current.code,
      payload.name !== undefined ? payload.name.trim() : current.name,
      payload.contactName !== undefined
        ? payload.contactName
          ? payload.contactName.trim()
          : null
        : current.contactName,
      payload.email !== undefined
        ? payload.email
          ? payload.email.trim().toLowerCase()
          : null
        : current.email,
      payload.phone !== undefined
        ? payload.phone
          ? payload.phone.trim()
          : null
        : current.phone,
      payload.address !== undefined
        ? payload.address
          ? JSON.stringify(payload.address)
          : null
        : current.address
          ? JSON.stringify(current.address)
          : null,
      payload.paymentTerms !== undefined
        ? payload.paymentTerms
          ? payload.paymentTerms.trim()
          : null
        : current.paymentTerms,
      payload.leadTimeDays !== undefined ? payload.leadTimeDays : current.leadTimeDays,
      payload.notes !== undefined
        ? payload.notes
          ? payload.notes.trim()
          : null
        : current.notes,
      payload.isActive !== undefined ? Boolean(payload.isActive) : current.isActive,
      id,
    ]
  );
  return findSupplierByIdModel(id);
}

export async function fetchPurchaseOrdersModel({
  status = 'all',
  supplierId = null,
  search = '',
  page = 1,
  limit = 15,
} = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 15, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];

  if (status && status !== 'all') {
    params.push(status);
    conditions.push(`po.status = $${params.length}`);
  }
  if (supplierId) {
    params.push(Number(supplierId));
    conditions.push(`po.supplier_id = $${params.length}`);
  }
  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const idx = params.length;
    conditions.push(
      `(po.po_number ILIKE $${idx} OR s.name ILIKE $${idx} OR COALESCE(po.supplier_reference, '') ILIKE $${idx})`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const baseFrom = `
    FROM purchase_orders po
    JOIN suppliers s ON s.id = po.supplier_id
    JOIN inventory_locations loc ON loc.id = po.location_id
  `;

  const countRes = await pool.query(`SELECT COUNT(*)::int AS total ${baseFrom} ${whereClause}`, params);
  const total = countRes.rows[0]?.total || 0;

  params.push(safeLimit, offset);
  const rowsRes = await pool.query(
    `SELECT po.*,
            s.name AS supplier_name,
            s.code AS supplier_code,
            loc.code AS location_code,
            loc.name AS location_name,
            COUNT(poi.id)::int AS item_count,
            COALESCE(SUM(poi.quantity_ordered), 0)::int AS total_units_ordered,
            COALESCE(SUM(poi.quantity_received), 0)::int AS total_units_received
     ${baseFrom}
     LEFT JOIN purchase_order_items poi ON poi.purchase_order_id = po.id
     ${whereClause}
     GROUP BY po.id, s.name, s.code, loc.code, loc.name
     ORDER BY po.created_at DESC, po.id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    purchaseOrders: rowsRes.rows.map((r) => mapPurchaseOrder(r)),
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(Math.ceil(total / safeLimit), 1),
    },
  };
}

export async function findPurchaseOrderByIdModel(poId) {
  const poRes = await query(
    `SELECT po.*,
            s.name AS supplier_name,
            s.code AS supplier_code,
            loc.code AS location_code,
            loc.name AS location_name
     FROM purchase_orders po
     JOIN suppliers s ON s.id = po.supplier_id
     JOIN inventory_locations loc ON loc.id = po.location_id
     WHERE po.id = $1`,
    [poId]
  );
  const row = poRes.rows[0];
  if (!row) return null;

  const itemsRes = await query(
    `SELECT * FROM purchase_order_items WHERE purchase_order_id = $1 ORDER BY id ASC`,
    [poId]
  );
  return mapPurchaseOrder(row, itemsRes.rows.map(mapPurchaseOrderItem));
}

export async function createPurchaseOrderModel({
  supplierId,
  locationId,
  status = 'draft',
  supplierReference = null,
  expectedDeliveryDate = null,
  notes = null,
  items,
  createdBy = null,
}) {
  const createdId = await withTransaction(async (client) => {
    const supRes = await client.query(`SELECT id, is_active FROM suppliers WHERE id = $1`, [
      supplierId,
    ]);
    if (!supRes.rows[0] || !supRes.rows[0].is_active) {
      throw new AppError(400, 'Selected supplier does not exist or is inactive.');
    }

    const locRes = await client.query(
      `SELECT id, is_active FROM inventory_locations WHERE id = $1`,
      [locationId]
    );
    if (!locRes.rows[0] || !locRes.rows[0].is_active) {
      throw new AppError(400, 'Selected destination warehouse/location is invalid or inactive.');
    }

    const resolvedLines = [];
    let subtotalCost = 0;

    for (const line of items) {
      const snap = await getProductTargetSnapshot(
        client,
        line.productId,
        line.variantId || null
      );
      const qtyOrdered = Number(line.quantityOrdered);
      const unitCost = Number(Number(line.unitCost).toFixed(2));
      const lineCost = Number((qtyOrdered * unitCost).toFixed(2));
      subtotalCost += lineCost;

      resolvedLines.push({
        productId: line.productId,
        variantId: line.variantId || null,
        skuSnapshot: snap.skuSnapshot,
        productNameSnapshot: snap.productNameSnapshot,
        quantityOrdered: qtyOrdered,
        unitCost,
        lineCost,
      });
    }

    subtotalCost = Number(subtotalCost.toFixed(2));
    const poNumber = generatePoNumber();
    const initialStatus = status === 'ordered' ? 'ordered' : 'draft';
    const orderedAt = initialStatus === 'ordered' ? new Date() : null;

    const poInsert = await client.query(
      `INSERT INTO purchase_orders (
         po_number, supplier_id, location_id, status, supplier_reference,
         expected_delivery_date, subtotal_cost, notes, ordered_at, created_by
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id`,
      [
        poNumber,
        supplierId,
        locationId,
        initialStatus,
        supplierReference ? supplierReference.trim() : null,
        expectedDeliveryDate || null,
        subtotalCost,
        notes ? notes.trim() : null,
        orderedAt,
        createdBy,
      ]
    );
    const poId = poInsert.rows[0].id;

    for (const line of resolvedLines) {
      await client.query(
        `INSERT INTO purchase_order_items (
           purchase_order_id, product_id, variant_id, sku_snapshot, product_name_snapshot,
           quantity_ordered, quantity_received, unit_cost, line_cost
         )
         VALUES ($1, $2, $3, $4, $5, $6, 0, $7, $8)`,
        [
          poId,
          line.productId,
          line.variantId,
          line.skuSnapshot,
          line.productNameSnapshot,
          line.quantityOrdered,
          line.unitCost,
          line.lineCost,
        ]
      );
    }

    return poId;
  });

  return findPurchaseOrderByIdModel(createdId);
}

export async function updatePurchaseOrderStatusModel(poId, nextStatus) {
  await withTransaction(async (client) => {
    const poRes = await client.query(`SELECT id, status FROM purchase_orders WHERE id = $1 FOR UPDATE`, [
      poId,
    ]);
    const po = poRes.rows[0];
    if (!po) {
      throw new AppError(404, 'Purchase order not found.');
    }

    if (nextStatus === 'ordered') {
      if (po.status !== 'draft') {
        throw new AppError(400, `Only draft purchase orders can be sent to supplier (current: ${po.status}).`);
      }
      await client.query(
        `UPDATE purchase_orders SET status = 'ordered', ordered_at = NOW(), updated_at = NOW() WHERE id = $1`,
        [poId]
      );
    } else if (nextStatus === 'cancelled') {
      if (po.status === 'partially_received' || po.status === 'received') {
        throw new AppError(400, 'Cannot cancel a purchase order after items have been received.');
      }
      await client.query(
        `UPDATE purchase_orders SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
        [poId]
      );
    } else {
      throw new AppError(400, `Use receiving endpoint to mark purchase order ${nextStatus}.`);
    }
  });

  return findPurchaseOrderByIdModel(poId);
}

export async function receivePurchaseOrderItemsModel(poId, { items, notes = null, createdBy = null }) {
  await withTransaction(async (client) => {
    const poRes = await client.query(
      `SELECT id, po_number, location_id, status FROM purchase_orders WHERE id = $1 FOR UPDATE`,
      [poId]
    );
    const po = poRes.rows[0];
    if (!po) {
      throw new AppError(404, 'Purchase order not found.');
    }
    if (po.status !== 'ordered' && po.status !== 'partially_received') {
      throw new AppError(
        400,
        `Purchase order must be "ordered" or "partially_received" before receiving goods (current: ${po.status}).`
      );
    }

    for (const line of items) {
      const acceptedQty = Number(line.acceptedQuantity || 0);
      const damagedQty = Number(line.damagedQuantity || 0);
      const totalReceiving = acceptedQty + damagedQty;
      if (totalReceiving <= 0) {
        throw new AppError(400, 'Receiving quantity (accepted + damaged) must be at least 1.');
      }

      const itemRes = await client.query(
        `SELECT * FROM purchase_order_items WHERE id = $1 AND purchase_order_id = $2 FOR UPDATE`,
        [line.itemId, poId]
      );
      const poItem = itemRes.rows[0];
      if (!poItem) {
        throw new AppError(404, `Purchase order item #${line.itemId} not found on this PO.`);
      }

      const remaining = poItem.quantity_ordered - poItem.quantity_received;
      if (totalReceiving > remaining) {
        throw new AppError(
          400,
          `Cannot receive ${totalReceiving} unit(s) for "${poItem.product_name_snapshot}"; only ${remaining} remaining.`
        );
      }

      await client.query(
        `UPDATE purchase_order_items SET quantity_received = quantity_received + $1, updated_at = NOW() WHERE id = $2`,
        [totalReceiving, poItem.id]
      );

      // Update latest cost price on variant / product if present
      const effectiveCost =
        line.unitCost !== undefined && line.unitCost !== null
          ? Number(line.unitCost)
          : Number(poItem.unit_cost);

      if (poItem.variant_id) {
        await client.query(`UPDATE product_variants SET cost_price = $1 WHERE id = $2`, [
          effectiveCost,
          poItem.variant_id,
        ]);
      } else {
        await client.query(`UPDATE products SET cost_price = $1 WHERE id = $2`, [
          effectiveCost,
          poItem.product_id,
        ]);
      }

      const level = await ensureInventoryLevelRow(client, {
        locationId: po.location_id,
        productId: poItem.product_id,
        variantId: poItem.variant_id || null,
        initialOnHand: 0,
      });

      const prevOnHand = level.on_hand_quantity;
      const prevAvailable = computeAvailableQty(level);
      const nextOnHand = prevOnHand + totalReceiving;
      const nextUnavailable = level.unavailable_quantity + damagedQty;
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
        locationId: po.location_id,
        productId: poItem.product_id,
        variantId: poItem.variant_id || null,
        productNameSnapshot: poItem.product_name_snapshot,
        skuSnapshot: poItem.sku_snapshot,
        movementType: 'receipt',
        quantityDelta: totalReceiving,
        previousOnHand: prevOnHand,
        resultingOnHand: nextOnHand,
        reservedDelta: 0,
        unavailableDelta: damagedQty,
        previousAvailable: prevAvailable,
        resultingAvailable: nextAvailable,
        reason:
          notes?.trim() ||
          `Received ${acceptedQty} accepted${damagedQty > 0 ? ` + ${damagedQty} damaged` : ''} from ${po.po_number}`,
        referenceType: 'purchase_order',
        referenceId: po.id,
        createdBy,
      });

      await syncCatalogAvailableStock(client, poItem.product_id, poItem.variant_id || null);
    }

    const remainCheck = await client.query(
      `SELECT COUNT(*) FILTER (WHERE quantity_received < quantity_ordered)::int AS open_lines
       FROM purchase_order_items WHERE purchase_order_id = $1`,
      [poId]
    );
    const allReceived = Number(remainCheck.rows[0].open_lines) === 0;

    const poNextStatus = allReceived ? 'received' : 'partially_received';
    await client.query(
      `UPDATE purchase_orders
       SET status = $1,
           received_at = CASE WHEN $2::boolean THEN NOW() ELSE received_at END,
           updated_at = NOW()
       WHERE id = $3`,
      [poNextStatus, allReceived, poId]
    );
  });

  return findPurchaseOrderByIdModel(poId);
}
