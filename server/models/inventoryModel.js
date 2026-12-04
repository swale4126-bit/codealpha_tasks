import pool, { query, withTransaction } from '../config/db.js';
import AppError from '../utils/AppError.js';

function mapLocation(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    type: row.type,
    address: row.address || null,
    isDefault: row.is_default,
    isActive: row.is_active,
    skuCount: row.sku_count !== undefined ? Number(row.sku_count) : undefined,
    onHandTotal: row.on_hand_total !== undefined ? Number(row.on_hand_total) : undefined,
    availableTotal: row.available_total !== undefined ? Number(row.available_total) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapLevel(row) {
  const onHand = Number(row.on_hand_quantity || 0);
  const reserved = Number(row.reserved_quantity || 0);
  const unavailable = Number(row.unavailable_quantity || 0);
  const available = Math.max(onHand - reserved - unavailable, 0);
  const reorderPoint = Number(row.reorder_point ?? 5);
  return {
    id: row.id,
    locationId: row.location_id,
    locationCode: row.location_code,
    locationName: row.location_name,
    productId: row.product_id,
    variantId: row.variant_id || null,
    variantTitle: row.variant_title || null,
    productName: row.product_name,
    productSlug: row.product_slug,
    sku: row.sku,
    costPrice:
      row.cost_price !== null && row.cost_price !== undefined ? Number(row.cost_price) : null,
    price: Number(row.price || 0),
    onHandQuantity: onHand,
    reservedQuantity: reserved,
    unavailableQuantity: unavailable,
    availableQuantity: available,
    incomingQuantity: Number(row.incoming_quantity || 0),
    reorderPoint,
    isLowStock: available <= reorderPoint,
    updatedAt: row.updated_at,
  };
}

function mapMovement(row) {
  return {
    id: row.id,
    locationId: row.location_id,
    locationCode: row.location_code,
    locationName: row.location_name,
    productId: row.product_id || null,
    variantId: row.variant_id || null,
    productName: row.product_name_snapshot,
    sku: row.sku_snapshot,
    movementType: row.movement_type,
    quantityDelta: Number(row.quantity_delta),
    previousOnHand: Number(row.previous_on_hand),
    resultingOnHand: Number(row.resulting_on_hand),
    reservedDelta: Number(row.reserved_delta || 0),
    unavailableDelta: Number(row.unavailable_delta || 0),
    previousAvailable: Number(row.previous_available || 0),
    resultingAvailable: Number(row.resulting_available || 0),
    reason: row.reason || null,
    referenceType: row.reference_type || null,
    referenceId: row.reference_id || null,
    createdBy: row.created_by || null,
    actorName: row.actor_name || null,
    createdAt: row.created_at,
  };
}

export function computeAvailableQty(level) {
  return Math.max(
    Number(level.on_hand_quantity || 0) -
      Number(level.reserved_quantity || 0) -
      Number(level.unavailable_quantity || 0),
    0
  );
}

export async function getDefaultLocationId(client = null) {
  const exec = client ? client.query.bind(client) : query;
  const res = await exec(
    `SELECT id FROM inventory_locations
     WHERE is_active = TRUE
     ORDER BY is_default DESC, id ASC
     LIMIT 1`
  );
  if (res.rows[0]) {
    return res.rows[0].id;
  }

  const inserted = await exec(
    `INSERT INTO inventory_locations (code, name, type, is_default, is_active)
     VALUES ('WH-MAIN', 'Main Warehouse', 'warehouse', TRUE, TRUE)
     ON CONFLICT (code) DO UPDATE SET is_active = TRUE
     RETURNING id`
  );
  return inserted.rows[0].id;
}

export async function getProductTargetSnapshot(client, productId, variantId = null) {
  const prodRes = await client.query(
    `SELECT id, name, sku, has_variants, stock_quantity, low_stock_threshold
     FROM products WHERE id = $1`,
    [productId]
  );
  const product = prodRes.rows[0];
  if (!product) {
    throw new AppError(404, 'Product not found.');
  }

  if (variantId) {
    const varRes = await client.query(
      `SELECT id, sku, title, stock_quantity, low_stock_threshold
       FROM product_variants WHERE id = $1 AND product_id = $2`,
      [variantId, productId]
    );
    const variant = varRes.rows[0];
    if (!variant) {
      throw new AppError(404, 'Product variant not found for this product.');
    }
    return {
      product,
      variant,
      productNameSnapshot: `${product.name} (${variant.title})`,
      skuSnapshot: variant.sku,
      fallbackStock: variant.stock_quantity,
      reorderPoint: variant.low_stock_threshold ?? product.low_stock_threshold ?? 5,
    };
  }

  if (product.has_variants) {
    throw new AppError(
      400,
      `Product "${product.name}" uses variants. Specify a variantId for stock operations.`
    );
  }

  return {
    product,
    variant: null,
    productNameSnapshot: product.name,
    skuSnapshot: product.sku,
    fallbackStock: product.stock_quantity,
    reorderPoint: product.low_stock_threshold ?? 5,
  };
}

export async function ensureInventoryLevelRow(
  client,
  { locationId, productId, variantId = null, initialOnHand = 0, reorderPoint = 5 }
) {
  const normalizedVariant = variantId || null;
  const existing = await client.query(
    `SELECT *
     FROM inventory_levels
     WHERE location_id = $1
       AND product_id = $2
       AND variant_id IS NOT DISTINCT FROM $3
     FOR UPDATE`,
    [locationId, productId, normalizedVariant]
  );
  if (existing.rows[0]) {
    return existing.rows[0];
  }

  const inserted = await client.query(
    `INSERT INTO inventory_levels (
       location_id, product_id, variant_id, on_hand_quantity,
       reserved_quantity, unavailable_quantity, reorder_point
     )
     VALUES ($1, $2, $3, $4, 0, 0, $5)
     RETURNING *`,
    [locationId, productId, normalizedVariant, Math.max(0, Number(initialOnHand || 0)), reorderPoint]
  );
  return inserted.rows[0];
}

export async function appendInventoryMovement(client, entry) {
  const res = await client.query(
    `INSERT INTO inventory_movements (
       location_id, product_id, variant_id, product_name_snapshot, sku_snapshot,
       movement_type, quantity_delta, previous_on_hand, resulting_on_hand,
       reserved_delta, unavailable_delta, previous_available, resulting_available,
       reason, reference_type, reference_id, created_by
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
     RETURNING *`,
    [
      entry.locationId,
      entry.productId,
      entry.variantId || null,
      entry.productNameSnapshot,
      entry.skuSnapshot,
      entry.movementType,
      entry.quantityDelta,
      entry.previousOnHand,
      entry.resultingOnHand,
      entry.reservedDelta || 0,
      entry.unavailableDelta || 0,
      entry.previousAvailable,
      entry.resultingAvailable,
      entry.reason || null,
      entry.referenceType || 'manual',
      entry.referenceId || null,
      entry.createdBy || null,
    ]
  );
  return res.rows[0];
}

export async function syncCatalogAvailableStock(client, productId, variantId = null) {
  const normalizedVariant = variantId || null;
  const sumRes = await client.query(
    `SELECT COALESCE(
              SUM(GREATEST(il.on_hand_quantity - il.reserved_quantity - il.unavailable_quantity, 0)),
              0
            )::int AS available_total
     FROM inventory_levels il
     JOIN inventory_locations loc ON loc.id = il.location_id
     WHERE loc.is_active = TRUE
       AND il.product_id = $1
       AND il.variant_id IS NOT DISTINCT FROM $2`,
    [productId, normalizedVariant]
  );
  const availableTotal = Number(sumRes.rows[0]?.available_total || 0);

  if (normalizedVariant) {
    await client.query(
      `UPDATE product_variants SET stock_quantity = $1, updated_at = NOW() WHERE id = $2`,
      [availableTotal, normalizedVariant]
    );
    await client.query(
      `UPDATE products
       SET stock_quantity = COALESCE(
             (SELECT SUM(stock_quantity) FROM product_variants WHERE product_id = $1 AND is_active = TRUE),
             0
           ),
           updated_at = NOW()
       WHERE id = $1`,
      [productId]
    );
  } else {
    await client.query(
      `UPDATE products
       SET stock_quantity = $1, updated_at = NOW()
       WHERE id = $2 AND has_variants = FALSE`,
      [availableTotal, productId]
    );
  }

  return availableTotal;
}

export async function applyInventoryAdjustmentModel({
  locationId = null,
  productId,
  variantId = null,
  mode = 'delta',
  quantity,
  reorderPoint = undefined,
  reason = null,
  createdBy = null,
  referenceType = 'manual',
  referenceId = null,
}) {
  return withTransaction(async (client) => {
    const targetLocationId = locationId || (await getDefaultLocationId(client));
    const snap = await getProductTargetSnapshot(client, productId, variantId);

    const anyLevelRes = await client.query(
      `SELECT EXISTS(
         SELECT 1 FROM inventory_levels
         WHERE product_id = $1 AND variant_id IS NOT DISTINCT FROM $2
       ) AS has_rows`,
      [productId, variantId || null]
    );

    const level = await ensureInventoryLevelRow(client, {
      locationId: targetLocationId,
      productId,
      variantId,
      initialOnHand: anyLevelRes.rows[0].has_rows ? 0 : snap.fallbackStock,
      reorderPoint: snap.reorderPoint,
    });

    const prevOnHand = level.on_hand_quantity;
    const prevReserved = level.reserved_quantity;
    const prevUnavailable = level.unavailable_quantity;
    const prevAvailable = computeAvailableQty(level);

    let nextOnHand = prevOnHand;
    let nextUnavailable = prevUnavailable;
    let movementType = 'adjustment';
    let unavailableDelta = 0;

    if (mode === 'delta') {
      nextOnHand = prevOnHand + Number(quantity);
      movementType = Number(quantity) >= 0 ? 'adjustment' : 'adjustment';
    } else if (mode === 'count') {
      nextOnHand = Number(quantity);
      movementType = 'count_reconciliation';
    } else if (mode === 'target_available') {
      nextOnHand = Number(quantity) + prevReserved + prevUnavailable;
      movementType = 'adjustment';
    } else if (mode === 'receipt') {
      const addQty = Number(quantity);
      if (addQty <= 0) throw new AppError(400, 'Receipt quantity must be greater than 0.');
      nextOnHand = prevOnHand + addQty;
      movementType = 'receipt';
    } else if (mode === 'damage') {
      const dmgQty = Number(quantity);
      if (dmgQty <= 0) throw new AppError(400, 'Damaged quantity must be greater than 0.');
      if (dmgQty > prevAvailable) {
        throw new AppError(400, `Cannot mark ${dmgQty} unit(s) damaged; only ${prevAvailable} available.`);
      }
      nextUnavailable = prevUnavailable + dmgQty;
      unavailableDelta = dmgQty;
      movementType = 'damage';
    } else if (mode === 'recover') {
      const recQty = Number(quantity);
      if (recQty <= 0) throw new AppError(400, 'Recovered quantity must be greater than 0.');
      if (recQty > prevUnavailable) {
        throw new AppError(
          400,
          `Cannot recover ${recQty} unit(s); only ${prevUnavailable} currently unavailable.`
        );
      }
      nextUnavailable = prevUnavailable - recQty;
      unavailableDelta = -recQty;
      movementType = 'damage_recovery';
    } else {
      throw new AppError(400, 'Unsupported inventory adjustment mode.');
    }

    if (nextOnHand < 0) {
      throw new AppError(400, 'Resulting on-hand stock cannot be negative.');
    }
    if (nextOnHand < prevReserved + nextUnavailable) {
      throw new AppError(
        400,
        `On-hand stock (${nextOnHand}) cannot drop below reserved (${prevReserved}) + unavailable (${nextUnavailable}) units.`
      );
    }

    const nextReorder =
      reorderPoint !== undefined && reorderPoint !== null ? Number(reorderPoint) : level.reorder_point;

    await client.query(
      `UPDATE inventory_levels
       SET on_hand_quantity = $1,
           unavailable_quantity = $2,
           reorder_point = $3,
           updated_at = NOW()
       WHERE id = $4`,
      [nextOnHand, nextUnavailable, nextReorder, level.id]
    );

    const quantityDelta = nextOnHand - prevOnHand;
    const nextAvailable = Math.max(nextOnHand - prevReserved - nextUnavailable, 0);

    const movement = await appendInventoryMovement(client, {
      locationId: targetLocationId,
      productId,
      variantId,
      productNameSnapshot: snap.productNameSnapshot,
      skuSnapshot: snap.skuSnapshot,
      movementType,
      quantityDelta,
      previousOnHand: prevOnHand,
      resultingOnHand: nextOnHand,
      reservedDelta: 0,
      unavailableDelta,
      previousAvailable: prevAvailable,
      resultingAvailable: nextAvailable,
      reason:
        reason ||
        (mode === 'count'
          ? `Physical count reconciled (${prevOnHand} -> ${nextOnHand})`
          : `Manual ${movementType}`),
      referenceType,
      referenceId,
      createdBy,
    });

    const syncedAvailable = await syncCatalogAvailableStock(client, productId, variantId);

    return {
      locationId: targetLocationId,
      productId,
      variantId: variantId || null,
      onHandQuantity: nextOnHand,
      reservedQuantity: prevReserved,
      unavailableQuantity: nextUnavailable,
      availableQuantity: nextAvailable,
      syncedCatalogStock: syncedAvailable,
      reorderPoint: nextReorder,
      movement: mapMovement(movement),
    };
  });
}

export async function transferInventoryBetweenLocations({
  fromLocationId,
  toLocationId,
  productId,
  variantId = null,
  quantity,
  reason = null,
  createdBy = null,
}) {
  if (Number(fromLocationId) === Number(toLocationId)) {
    throw new AppError(400, 'Source and destination locations must be different.');
  }

  return withTransaction(async (client) => {
    const locRes = await client.query(
      `SELECT id, name, code, is_active FROM inventory_locations WHERE id = ANY($1::int[])`,
      [[Number(fromLocationId), Number(toLocationId)]]
    );
    const fromLoc = locRes.rows.find((l) => l.id === Number(fromLocationId));
    const toLoc = locRes.rows.find((l) => l.id === Number(toLocationId));
    if (!fromLoc || !fromLoc.is_active) {
      throw new AppError(400, 'Source inventory location is missing or inactive.');
    }
    if (!toLoc || !toLoc.is_active) {
      throw new AppError(400, 'Destination inventory location is missing or inactive.');
    }

    const snap = await getProductTargetSnapshot(client, productId, variantId);

    // Acquire row locks in ascending location_id order to prevent deadlocks
    const orderedIds = [Number(fromLocationId), Number(toLocationId)].sort((a, b) => a - b);
    const lockedMap = new Map();
    for (const locId of orderedIds) {
      const row = await ensureInventoryLevelRow(client, {
        locationId: locId,
        productId,
        variantId,
        initialOnHand: 0,
        reorderPoint: snap.reorderPoint,
      });
      lockedMap.set(locId, row);
    }

    const sourceLevel = lockedMap.get(Number(fromLocationId));
    const destLevel = lockedMap.get(Number(toLocationId));

    const sourceAvailable = computeAvailableQty(sourceLevel);
    if (sourceAvailable < quantity) {
      throw new AppError(
        400,
        `Insufficient available stock at "${fromLoc.name}". Available: ${sourceAvailable}, requested: ${quantity}.`
      );
    }

    const destAvailableBefore = computeAvailableQty(destLevel);

    const nextSourceOnHand = sourceLevel.on_hand_quantity - quantity;
    const nextDestOnHand = destLevel.on_hand_quantity + quantity;

    await client.query(
      `UPDATE inventory_levels SET on_hand_quantity = $1, updated_at = NOW() WHERE id = $2`,
      [nextSourceOnHand, sourceLevel.id]
    );
    await client.query(
      `UPDATE inventory_levels SET on_hand_quantity = $1, updated_at = NOW() WHERE id = $2`,
      [nextDestOnHand, destLevel.id]
    );

    const transferNote = reason?.trim() || `Transfer from ${fromLoc.code} to ${toLoc.code}`;

    const outMov = await appendInventoryMovement(client, {
      locationId: fromLoc.id,
      productId,
      variantId,
      productNameSnapshot: snap.productNameSnapshot,
      skuSnapshot: snap.skuSnapshot,
      movementType: 'transfer_out',
      quantityDelta: -quantity,
      previousOnHand: sourceLevel.on_hand_quantity,
      resultingOnHand: nextSourceOnHand,
      previousAvailable: sourceAvailable,
      resultingAvailable: sourceAvailable - quantity,
      reason: transferNote,
      referenceType: 'transfer',
      referenceId: toLoc.id,
      createdBy,
    });

    const inMov = await appendInventoryMovement(client, {
      locationId: toLoc.id,
      productId,
      variantId,
      productNameSnapshot: snap.productNameSnapshot,
      skuSnapshot: snap.skuSnapshot,
      movementType: 'transfer_in',
      quantityDelta: quantity,
      previousOnHand: destLevel.on_hand_quantity,
      resultingOnHand: nextDestOnHand,
      previousAvailable: destAvailableBefore,
      resultingAvailable: destAvailableBefore + quantity,
      reason: transferNote,
      referenceType: 'transfer',
      referenceId: fromLoc.id,
      createdBy,
    });

    await syncCatalogAvailableStock(client, productId, variantId);

    return {
      quantity,
      fromLocation: fromLoc.name,
      toLocation: toLoc.name,
      sourceRemainingAvailable: sourceAvailable - quantity,
      destinationNewAvailable: destAvailableBefore + quantity,
      movements: [mapMovement(outMov), mapMovement(inMov)],
    };
  });
}

export async function createStockReservationModel({
  locationId = null,
  productId,
  variantId = null,
  quantity,
  expiresInMinutes = 30,
  notes = null,
  userId = null,
}) {
  return withTransaction(async (client) => {
    await expireStaleReservationsModel(client);

    const targetLocId = locationId || (await getDefaultLocationId(client));
    const snap = await getProductTargetSnapshot(client, productId, variantId);
    const level = await ensureInventoryLevelRow(client, {
      locationId: targetLocId,
      productId,
      variantId,
      initialOnHand: snap.fallbackStock,
      reorderPoint: snap.reorderPoint,
    });

    const prevAvailable = computeAvailableQty(level);
    if (prevAvailable < quantity) {
      throw new AppError(
        400,
        `Cannot reserve ${quantity} unit(s); only ${prevAvailable} available at this location.`
      );
    }

    const resInsert = await client.query(
      `INSERT INTO stock_reservations (
         location_id, product_id, variant_id, user_id, quantity, status, notes, expires_at
       )
       VALUES ($1, $2, $3, $4, $5, 'active', $6, NOW() + ($7 * INTERVAL '1 minute'))
       RETURNING *`,
      [targetLocId, productId, variantId || null, userId, quantity, notes || null, expiresInMinutes]
    );
    const reservation = resInsert.rows[0];

    await client.query(
      `UPDATE inventory_levels
       SET reserved_quantity = reserved_quantity + $1, updated_at = NOW()
       WHERE id = $2`,
      [quantity, level.id]
    );

    await appendInventoryMovement(client, {
      locationId: targetLocId,
      productId,
      variantId,
      productNameSnapshot: snap.productNameSnapshot,
      skuSnapshot: snap.skuSnapshot,
      movementType: 'reservation',
      quantityDelta: 0,
      previousOnHand: level.on_hand_quantity,
      resultingOnHand: level.on_hand_quantity,
      reservedDelta: quantity,
      previousAvailable: prevAvailable,
      resultingAvailable: prevAvailable - quantity,
      reason: notes || `Timed stock reservation (${expiresInMinutes}m hold)`,
      referenceType: 'reservation',
      referenceId: reservation.id,
      createdBy: userId,
    });

    await syncCatalogAvailableStock(client, productId, variantId);

    return {
      id: reservation.id,
      locationId: reservation.location_id,
      productId: reservation.product_id,
      variantId: reservation.variant_id || null,
      quantity: reservation.quantity,
      status: reservation.status,
      expiresAt: reservation.expires_at,
      notes: reservation.notes,
      createdAt: reservation.created_at,
    };
  });
}

export async function expireStaleReservationsModel(externalClient = null, { actorId = null } = {}) {
  const run = async (client) => {
    const staleRes = await client.query(
      `SELECT sr.*
       FROM stock_reservations sr
       WHERE sr.status = 'active'
         AND sr.order_id IS NULL
         AND sr.expires_at IS NOT NULL
         AND sr.expires_at <= NOW()
       FOR UPDATE OF sr`
    );

    let expiredCount = 0;
    for (const r of staleRes.rows) {
      const levelRes = await client.query(
        `SELECT *
         FROM inventory_levels
         WHERE location_id = $1
           AND product_id = $2
           AND variant_id IS NOT DISTINCT FROM $3
         FOR UPDATE`,
        [r.location_id, r.product_id, r.variant_id || null]
      );
      const level = levelRes.rows[0];
      if (level) {
        const prevAvailable = computeAvailableQty(level);
        const releaseQty = Math.min(r.quantity, level.reserved_quantity);
        await client.query(
          `UPDATE inventory_levels
           SET reserved_quantity = reserved_quantity - $1, updated_at = NOW()
           WHERE id = $2`,
          [releaseQty, level.id]
        );
        const prodSnap = await client.query(
          `SELECT p.name, COALESCE(pv.sku, p.sku) AS sku, pv.title
           FROM products p
           LEFT JOIN product_variants pv ON pv.id = $2
           WHERE p.id = $1`,
          [r.product_id, r.variant_id || null]
        );
        const snapRow = prodSnap.rows[0];
        if (snapRow && releaseQty > 0) {
          await appendInventoryMovement(client, {
            locationId: r.location_id,
            productId: r.product_id,
            variantId: r.variant_id || null,
            productNameSnapshot: snapRow.title ? `${snapRow.name} (${snapRow.title})` : snapRow.name,
            skuSnapshot: snapRow.sku,
            movementType: 'reservation_release',
            quantityDelta: 0,
            previousOnHand: level.on_hand_quantity,
            resultingOnHand: level.on_hand_quantity,
            reservedDelta: -releaseQty,
            previousAvailable: prevAvailable,
            resultingAvailable: prevAvailable + releaseQty,
            reason: `Expired reservation #${r.id} automatically released`,
            referenceType: 'reservation',
            referenceId: r.id,
            createdBy: actorId,
          });
        }
      }

      await client.query(
        `UPDATE stock_reservations SET status = 'expired', released_at = NOW() WHERE id = $1`,
        [r.id]
      );
      await syncCatalogAvailableStock(client, r.product_id, r.variant_id || null);
      expiredCount += 1;
    }

    return { expiredCount };
  };

  if (externalClient) {
    return run(externalClient);
  }
  return withTransaction(run);
}

export async function releaseReservationByIdModel(reservationId, userId = null) {
  return withTransaction(async (client) => {
    const resRow = await client.query(
      `SELECT * FROM stock_reservations WHERE id = $1 FOR UPDATE`,
      [reservationId]
    );
    const reservation = resRow.rows[0];
    if (!reservation) {
      throw new AppError(404, 'Stock reservation not found.');
    }
    if (reservation.status !== 'active') {
      throw new AppError(400, `Reservation is already ${reservation.status}.`);
    }

    const level = await ensureInventoryLevelRow(client, {
      locationId: reservation.location_id,
      productId: reservation.product_id,
      variantId: reservation.variant_id || null,
    });
    const prevAvailable = computeAvailableQty(level);
    const releaseQty = Math.min(reservation.quantity, level.reserved_quantity);

    await client.query(
      `UPDATE inventory_levels
       SET reserved_quantity = reserved_quantity - $1, updated_at = NOW()
       WHERE id = $2`,
      [releaseQty, level.id]
    );
    await client.query(
      `UPDATE stock_reservations SET status = 'released', released_at = NOW() WHERE id = $1`,
      [reservation.id]
    );

    const snap = await getProductTargetSnapshot(
      client,
      reservation.product_id,
      reservation.variant_id || null
    );
    if (releaseQty > 0) {
      await appendInventoryMovement(client, {
        locationId: reservation.location_id,
        productId: reservation.product_id,
        variantId: reservation.variant_id || null,
        productNameSnapshot: snap.productNameSnapshot,
        skuSnapshot: snap.skuSnapshot,
        movementType: 'reservation_release',
        quantityDelta: 0,
        previousOnHand: level.on_hand_quantity,
        resultingOnHand: level.on_hand_quantity,
        reservedDelta: -releaseQty,
        previousAvailable: prevAvailable,
        resultingAvailable: prevAvailable + releaseQty,
        reason: `Manual release of reservation #${reservation.id}`,
        referenceType: 'reservation',
        referenceId: reservation.id,
        createdBy: userId,
      });
    }

    await syncCatalogAvailableStock(client, reservation.product_id, reservation.variant_id || null);
    return { id: reservation.id, status: 'released', releasedQuantity: releaseQty };
  });
}

export async function fetchInventoryLocationsModel() {
  const res = await query(
    `SELECT loc.*,
            COUNT(DISTINCT il.id)::int AS sku_count,
            COALESCE(SUM(il.on_hand_quantity), 0)::int AS on_hand_total,
            COALESCE(SUM(GREATEST(il.on_hand_quantity - il.reserved_quantity - il.unavailable_quantity, 0)), 0)::int AS available_total
     FROM inventory_locations loc
     LEFT JOIN inventory_levels il ON il.location_id = loc.id
     GROUP BY loc.id
     ORDER BY loc.is_default DESC, loc.name ASC`
  );
  return res.rows.map(mapLocation);
}

export async function createInventoryLocationModel({ code, name, type = 'warehouse', address = null, isDefault = false }) {
  return withTransaction(async (client) => {
    if (isDefault) {
      await client.query(`UPDATE inventory_locations SET is_default = FALSE WHERE is_default = TRUE`);
    }
    const res = await client.query(
      `INSERT INTO inventory_locations (code, name, type, address, is_default, is_active)
       VALUES ($1, $2, $3, $4::jsonb, $5, TRUE)
       RETURNING *`,
      [
        code.trim().toUpperCase(),
        name.trim(),
        type,
        address ? JSON.stringify(address) : null,
        Boolean(isDefault),
      ]
    );
    return mapLocation(res.rows[0]);
  });
}

export async function updateInventoryLocationModel(id, { name, type, address, isActive, isDefault }) {
  return withTransaction(async (client) => {
    const existingRes = await client.query(`SELECT * FROM inventory_locations WHERE id = $1`, [id]);
    const existing = existingRes.rows[0];
    if (!existing) return null;

    if (isDefault === true) {
      await client.query(`UPDATE inventory_locations SET is_default = FALSE WHERE is_default = TRUE AND id <> $1`, [id]);
    }

    const res = await client.query(
      `UPDATE inventory_locations
       SET name = $1,
           type = $2,
           address = $3::jsonb,
           is_active = $4,
           is_default = $5
       WHERE id = $6
       RETURNING *`,
      [
        name !== undefined ? name.trim() : existing.name,
        type !== undefined ? type : existing.type,
        address !== undefined ? (address ? JSON.stringify(address) : null) : existing.address ? JSON.stringify(existing.address) : null,
        isActive !== undefined ? Boolean(isActive) : existing.is_active,
        isDefault !== undefined ? Boolean(isDefault) : existing.is_default,
        id,
      ]
    );
    return mapLocation(res.rows[0]);
  });
}

export async function fetchInventoryLevelsModel({
  locationId = null,
  search = '',
  lowStockOnly = false,
  page = 1,
  limit = 20,
} = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const conditions = ['p.deleted_at IS NULL'];
  const params = [];

  if (locationId) {
    params.push(Number(locationId));
    conditions.push(`il.location_id = $${params.length}`);
  }
  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const idx = params.length;
    conditions.push(`(p.name ILIKE $${idx} OR p.sku ILIKE $${idx} OR pv.sku ILIKE $${idx} OR pv.title ILIKE $${idx})`);
  }
  if (lowStockOnly === true || lowStockOnly === 'true') {
    conditions.push(`GREATEST(il.on_hand_quantity - il.reserved_quantity - il.unavailable_quantity, 0) <= il.reorder_point`);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const baseFrom = `
    FROM inventory_levels il
    JOIN inventory_locations loc ON loc.id = il.location_id
    JOIN products p ON p.id = il.product_id
    LEFT JOIN product_variants pv ON pv.id = il.variant_id
    LEFT JOIN LATERAL (
      SELECT COALESCE(SUM(poi.quantity_ordered - poi.quantity_received), 0)::int AS incoming_quantity
      FROM purchase_order_items poi
      JOIN purchase_orders po ON po.id = poi.purchase_order_id
      WHERE po.location_id = il.location_id
        AND po.status IN ('ordered', 'partially_received')
        AND poi.product_id = il.product_id
        AND poi.variant_id IS NOT DISTINCT FROM il.variant_id
    ) inc ON TRUE
  `;

  const countRes = await pool.query(`SELECT COUNT(*)::int AS total ${baseFrom} ${whereClause}`, params);
  const total = countRes.rows[0]?.total || 0;

  params.push(safeLimit, offset);
  const rowsRes = await pool.query(
    `SELECT il.*,
            loc.code AS location_code,
            loc.name AS location_name,
            p.name AS product_name,
            p.slug AS product_slug,
            COALESCE(pv.sku, p.sku) AS sku,
            pv.title AS variant_title,
            COALESCE(pv.price, p.price) AS price,
            COALESCE(pv.cost_price, p.cost_price) AS cost_price,
            COALESCE(inc.incoming_quantity, 0) AS incoming_quantity
     ${baseFrom}
     ${whereClause}
     ORDER BY GREATEST(il.on_hand_quantity - il.reserved_quantity - il.unavailable_quantity, 0) ASC,
              p.name ASC,
              loc.is_default DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    levels: rowsRes.rows.map(mapLevel),
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(Math.ceil(total / safeLimit), 1),
    },
  };
}

export async function fetchInventoryMovementsModel({
  locationId = null,
  productId = null,
  movementType = null,
  search = '',
  page = 1,
  limit = 25,
} = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 25, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];

  if (locationId) {
    params.push(Number(locationId));
    conditions.push(`im.location_id = $${params.length}`);
  }
  if (productId) {
    params.push(Number(productId));
    conditions.push(`im.product_id = $${params.length}`);
  }
  if (movementType && movementType !== 'all') {
    params.push(movementType);
    conditions.push(`im.movement_type = $${params.length}`);
  }
  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const idx = params.length;
    conditions.push(
      `(im.product_name_snapshot ILIKE $${idx} OR im.sku_snapshot ILIKE $${idx} OR COALESCE(im.reason, '') ILIKE $${idx})`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const baseFrom = `
    FROM inventory_movements im
    JOIN inventory_locations loc ON loc.id = im.location_id
    LEFT JOIN users u ON u.id = im.created_by
  `;

  const countRes = await pool.query(`SELECT COUNT(*)::int AS total ${baseFrom} ${whereClause}`, params);
  const total = countRes.rows[0]?.total || 0;

  params.push(safeLimit, offset);
  const rowsRes = await pool.query(
    `SELECT im.*,
            loc.code AS location_code,
            loc.name AS location_name,
            u.full_name AS actor_name
     ${baseFrom}
     ${whereClause}
     ORDER BY im.created_at DESC, im.id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    movements: rowsRes.rows.map(mapMovement),
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(Math.ceil(total / safeLimit), 1),
    },
  };
}

export async function fetchInventoryReportModel() {
  const [summaryRes, incomingRes, reservationsRes] = await Promise.all([
    pool.query(`
      SELECT
        COUNT(*)::int AS sku_location_rows,
        COALESCE(SUM(il.on_hand_quantity), 0)::int AS total_on_hand,
        COALESCE(SUM(il.reserved_quantity), 0)::int AS total_reserved,
        COALESCE(SUM(il.unavailable_quantity), 0)::int AS total_unavailable,
        COALESCE(SUM(GREATEST(il.on_hand_quantity - il.reserved_quantity - il.unavailable_quantity, 0)), 0)::int AS total_available,
        COALESCE(SUM(il.on_hand_quantity * COALESCE(pv.cost_price, p.cost_price, 0)), 0)::numeric(12, 2) AS total_cost_value,
        COALESCE(SUM(GREATEST(il.on_hand_quantity - il.reserved_quantity - il.unavailable_quantity, 0) * COALESCE(pv.price, p.price, 0)), 0)::numeric(12, 2) AS total_retail_value,
        COUNT(*) FILTER (WHERE GREATEST(il.on_hand_quantity - il.reserved_quantity - il.unavailable_quantity, 0) <= il.reorder_point)::int AS low_stock_rows,
        COUNT(*) FILTER (WHERE GREATEST(il.on_hand_quantity - il.reserved_quantity - il.unavailable_quantity, 0) = 0)::int AS out_of_stock_rows
      FROM inventory_levels il
      JOIN inventory_locations loc ON loc.id = il.location_id
      JOIN products p ON p.id = il.product_id
      LEFT JOIN product_variants pv ON pv.id = il.variant_id
      WHERE loc.is_active = TRUE AND p.deleted_at IS NULL
    `),
    pool.query(`
      SELECT COALESCE(SUM(poi.quantity_ordered - poi.quantity_received), 0)::int AS total_incoming
      FROM purchase_order_items poi
      JOIN purchase_orders po ON po.id = poi.purchase_order_id
      WHERE po.status IN ('ordered', 'partially_received')
    `),
    pool.query(`
      SELECT sr.*,
             p.name AS product_name,
             COALESCE(pv.sku, p.sku) AS sku,
             loc.name AS location_name
      FROM stock_reservations sr
      JOIN products p ON p.id = sr.product_id
      LEFT JOIN product_variants pv ON pv.id = sr.variant_id
      JOIN inventory_locations loc ON loc.id = sr.location_id
      WHERE sr.status = 'active'
      ORDER BY sr.created_at DESC
      LIMIT 25
    `),
  ]);

  const s = summaryRes.rows[0];
  return {
    summary: {
      skuLocationRows: s.sku_location_rows,
      totalOnHandUnits: s.total_on_hand,
      totalReservedUnits: s.total_reserved,
      totalUnavailableUnits: s.total_unavailable,
      totalAvailableUnits: s.total_available,
      totalIncomingUnits: incomingRes.rows[0]?.total_incoming || 0,
      totalCostValue: Number(s.total_cost_value || 0),
      totalRetailValue: Number(s.total_retail_value || 0),
      lowStockRows: s.low_stock_rows,
      outOfStockRows: s.out_of_stock_rows,
    },
    activeReservations: reservationsRes.rows.map((r) => ({
      id: r.id,
      locationId: r.location_id,
      locationName: r.location_name,
      productId: r.product_id,
      variantId: r.variant_id || null,
      orderId: r.order_id || null,
      productName: r.product_name,
      sku: r.sku,
      quantity: r.quantity,
      status: r.status,
      expiresAt: r.expires_at,
      notes: r.notes,
      createdAt: r.created_at,
    })),
  };
}
