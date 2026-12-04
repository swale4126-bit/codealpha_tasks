import { withTransaction } from '../config/db.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import {
  applyRefundToOrderPayment,
  collectCodPaymentModel,
  createReturnRequestModel,
  createShipmentModel,
  fetchAdminReturnsModel,
  findReturnsByOrderId,
  processReturnAdminModel,
  updateShipmentStatusModel,
} from '../models/fulfillmentModel.js';
import { findOrderById } from '../models/orderModel.js';
import AppError from '../utils/AppError.js';

export const collectOrderPaymentHandler = asyncHandler(async (req, res) => {
  const payment = await collectCodPaymentModel(req.params.id, {
    actorUserId: req.user.id,
    reference: req.body.reference,
    notes: req.body.notes,
  });
  return sendSuccess(res, {
    message: 'COD payment recorded as collected',
    data: { payment },
  });
});

export const refundOrderPaymentHandler = asyncHandler(async (req, res) => {
  const payment = await withTransaction(async (client) => {
    const updated = await applyRefundToOrderPayment(client, {
      orderId: req.params.id,
      amount: req.body.amount,
      actorUserId: req.user.id,
      notes: req.body.notes,
    });
    return {
      id: updated.id,
      orderId: updated.order_id,
      paymentStatus: updated.payment_status,
      amount: Number(updated.amount),
      refundedAmount: Number(updated.refunded_amount),
    };
  });
  return sendSuccess(res, {
    message: `Refund processed (${payment.paymentStatus})`,
    data: { payment },
  });
});

export const createShipmentHandler = asyncHandler(async (req, res) => {
  const result = await createShipmentModel(req.params.id, {
    ...req.body,
    actorUserId: req.user.id,
  });
  const order = await findOrderById(req.params.id);
  return sendSuccess(res, {
    statusCode: 201,
    message: `Shipment ${result.shipmentNumber} created (${result.fulfillmentStatus})`,
    data: { shipmentResult: result, order },
  });
});

export const updateShipmentHandler = asyncHandler(async (req, res) => {
  const shipment = await updateShipmentStatusModel(req.params.id, {
    ...req.body,
    actorUserId: req.user.id,
  });
  return sendSuccess(res, {
    message: `Shipment ${shipment.shipmentNumber} updated to "${shipment.status}"`,
    data: { shipment },
  });
});

export const createCustomerReturnHandler = asyncHandler(async (req, res) => {
  const rma = await createReturnRequestModel(req.params.id, req.user.id, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: `Return request ${rma.rmaNumber} submitted`,
    data: { returnRequest: rma },
  });
});

export const getOrderReturnsHandler = asyncHandler(async (req, res) => {
  const order = await findOrderById(
    req.params.id,
    req.user.role === 'admin' ? null : req.user.id
  );
  if (!order) {
    throw new AppError(404, 'Order not found.');
  }
  const returns = await findReturnsByOrderId(order.id);
  return sendSuccess(res, {
    message: 'Order return requests retrieved',
    data: { returns },
  });
});

export const getAdminReturnsHandler = asyncHandler(async (req, res) => {
  const { returns, meta } = await fetchAdminReturnsModel({
    status: req.query.status,
    page: req.query.page,
    limit: req.query.limit,
  });
  return sendSuccess(res, {
    message: 'Return requests retrieved',
    data: { returns },
    meta,
  });
});

export const processAdminReturnHandler = asyncHandler(async (req, res) => {
  const updated = await processReturnAdminModel(req.params.id, {
    ...req.body,
    actorUserId: req.user.id,
  });
  return sendSuccess(res, {
    message: `Return ${updated.rmaNumber} updated to "${updated.status}"`,
    data: { returnRequest: updated },
  });
});
