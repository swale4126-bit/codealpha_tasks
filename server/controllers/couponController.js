import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { addCoupon, editCoupon, listAllCoupons } from '../services/couponService.js';
import { recordAuditLog } from '../models/auditModel.js';

export const getCouponsHandler = asyncHandler(async (_req, res) => {
  const coupons = await listAllCoupons();
  return sendSuccess(res, {
    message: 'Coupons retrieved successfully',
    data: { coupons },
  });
});

export const createCouponHandler = asyncHandler(async (req, res) => {
  const coupon = await addCoupon(req.body);
  await recordAuditLog(null, {
    actorUser: req.user,
    action: 'coupon.created',
    resourceType: 'coupon',
    resourceId: coupon.id,
    summary: `Created promo code "${coupon.code}" (${coupon.discountType})`,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: `Promo code "${coupon.code}" created`,
    data: { coupon },
  });
});

export const updateCouponHandler = asyncHandler(async (req, res) => {
  const coupon = await editCoupon(req.params.id, req.body);
  await recordAuditLog(null, {
    actorUser: req.user,
    action: 'coupon.updated',
    resourceType: 'coupon',
    resourceId: coupon.id,
    summary: `Updated promo code "${coupon.code}" (active=${coupon.isActive})`,
  });
  return sendSuccess(res, {
    message: `Promo code "${coupon.code}" updated`,
    data: { coupon },
  });
});
