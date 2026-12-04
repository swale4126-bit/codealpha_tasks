import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { addCoupon, editCoupon, listAllCoupons } from '../services/couponService.js';

export const getCouponsHandler = asyncHandler(async (_req, res) => {
  const coupons = await listAllCoupons();
  return sendSuccess(res, {
    message: 'Coupons retrieved successfully',
    data: { coupons },
  });
});

export const createCouponHandler = asyncHandler(async (req, res) => {
  const coupon = await addCoupon(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: `Promo code "${coupon.code}" created`,
    data: { coupon },
  });
});

export const updateCouponHandler = asyncHandler(async (req, res) => {
  const coupon = await editCoupon(req.params.id, req.body);
  return sendSuccess(res, {
    message: `Promo code "${coupon.code}" updated`,
    data: { coupon },
  });
});
