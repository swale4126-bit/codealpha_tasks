import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import {
  cancelOrder,
  getCustomerOrders,
  getOrderDetails,
  placeOrder,
} from '../services/orderService.js';

export const checkout = asyncHandler(async (req, res) => {
  const idempotencyKey = req.get('Idempotency-Key') || req.body.idempotencyKey || null;
  const { order, idempotentReplay } = await placeOrder(req.user.id, {
    ...req.body,
    idempotencyKey,
  });
  return sendSuccess(res, {
    statusCode: idempotentReplay ? 200 : 201,
    message: idempotentReplay
      ? 'Order retrieved from idempotent request'
      : 'Order placed successfully',
    data: { order, idempotentReplay },
  });
});

export const getMyOrders = asyncHandler(async (req, res) => {
  const { orders, meta } = await getCustomerOrders(req.user.id, {
    page: req.query.page,
    limit: req.query.limit,
    status: req.query.status,
  });

  return sendSuccess(res, {
    message: 'Orders retrieved successfully',
    data: { orders },
    meta,
  });
});

export const getOrder = asyncHandler(async (req, res) => {
  const order = await getOrderDetails(req.params.id, req.user);
  return sendSuccess(res, {
    message: 'Order details retrieved',
    data: { order },
  });
});

export const cancelMyOrder = asyncHandler(async (req, res) => {
  const order = await cancelOrder(req.params.id, req.user.id);
  return sendSuccess(res, {
    message: 'Order cancelled successfully and inventory restored',
    data: { order },
  });
});
