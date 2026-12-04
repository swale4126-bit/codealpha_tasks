import AppError from '../utils/AppError.js';
import {
  createCouponModel,
  findAllCouponsModel,
  findCouponByIdModel,
  updateCouponModel,
} from '../models/couponModel.js';

export async function listAllCoupons() {
  return findAllCouponsModel();
}

export async function addCoupon(payload) {
  return createCouponModel(payload);
}

export async function editCoupon(id, payload) {
  const existing = await findCouponByIdModel(id);
  if (!existing) {
    throw new AppError(404, 'Coupon not found.');
  }
  return updateCouponModel(id, payload);
}
