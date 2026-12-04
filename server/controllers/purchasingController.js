import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import {
  addSupplier,
  createPurchaseOrder,
  editSupplier,
  getPurchaseOrderDetails,
  listPurchaseOrders,
  listSuppliers,
  receivePurchaseOrderGoods,
  transitionPurchaseOrderStatus,
} from '../services/purchasingService.js';

export const getSuppliersHandler = asyncHandler(async (req, res) => {
  const suppliers = await listSuppliers({
    search: req.query.search,
    includeInactive: req.query.includeInactive !== 'false',
  });
  return sendSuccess(res, {
    message: 'Suppliers retrieved successfully',
    data: { suppliers },
  });
});

export const createSupplierHandler = asyncHandler(async (req, res) => {
  const supplier = await addSupplier(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Supplier profile created',
    data: { supplier },
  });
});

export const updateSupplierHandler = asyncHandler(async (req, res) => {
  const supplier = await editSupplier(req.params.id, req.body);
  return sendSuccess(res, {
    message: 'Supplier profile updated',
    data: { supplier },
  });
});

export const getPurchaseOrdersHandler = asyncHandler(async (req, res) => {
  const { purchaseOrders, meta } = await listPurchaseOrders({
    status: req.query.status,
    supplierId: req.query.supplierId,
    search: req.query.search,
    page: req.query.page,
    limit: req.query.limit,
  });
  return sendSuccess(res, {
    message: 'Purchase orders retrieved successfully',
    data: { purchaseOrders },
    meta,
  });
});

export const getPurchaseOrderByIdHandler = asyncHandler(async (req, res) => {
  const purchaseOrder = await getPurchaseOrderDetails(req.params.id);
  return sendSuccess(res, {
    message: 'Purchase order retrieved successfully',
    data: { purchaseOrder },
  });
});

export const createPurchaseOrderHandler = asyncHandler(async (req, res) => {
  const purchaseOrder = await createPurchaseOrder(req.body, req.user.id);
  return sendSuccess(res, {
    statusCode: 201,
    message: `Purchase order ${purchaseOrder.poNumber} created`,
    data: { purchaseOrder },
  });
});

export const updatePurchaseOrderStatusHandler = asyncHandler(async (req, res) => {
  const purchaseOrder = await transitionPurchaseOrderStatus(req.params.id, req.body.status);
  return sendSuccess(res, {
    message: `Purchase order marked as "${purchaseOrder.status}"`,
    data: { purchaseOrder },
  });
});

export const receivePurchaseOrderHandler = asyncHandler(async (req, res) => {
  const purchaseOrder = await receivePurchaseOrderGoods(req.params.id, req.body, req.user.id);
  return sendSuccess(res, {
    message: `Purchase order receiving recorded (status: ${purchaseOrder.status})`,
    data: { purchaseOrder },
  });
});
