import { query } from '../config/db.js';
import AppError from '../utils/AppError.js';

function mapCoupon(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    description: row.description || null,
    discountType: row.discount_type,
    discountValue: Number(row.discount_value),
    minOrderAmount: Number(row.min_order_amount),
    maxDiscountAmount:
      row.max_discount_amount !== null && row.max_discount_amount !== undefined
        ? Number(row.max_discount_amount)
        : null,
    usageLimit: row.usage_limit !== null ? Number(row.usage_limit) : null,
    usageCount: Number(row.usage_count || 0),
    startsAt: row.starts_at || null,
    expiresAt: row.expires_at || null,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function findAllCouponsModel() {
  const res = await query(`SELECT * FROM coupons ORDER BY created_at DESC, id DESC`);
  return res.rows.map(mapCoupon);
}

export async function findCouponByCodeModel(code, dbClient = null) {
  if (!code || !String(code).trim()) return null;
  const exec = dbClient ? dbClient.query.bind(dbClient) : query;
  const res = await exec(`SELECT * FROM coupons WHERE UPPER(code) = UPPER($1)`, [
    String(code).trim(),
  ]);
  return mapCoupon(res.rows[0]);
}

export async function findCouponByIdModel(id, dbClient = null) {
  if (!id) return null;
  const exec = dbClient ? dbClient.query.bind(dbClient) : query;
  const res = await exec(`SELECT * FROM coupons WHERE id = $1`, [id]);
  return mapCoupon(res.rows[0]);
}

export function evaluateCouponForSubtotal(coupon, subtotal) {
  if (!coupon || !coupon.isActive) {
    throw new AppError(400, 'Promo code is invalid or no longer active.');
  }

  const now = new Date();
  if (coupon.startsAt && new Date(coupon.startsAt) > now) {
    throw new AppError(400, `Promo code "${coupon.code}" is not active yet.`);
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt) < now) {
    throw new AppError(400, `Promo code "${coupon.code}" has expired.`);
  }
  if (coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit) {
    throw new AppError(400, `Promo code "${coupon.code}" has reached its redemption limit.`);
  }

  const cleanSubtotal = Number(Number(subtotal || 0).toFixed(2));
  if (cleanSubtotal < coupon.minOrderAmount) {
    throw new AppError(
      400,
      `Promo code "${coupon.code}" requires a minimum order subtotal of ${coupon.minOrderAmount.toFixed(2)}.`
    );
  }

  let discountAmount = 0;
  let freeShippingOverride = false;

  if (coupon.discountType === 'percentage') {
    discountAmount = Number(((cleanSubtotal * coupon.discountValue) / 100).toFixed(2));
    if (coupon.maxDiscountAmount !== null && discountAmount > coupon.maxDiscountAmount) {
      discountAmount = Number(coupon.maxDiscountAmount.toFixed(2));
    }
  } else if (coupon.discountType === 'fixed_amount') {
    discountAmount = Number(Math.min(cleanSubtotal, coupon.discountValue).toFixed(2));
  } else if (coupon.discountType === 'free_shipping') {
    freeShippingOverride = true;
  }

  discountAmount = Math.min(discountAmount, cleanSubtotal);

  return {
    coupon,
    discountAmount,
    freeShippingOverride,
  };
}

export async function createCouponModel(payload) {
  const res = await query(
    `INSERT INTO coupons (
       code, description, discount_type, discount_value, min_order_amount,
       max_discount_amount, usage_limit, starts_at, expires_at, is_active
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [
      payload.code.trim().toUpperCase(),
      payload.description ? payload.description.trim() : null,
      payload.discountType,
      payload.discountType === 'free_shipping' ? 0 : payload.discountValue,
      payload.minOrderAmount ?? 0,
      payload.maxDiscountAmount ?? null,
      payload.usageLimit ?? null,
      payload.startsAt || null,
      payload.expiresAt || null,
      payload.isActive !== undefined ? Boolean(payload.isActive) : true,
    ]
  );
  return mapCoupon(res.rows[0]);
}

export async function updateCouponModel(id, payload) {
  const current = await findCouponByIdModel(id);
  if (!current) return null;

  const res = await query(
    `UPDATE coupons
     SET code                = $1,
         description         = $2,
         discount_type       = $3,
         discount_value      = $4,
         min_order_amount    = $5,
         max_discount_amount = $6,
         usage_limit         = $7,
         starts_at           = $8,
         expires_at          = $9,
         is_active           = $10
     WHERE id = $11
     RETURNING *`,
    [
      payload.code !== undefined ? payload.code.trim().toUpperCase() : current.code,
      payload.description !== undefined
        ? payload.description
          ? payload.description.trim()
          : null
        : current.description,
      payload.discountType ?? current.discountType,
      payload.discountValue !== undefined ? payload.discountValue : current.discountValue,
      payload.minOrderAmount !== undefined ? payload.minOrderAmount : current.minOrderAmount,
      payload.maxDiscountAmount !== undefined
        ? payload.maxDiscountAmount
        : current.maxDiscountAmount,
      payload.usageLimit !== undefined ? payload.usageLimit : current.usageLimit,
      payload.startsAt !== undefined ? payload.startsAt : current.startsAt,
      payload.expiresAt !== undefined ? payload.expiresAt : current.expiresAt,
      payload.isActive !== undefined ? Boolean(payload.isActive) : current.isActive,
      id,
    ]
  );
  return mapCoupon(res.rows[0]);
}
