import { query, withTransaction } from '../config/db.js';
import AppError from '../utils/AppError.js';
import {
  appendInventoryMovement,
  computeAvailableQty,
  ensureInventoryLevelRow,
  getDefaultLocationId,
  syncCatalogAvailableStock,
} from './inventoryModel.js';

const SORT_MAP = {
  newest: 'p.created_at DESC, p.id DESC',
  price_asc: 'p.price ASC, p.id ASC',
  price_desc: 'p.price DESC, p.id DESC',
  rating_desc: 'average_rating DESC, review_count DESC, p.created_at DESC',
};

function mapProductSummary(row, { includeCost = false } = {}) {
  if (!row) return null;
  const resolvedStatus =
    row.status || (row.is_active && row.deleted_at === null ? 'active' : 'archived');

  const mapped = {
    id: row.id,
    name: row.name,
    slug: row.slug,
    sku: row.sku,
    barcode: row.barcode || null,
    brand: row.brand || null,
    shortDescription: row.short_description,
    description: row.description,
    price: Number(row.price),
    compareAtPrice: row.compare_at_price !== null ? Number(row.compare_at_price) : null,
    stockQuantity: row.stock_quantity,
    lowStockThreshold: row.low_stock_threshold,
    status: resolvedStatus,
    weight: row.weight !== null && row.weight !== undefined ? Number(row.weight) : null,
    weightUnit: row.weight_unit || 'kg',
    dimensions: row.dimensions || null,
    seoTitle: row.seo_title || null,
    seoDescription: row.seo_description || null,
    specifications: Array.isArray(row.specifications) ? row.specifications : [],
    variantOptions: Array.isArray(row.variant_options) ? row.variant_options : [],
    hasVariants: Boolean(row.has_variants),
    variantCount: row.variant_count !== undefined ? Number(row.variant_count) : undefined,
    isFeatured: row.is_featured,
    isActive: row.is_active,
    deletedAt: row.deleted_at,
    primaryImage: row.primary_image || null,
    category: {
      id: row.category_id,
      name: row.category_name,
      slug: row.category_slug,
      parentId: row.category_parent_id || null,
      parentName: row.category_parent_name || null,
      parentSlug: row.category_parent_slug || null,
    },
    averageRating: Number(row.average_rating || 0),
    reviewCount: Number(row.review_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (includeCost) {
    mapped.costPrice =
      row.cost_price !== null && row.cost_price !== undefined ? Number(row.cost_price) : null;
  }

  return mapped;
}

function mapProductImage(row) {
  return {
    id: row.id,
    imageUrl: row.image_url,
    altText: row.alt_text,
    isPrimary: row.is_primary,
    sortOrder: row.sort_order,
  };
}

function mapProductVariant(row, { includeCost = false } = {}) {
  const mapped = {
    id: row.id,
    productId: row.product_id,
    sku: row.sku,
    barcode: row.barcode || null,
    title: row.title,
    optionValues: row.option_values || {},
    price: Number(row.price),
    compareAtPrice: row.compare_at_price !== null ? Number(row.compare_at_price) : null,
    stockQuantity: row.stock_quantity,
    lowStockThreshold: row.low_stock_threshold,
    imageUrl: row.image_url || null,
    isActive: row.is_active,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (includeCost) {
    mapped.costPrice =
      row.cost_price !== null && row.cost_price !== undefined ? Number(row.cost_price) : null;
  }

  return mapped;
}

export async function findProducts({
  search,
  category,
  brand,
  minPrice,
  maxPrice,
  minRating,
  inStock,
  featured,
  includeInactive = false,
  includeCost = false,
  status,
  lowStock,
  sort = 'newest',
  page = 1,
  limit = 12,
} = {}) {
  const conditions = [];
  const params = [];

  if (!includeInactive) {
    conditions.push("p.status = 'active' AND p.is_active = TRUE AND p.deleted_at IS NULL");
  } else if (status === 'active') {
    conditions.push("p.status = 'active' AND p.is_active = TRUE AND p.deleted_at IS NULL");
  } else if (status === 'draft') {
    conditions.push("p.status = 'draft'");
  } else if (status === 'archived') {
    conditions.push(
      "(p.status = 'archived' OR (p.status <> 'draft' AND (p.is_active = FALSE OR p.deleted_at IS NOT NULL)))"
    );
  }

  if (search) {
    params.push(`%${search.trim()}%`);
    const idx = params.length;
    conditions.push(
      `(p.name ILIKE $${idx}
        OR p.short_description ILIKE $${idx}
        OR p.description ILIKE $${idx}
        OR p.sku ILIKE $${idx}
        OR p.barcode ILIKE $${idx}
        OR p.brand ILIKE $${idx}
        OR EXISTS (
          SELECT 1 FROM product_variants pv_s
          WHERE pv_s.product_id = p.id
            AND (pv_s.sku ILIKE $${idx} OR pv_s.title ILIKE $${idx} OR pv_s.barcode ILIKE $${idx})
        ))`
    );
  }

  if (category) {
    if (/^\d+$/.test(String(category))) {
      params.push(Number(category));
      conditions.push(`(p.category_id = $${params.length} OR c.parent_id = $${params.length})`);
    } else {
      params.push(String(category).trim().toLowerCase());
      conditions.push(`(c.slug = $${params.length} OR pc.slug = $${params.length})`);
    }
  }

  if (brand && String(brand).trim()) {
    params.push(String(brand).trim());
    conditions.push(`LOWER(p.brand) = LOWER($${params.length})`);
  }

  if (minPrice !== undefined && minPrice !== null && minPrice !== '') {
    params.push(Number(minPrice));
    conditions.push(`p.price >= $${params.length}`);
  }

  if (maxPrice !== undefined && maxPrice !== null && maxPrice !== '') {
    params.push(Number(maxPrice));
    conditions.push(`p.price <= $${params.length}`);
  }

  if (inStock === true || inStock === 'true') {
    conditions.push('p.stock_quantity > 0');
  }

  if (featured === true || featured === 'true') {
    conditions.push('p.is_featured = TRUE');
  }

  if (lowStock === true || lowStock === 'true') {
    conditions.push('p.stock_quantity <= p.low_stock_threshold');
  }

  if (minRating !== undefined && minRating !== null && minRating !== '') {
    params.push(Number(minRating));
    conditions.push(`COALESCE(rv.average_rating, 0) >= $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const orderBy = SORT_MAP[sort] || SORT_MAP.newest;
  const safeLimit = Math.min(Math.max(Number(limit) || 12, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const baseFrom = `
    FROM products p
    JOIN categories c ON c.id = p.category_id
    LEFT JOIN categories pc ON pc.id = c.parent_id
    LEFT JOIN LATERAL (
      SELECT image_url
      FROM product_images pi
      WHERE pi.product_id = p.id
      ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC
      LIMIT 1
    ) img ON TRUE
    LEFT JOIN LATERAL (
      SELECT COUNT(*)::int AS variant_count
      FROM product_variants pv
      WHERE pv.product_id = p.id AND pv.is_active = TRUE
    ) vc ON TRUE
    LEFT JOIN (
      SELECT product_id,
             ROUND(AVG(rating)::numeric, 2) AS average_rating,
             COUNT(*)::int AS review_count
      FROM reviews
      WHERE status = 'approved'
      GROUP BY product_id
    ) rv ON rv.product_id = p.id
  `;

  const countRes = await query(`SELECT COUNT(*)::int AS total ${baseFrom} ${whereClause}`, params);
  const total = countRes.rows[0].total;

  params.push(safeLimit, offset);
  const limitIdx = params.length - 1;
  const offsetIdx = params.length;

  const rowsRes = await query(
    `SELECT p.*,
            c.name AS category_name,
            c.slug AS category_slug,
            c.parent_id AS category_parent_id,
            pc.name AS category_parent_name,
            pc.slug AS category_parent_slug,
            img.image_url AS primary_image,
            COALESCE(vc.variant_count, 0) AS variant_count,
            COALESCE(rv.average_rating, 0) AS average_rating,
            COALESCE(rv.review_count, 0) AS review_count
     ${baseFrom}
     ${whereClause}
     ORDER BY ${orderBy}
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    params
  );

  return {
    products: rowsRes.rows.map((row) => mapProductSummary(row, { includeCost })),
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(Math.ceil(total / safeLimit), 1),
    },
  };
}

export async function findDistinctBrands({ includeInactive = false } = {}) {
  const activeCondition = includeInactive
    ? ''
    : "AND status = 'active' AND is_active = TRUE AND deleted_at IS NULL";
  const res = await query(
    `SELECT DISTINCT TRIM(brand) AS brand
     FROM products
     WHERE brand IS NOT NULL AND TRIM(brand) <> '' ${activeCondition}
     ORDER BY TRIM(brand) ASC`
  );
  return res.rows.map((r) => r.brand);
}

export async function findProductByIdOrSlug(
  idOrSlug,
  { includeInactive = false, includeCost = false } = {}
) {
  const isNumericId = /^\d+$/.test(String(idOrSlug));
  const lookupCondition = isNumericId ? 'p.id = $1' : 'p.slug = $1';
  const activeCondition = includeInactive
    ? ''
    : "AND p.status = 'active' AND p.is_active = TRUE AND p.deleted_at IS NULL";
  const lookupParam = isNumericId ? Number(idOrSlug) : String(idOrSlug).trim().toLowerCase();

  const productRes = await query(
    `SELECT p.*,
            c.name AS category_name,
            c.slug AS category_slug,
            c.parent_id AS category_parent_id,
            pc.name AS category_parent_name,
            pc.slug AS category_parent_slug,
            COALESCE(rv.average_rating, 0) AS average_rating,
            COALESCE(rv.review_count, 0) AS review_count
     FROM products p
     JOIN categories c ON c.id = p.category_id
     LEFT JOIN categories pc ON pc.id = c.parent_id
     LEFT JOIN (
       SELECT product_id,
              ROUND(AVG(rating)::numeric, 2) AS average_rating,
              COUNT(*)::int AS review_count
       FROM reviews
       WHERE status = 'approved'
       GROUP BY product_id
     ) rv ON rv.product_id = p.id
     WHERE ${lookupCondition} ${activeCondition}`,
    [lookupParam]
  );

  const row = productRes.rows[0];
  if (!row) return null;

  const variantFilter = includeInactive ? '' : 'AND is_active = TRUE';
  const [imagesRes, variantsRes] = await Promise.all([
    query(
      `SELECT id, image_url, alt_text, is_primary, sort_order
       FROM product_images
       WHERE product_id = $1
       ORDER BY is_primary DESC, sort_order ASC, id ASC`,
      [row.id]
    ),
    query(
      `SELECT *
       FROM product_variants
       WHERE product_id = $1 ${variantFilter}
       ORDER BY sort_order ASC, id ASC`,
      [row.id]
    ),
  ]);

  const images = imagesRes.rows.map(mapProductImage);
  const variants = variantsRes.rows.map((v) => mapProductVariant(v, { includeCost }));

  const product = mapProductSummary(
    {
      ...row,
      variant_count: variants.filter((v) => v.isActive).length,
      primary_image: images[0]?.imageUrl || null,
    },
    { includeCost }
  );
  product.images = images;
  product.variants = variants;

  return product;
}

export async function findRelatedProducts(categoryId, excludeProductId, limit = 4) {
  const res = await query(
    `SELECT p.*,
            c.name AS category_name,
            c.slug AS category_slug,
            c.parent_id AS category_parent_id,
            pc.name AS category_parent_name,
            pc.slug AS category_parent_slug,
            img.image_url AS primary_image,
            COALESCE(vc.variant_count, 0) AS variant_count,
            COALESCE(rv.average_rating, 0) AS average_rating,
            COALESCE(rv.review_count, 0) AS review_count
     FROM products p
     JOIN categories c ON c.id = p.category_id
     LEFT JOIN categories pc ON pc.id = c.parent_id
     LEFT JOIN LATERAL (
       SELECT image_url
       FROM product_images pi
       WHERE pi.product_id = p.id
       ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC
       LIMIT 1
     ) img ON TRUE
     LEFT JOIN LATERAL (
       SELECT COUNT(*)::int AS variant_count
       FROM product_variants pv
       WHERE pv.product_id = p.id AND pv.is_active = TRUE
     ) vc ON TRUE
     LEFT JOIN (
       SELECT product_id,
              ROUND(AVG(rating)::numeric, 2) AS average_rating,
              COUNT(*)::int AS review_count
       FROM reviews
       WHERE status = 'approved'
       GROUP BY product_id
     ) rv ON rv.product_id = p.id
     WHERE p.category_id = $1
       AND p.id <> $2
       AND p.status = 'active'
       AND p.is_active = TRUE
       AND p.deleted_at IS NULL
     ORDER BY p.is_featured DESC, p.created_at DESC
     LIMIT $3`,
    [categoryId, excludeProductId, limit]
  );

  return res.rows.map((row) => mapProductSummary(row, { includeCost: false }));
}

async function replaceProductImages(client, productId, images, fallbackAlt) {
  await client.query(`DELETE FROM product_images WHERE product_id = $1`, [productId]);
  if (!images || images.length === 0) return;

  const explicitPrimaryIdx = images.findIndex((img) => Boolean(img.isPrimary));
  const primaryIdx = explicitPrimaryIdx >= 0 ? explicitPrimaryIdx : 0;

  for (let i = 0; i < images.length; i += 1) {
    const img = images[i];
    await client.query(
      `INSERT INTO product_images (product_id, image_url, alt_text, is_primary, sort_order)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        productId,
        img.imageUrl.trim(),
        img.altText?.trim() || fallbackAlt,
        i === primaryIdx,
        i,
      ]
    );
  }
}

async function syncDefaultWarehouseLevel(
  client,
  {
    productId,
    variantId = null,
    nameSnapshot,
    skuSnapshot,
    targetAvailable,
    reorderPoint = 5,
    reason = 'Catalog stock initialization',
  }
) {
  const defaultLocId = await getDefaultLocationId(client);
  const normalizedVariant = variantId || null;

  const existingSumRes = await client.query(
    `SELECT COALESCE(
              SUM(GREATEST(il.on_hand_quantity - il.reserved_quantity - il.unavailable_quantity, 0)),
              0
            )::int AS other_available
     FROM inventory_levels il
     JOIN inventory_locations loc ON loc.id = il.location_id
     WHERE loc.is_active = TRUE
       AND il.location_id <> $1
       AND il.product_id = $2
       AND il.variant_id IS NOT DISTINCT FROM $3`,
    [defaultLocId, productId, normalizedVariant]
  );
  const otherAvailable = Number(existingSumRes.rows[0]?.other_available || 0);
  const targetDefaultAvail = Math.max(Number(targetAvailable || 0) - otherAvailable, 0);

  const existingLvlRes = await client.query(
    `SELECT * FROM inventory_levels
     WHERE location_id = $1 AND product_id = $2 AND variant_id IS NOT DISTINCT FROM $3
     FOR UPDATE`,
    [defaultLocId, productId, normalizedVariant]
  );
  const existingLvl = existingLvlRes.rows[0];

  if (!existingLvl) {
    const created = await ensureInventoryLevelRow(client, {
      locationId: defaultLocId,
      productId,
      variantId: normalizedVariant,
      initialOnHand: targetDefaultAvail,
      reorderPoint,
    });
    if (created.on_hand_quantity > 0) {
      await appendInventoryMovement(client, {
        locationId: defaultLocId,
        productId,
        variantId: normalizedVariant,
        productNameSnapshot: nameSnapshot,
        skuSnapshot,
        movementType: 'initial_seed',
        quantityDelta: created.on_hand_quantity,
        previousOnHand: 0,
        resultingOnHand: created.on_hand_quantity,
        previousAvailable: 0,
        resultingAvailable: created.on_hand_quantity,
        reason,
        referenceType: 'manual',
      });
    }
    await syncCatalogAvailableStock(client, productId, normalizedVariant);
    return;
  }

  const prevOnHand = existingLvl.on_hand_quantity;
  const prevAvailable = computeAvailableQty(existingLvl);
  const nextOnHand = targetDefaultAvail + existingLvl.reserved_quantity + existingLvl.unavailable_quantity;

  await client.query(
    `UPDATE inventory_levels
     SET on_hand_quantity = $1, reorder_point = $2, updated_at = NOW()
     WHERE id = $3`,
    [nextOnHand, reorderPoint, existingLvl.id]
  );

  if (nextOnHand !== prevOnHand) {
    await appendInventoryMovement(client, {
      locationId: defaultLocId,
      productId,
      variantId: normalizedVariant,
      productNameSnapshot: nameSnapshot,
      skuSnapshot,
      movementType: 'adjustment',
      quantityDelta: nextOnHand - prevOnHand,
      previousOnHand: prevOnHand,
      resultingOnHand: nextOnHand,
      previousAvailable: prevAvailable,
      resultingAvailable: targetDefaultAvail,
      reason,
      referenceType: 'manual',
    });
  }
  await syncCatalogAvailableStock(client, productId, normalizedVariant);
}

async function syncProductVariants(client, productId, variants, defaults = {}) {
  const existingRes = await client.query(
    `SELECT id FROM product_variants WHERE product_id = $1`,
    [productId]
  );
  const existingIds = new Set(existingRes.rows.map((r) => r.id));

  // Validate no duplicate SKUs within incoming payload
  const seenSkus = new Set();
  for (const v of variants) {
    const cleanSku = String(v.sku || '').trim().toUpperCase();
    if (!cleanSku) {
      throw new AppError(400, 'Every variant must specify a SKU.');
    }
    if (seenSkus.has(cleanSku)) {
      throw new AppError(400, `Duplicate variant SKU "${cleanSku}" in product payload.`);
    }
    seenSkus.add(cleanSku);

    if (
      v.compareAtPrice !== undefined &&
      v.compareAtPrice !== null &&
      Number(v.compareAtPrice) < Number(v.price)
    ) {
      throw new AppError(400, `Variant "${v.title}" compareAtPrice must be >= price.`);
    }
  }

  const incomingIds = new Set(
    variants.filter((v) => v.id && existingIds.has(Number(v.id))).map((v) => Number(v.id))
  );

  // Remove or archive dropped variants safely
  for (const existingId of existingIds) {
    if (!incomingIds.has(existingId)) {
      const refRes = await client.query(
        `SELECT EXISTS(SELECT 1 FROM order_items WHERE variant_id = $1) AS has_orders`,
        [existingId]
      );
      await client.query(`DELETE FROM cart_items WHERE variant_id = $1`, [existingId]);
      if (refRes.rows[0].has_orders) {
        await client.query(
          `UPDATE product_variants SET is_active = FALSE, stock_quantity = 0 WHERE id = $1`,
          [existingId]
        );
      } else {
        await client.query(`DELETE FROM product_variants WHERE id = $1`, [existingId]);
      }
    }
  }

  for (let i = 0; i < variants.length; i += 1) {
    const v = variants[i];
    const variantId = v.id && existingIds.has(Number(v.id)) ? Number(v.id) : null;
    const params = [
      String(v.sku).trim().toUpperCase(),
      v.barcode ? String(v.barcode).trim() : null,
      String(v.title).trim(),
      JSON.stringify(v.optionValues && typeof v.optionValues === 'object' ? v.optionValues : {}),
      Number(v.price),
      v.compareAtPrice !== undefined && v.compareAtPrice !== null && v.compareAtPrice !== ''
        ? Number(v.compareAtPrice)
        : null,
      v.costPrice !== undefined && v.costPrice !== null && v.costPrice !== ''
        ? Number(v.costPrice)
        : null,
      Number(v.stockQuantity ?? 0),
      Number(v.lowStockThreshold ?? defaults.lowStockThreshold ?? 5),
      v.imageUrl ? String(v.imageUrl).trim() : null,
      v.isActive !== undefined ? Boolean(v.isActive) : true,
      i,
    ];

    if (variantId) {
      await client.query(
        `UPDATE product_variants
         SET sku = $1,
             barcode = $2,
             title = $3,
             option_values = $4::jsonb,
             price = $5,
             compare_at_price = $6,
             cost_price = $7,
             stock_quantity = $8,
             low_stock_threshold = $9,
             image_url = $10,
             is_active = $11,
             sort_order = $12
         WHERE id = $13 AND product_id = $14`,
        [...params, variantId, productId]
      );
      await syncDefaultWarehouseLevel(client, {
        productId,
        variantId,
        nameSnapshot: defaults.productName ? `${defaults.productName} (${params[2]})` : params[2],
        skuSnapshot: params[0],
        targetAvailable: params[7],
        reorderPoint: params[8],
        reason: 'Variant stock updated in product editor',
      });
    } else {
      const varInsert = await client.query(
        `INSERT INTO product_variants (
           product_id, sku, barcode, title, option_values, price, compare_at_price,
           cost_price, stock_quantity, low_stock_threshold, image_url, is_active, sort_order
         )
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING id`,
        [productId, ...params]
      );
      const newVariantId = varInsert.rows[0].id;
      await syncDefaultWarehouseLevel(client, {
        productId,
        variantId: newVariantId,
        nameSnapshot: defaults.productName ? `${defaults.productName} (${params[2]})` : params[2],
        skuSnapshot: params[0],
        targetAvailable: params[7],
        reorderPoint: params[8],
        reason: 'Initial variant warehouse stock',
      });
    }
  }

  // Keep parent product aggregates synchronized with active variants
  const aggRes = await client.query(
    `SELECT COUNT(*)::int AS active_count,
            COALESCE(SUM(stock_quantity), 0)::int AS total_stock,
            MIN(price) AS min_price
     FROM product_variants
     WHERE product_id = $1 AND is_active = TRUE`,
    [productId]
  );
  const agg = aggRes.rows[0];
  const hasActiveVariants = Number(agg.active_count) > 0;

  await client.query(
    `UPDATE products
     SET has_variants = $1,
         stock_quantity = CASE WHEN $1 THEN $2 ELSE stock_quantity END,
         price = CASE WHEN $1 AND $3::numeric IS NOT NULL THEN $3 ELSE price END
     WHERE id = $4`,
    [hasActiveVariants, Number(agg.total_stock), agg.min_price, productId]
  );
}

export async function createProductWithImages(payload) {
  const createdId = await withTransaction(async (client) => {
    const hasVariantsInput = Array.isArray(payload.variants) && payload.variants.length > 0;
    const cleanName = payload.name.trim();
    const cleanSku = payload.sku.trim().toUpperCase();
    const res = await client.query(
      `INSERT INTO products (
         category_id, name, slug, sku, barcode, brand, short_description, description,
         price, compare_at_price, cost_price, stock_quantity, low_stock_threshold,
         status, weight, weight_unit, dimensions, seo_title, seo_description,
         specifications, variant_options, has_variants, is_featured, is_active, deleted_at
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8,
         $9, $10, $11, $12, $13,
         $14, $15, $16, $17::jsonb, $18, $19,
         $20::jsonb, $21::jsonb, $22, $23, $24, $25
       )
       RETURNING id`,
      [
        payload.categoryId,
        cleanName,
        payload.slug,
        cleanSku,
        payload.barcode ? payload.barcode.trim() : null,
        payload.brand ? payload.brand.trim() : null,
        payload.shortDescription ? payload.shortDescription.trim() : null,
        payload.description.trim(),
        payload.price,
        payload.compareAtPrice ?? null,
        payload.costPrice ?? null,
        payload.stockQuantity ?? 0,
        payload.lowStockThreshold ?? 5,
        payload.status,
        payload.weight ?? null,
        payload.weightUnit || 'kg',
        payload.dimensions ? JSON.stringify(payload.dimensions) : null,
        payload.seoTitle ? payload.seoTitle.trim() : null,
        payload.seoDescription ? payload.seoDescription.trim() : null,
        JSON.stringify(Array.isArray(payload.specifications) ? payload.specifications : []),
        JSON.stringify(Array.isArray(payload.variantOptions) ? payload.variantOptions : []),
        hasVariantsInput,
        Boolean(payload.isFeatured),
        Boolean(payload.isActive),
        payload.deletedAt || null,
      ]
    );
    const productId = res.rows[0].id;

    if (Array.isArray(payload.images) && payload.images.length > 0) {
      await replaceProductImages(client, productId, payload.images, cleanName);
    }

    if (Array.isArray(payload.variants) && payload.variants.length > 0) {
      await syncProductVariants(client, productId, payload.variants, {
        lowStockThreshold: payload.lowStockThreshold ?? 5,
        productName: cleanName,
      });
    } else {
      await syncDefaultWarehouseLevel(client, {
        productId,
        variantId: null,
        nameSnapshot: cleanName,
        skuSnapshot: cleanSku,
        targetAvailable: payload.stockQuantity ?? 0,
        reorderPoint: payload.lowStockThreshold ?? 5,
        reason: 'Initial catalog product warehouse stock',
      });
    }

    return productId;
  });

  return findProductByIdOrSlug(createdId, { includeInactive: true, includeCost: true });
}

export async function updateProductWithImages(productId, payload) {
  const exists = await withTransaction(async (client) => {
    const currentRes = await client.query(`SELECT * FROM products WHERE id = $1`, [productId]);
    const current = currentRes.rows[0];
    if (!current) return false;

    const nextName = payload.name !== undefined ? payload.name.trim() : current.name;
    const nextSku = payload.sku !== undefined ? payload.sku.trim().toUpperCase() : current.sku;

    await client.query(
      `UPDATE products
       SET category_id         = $1,
           name                = $2,
           slug                = $3,
           sku                 = $4,
           barcode             = $5,
           brand               = $6,
           short_description   = $7,
           description         = $8,
           price               = $9,
           compare_at_price    = $10,
           cost_price          = $11,
           stock_quantity      = $12,
           low_stock_threshold = $13,
           status              = $14,
           weight              = $15,
           weight_unit         = $16,
           dimensions          = $17::jsonb,
           seo_title           = $18,
           seo_description     = $19,
           specifications      = $20::jsonb,
           variant_options     = $21::jsonb,
           is_featured         = $22,
           is_active           = $23,
           deleted_at          = $24
       WHERE id = $25`,
      [
        payload.categoryId ?? current.category_id,
        nextName,
        payload.slug ?? current.slug,
        nextSku,
        payload.barcode !== undefined
          ? payload.barcode
            ? payload.barcode.trim()
            : null
          : current.barcode,
        payload.brand !== undefined
          ? payload.brand
            ? payload.brand.trim()
            : null
          : current.brand,
        payload.shortDescription !== undefined
          ? payload.shortDescription
            ? payload.shortDescription.trim()
            : null
          : current.short_description,
        payload.description !== undefined ? payload.description.trim() : current.description,
        payload.price !== undefined ? payload.price : current.price,
        payload.compareAtPrice !== undefined ? payload.compareAtPrice : current.compare_at_price,
        payload.costPrice !== undefined ? payload.costPrice : current.cost_price,
        payload.stockQuantity !== undefined ? payload.stockQuantity : current.stock_quantity,
        payload.lowStockThreshold !== undefined
          ? payload.lowStockThreshold
          : current.low_stock_threshold,
        payload.status ?? current.status,
        payload.weight !== undefined ? payload.weight : current.weight,
        payload.weightUnit ?? current.weight_unit,
        payload.dimensions !== undefined
          ? payload.dimensions
            ? JSON.stringify(payload.dimensions)
            : null
          : current.dimensions
            ? JSON.stringify(current.dimensions)
            : null,
        payload.seoTitle !== undefined
          ? payload.seoTitle
            ? payload.seoTitle.trim()
            : null
          : current.seo_title,
        payload.seoDescription !== undefined
          ? payload.seoDescription
            ? payload.seoDescription.trim()
            : null
          : current.seo_description,
        payload.specifications !== undefined
          ? JSON.stringify(payload.specifications)
          : JSON.stringify(current.specifications || []),
        payload.variantOptions !== undefined
          ? JSON.stringify(payload.variantOptions)
          : JSON.stringify(current.variant_options || []),
        payload.isFeatured !== undefined ? Boolean(payload.isFeatured) : current.is_featured,
        payload.isActive !== undefined ? Boolean(payload.isActive) : current.is_active,
        payload.deletedAt !== undefined ? payload.deletedAt : current.deleted_at,
        productId,
      ]
    );

    if (Array.isArray(payload.images)) {
      await replaceProductImages(client, productId, payload.images, nextName);
    }

    if (Array.isArray(payload.variants)) {
      await syncProductVariants(client, productId, payload.variants, {
        lowStockThreshold: payload.lowStockThreshold ?? current.low_stock_threshold,
        productName: nextName,
      });
    } else if (!current.has_variants && payload.stockQuantity !== undefined) {
      await syncDefaultWarehouseLevel(client, {
        productId,
        variantId: null,
        nameSnapshot: nextName,
        skuSnapshot: nextSku,
        targetAvailable: payload.stockQuantity,
        reorderPoint: payload.lowStockThreshold ?? current.low_stock_threshold,
        reason: 'Product stock updated in catalog editor',
      });
    }

    return true;
  });

  if (!exists) return null;
  return findProductByIdOrSlug(productId, { includeInactive: true, includeCost: true });
}

export async function updateProductInventory(productId, { stockQuantity, lowStockThreshold }) {
  const res = await query(
    `UPDATE products
     SET stock_quantity      = $1,
         low_stock_threshold = COALESCE($2, low_stock_threshold)
     WHERE id = $3
     RETURNING id`,
    [stockQuantity, lowStockThreshold ?? null, productId]
  );

  if (res.rowCount === 0) return null;
  return findProductByIdOrSlug(productId, { includeInactive: true, includeCost: true });
}

export async function bulkUpdateProductStatusModel(productIds, status) {
  return withTransaction(async (client) => {
    const productsRes = await client.query(
      `SELECT id, name, sku, category_id, description, price, status, has_variants
       FROM products
       WHERE id = ANY($1::int[])`,
      [productIds]
    );

    if (productsRes.rows.length === 0) {
      throw new AppError(404, 'No matching products found.');
    }

    if (status === 'active') {
      for (const p of productsRes.rows) {
        if (!p.name || !p.sku || !p.category_id || !p.description || p.description.trim().length < 10 || Number(p.price) < 0) {
          throw new AppError(
            400,
            `Product "${p.name || p.sku}" does not meet publish requirements (name, SKU, category, description >= 10 chars, non-negative price).`
          );
        }
      }
    }

    const isActive = status === 'active';
    const isArchived = status === 'archived';
    const updateRes = await client.query(
      `UPDATE products
       SET status     = $1,
           is_active  = $2,
           deleted_at = CASE WHEN $4::boolean THEN COALESCE(deleted_at, NOW()) ELSE NULL END
       WHERE id = ANY($3::int[])
       RETURNING id`,
      [status, isActive, productIds, isArchived]
    );

    return {
      updatedCount: updateRes.rowCount,
      productIds: updateRes.rows.map((r) => r.id),
      status,
    };
  });
}

export async function bulkAssignProductCategoryModel(productIds, categoryId) {
  const res = await query(
    `UPDATE products
     SET category_id = $1
     WHERE id = ANY($2::int[])
     RETURNING id`,
    [categoryId, productIds]
  );

  return {
    updatedCount: res.rowCount,
    productIds: res.rows.map((r) => r.id),
    categoryId,
  };
}

/**
 * Safeguarded product deletion:
 * - Soft-deletes (status = 'archived', is_active = FALSE, deleted_at = NOW()) if ordered.
 * - Hard-deletes only when never ordered.
 */
export async function deleteProductSafely(productId) {
  return withTransaction(async (client) => {
    const checkRes = await client.query(`SELECT id, name FROM products WHERE id = $1`, [productId]);
    if (!checkRes.rows[0]) return null;

    const orderRefRes = await client.query(
      `SELECT EXISTS(SELECT 1 FROM order_items WHERE product_id = $1) AS has_orders`,
      [productId]
    );

    if (orderRefRes.rows[0].has_orders) {
      await client.query(
        `UPDATE products
         SET status = 'archived', is_active = FALSE, deleted_at = NOW()
         WHERE id = $1`,
        [productId]
      );
      await client.query(`DELETE FROM cart_items WHERE product_id = $1`, [productId]);
      return { deletionType: 'soft', productName: checkRes.rows[0].name };
    }

    await client.query(`DELETE FROM products WHERE id = $1`, [productId]);
    return { deletionType: 'hard', productName: checkRes.rows[0].name };
  });
}
