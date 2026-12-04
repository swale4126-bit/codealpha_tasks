import AppError from '../utils/AppError.js';
import {
  createPurchaseOrderModel,
  createSupplierModel,
  fetchPurchaseOrdersModel,
  fetchSuppliersModel,
  findPurchaseOrderByIdModel,
  findSupplierByIdModel,
  receivePurchaseOrderItemsModel,
  updatePurchaseOrderStatusModel,
  updateSupplierModel,
} from '../models/purchasingModel.js';

export async function listSuppliers(filters) {
  return fetchSuppliersModel(filters);
}

export async function getSupplierDetails(id) {
  const supplier = await findSupplierByIdModel(id);
  if (!supplier) {
    throw new AppError(404, 'Supplier not found.');
  }
  return supplier;
}

export async function addSupplier(payload) {
  return createSupplierModel(payload);
}

export async function editSupplier(id, payload) {
  const updated = await updateSupplierModel(id, payload);
  if (!updated) {
    throw new AppError(404, 'Supplier not found.');
  }
  return updated;
}

export async function listPurchaseOrders(filters) {
  return fetchPurchaseOrdersModel(filters);
}

export async function getPurchaseOrderDetails(id) {
  const po = await findPurchaseOrderByIdModel(id);
  if (!po) {
    throw new AppError(404, 'Purchase order not found.');
  }
  return po;
}

export async function createPurchaseOrder(payload, adminUserId) {
  return createPurchaseOrderModel({
    ...payload,
    createdBy: adminUserId,
  });
}

export async function transitionPurchaseOrderStatus(id, status) {
  return updatePurchaseOrderStatusModel(id, status);
}

export async function receivePurchaseOrderGoods(id, payload, adminUserId) {
  return receivePurchaseOrderItemsModel(id, {
    ...payload,
    createdBy: adminUserId,
  });
}
