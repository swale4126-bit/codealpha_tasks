import {
  fetchDashboardMetrics,
  fetchSalesSummary,
  findAdminCustomers,
  findAdminOrders,
  setCustomerActiveStatus,
  setProductInventory,
  updateOrderStatusModel,
} from '../models/adminModel.js';
import { findCategoryById } from '../models/categoryModel.js';
import {
  bulkAssignProductCategoryModel,
  bulkUpdateProductStatusModel,
  findProductByIdOrSlug,
  findProducts,
} from '../models/productModel.js';
import AppError from '../utils/AppError.js';

export async function getAdminProductsList(filters) {
  return await findProducts({
    ...filters,
    includeInactive: true,
    includeCost: true,
  });
}

export async function getAdminProductDetail(productId) {
  const product = await findProductByIdOrSlug(productId, {
    includeInactive: true,
    includeCost: true,
  });
  if (!product) {
    throw new AppError(404, 'Product not found.');
  }
  return product;
}

export async function bulkChangeProductStatus(productIds, status) {
  return bulkUpdateProductStatusModel(productIds, status);
}

export async function bulkChangeProductCategory(productIds, categoryId) {
  const category = await findCategoryById(categoryId);
  if (!category) {
    throw new AppError(400, 'Selected target category does not exist.');
  }
  return bulkAssignProductCategoryModel(productIds, categoryId);
}

export async function getDashboardData() {
  return await fetchDashboardMetrics();
}

export async function getSalesSummaryData(days = 30) {
  const parsedDays = Math.min(Math.max(parseInt(days, 10) || 30, 1), 365);
  return await fetchSalesSummary(parsedDays);
}

export async function getAdminOrdersList(filters) {
  return await findAdminOrders(filters);
}

export async function changeOrderStatus(orderId, nextStatus, actorUserId = null) {
  const updated = await updateOrderStatusModel(orderId, nextStatus, actorUserId);
  if (!updated) {
    const error = new Error('Order not found.');
    error.statusCode = 404;
    throw error;
  }
  return updated;
}

export async function getAdminCustomersList(filters) {
  return await findAdminCustomers(filters);
}

export async function toggleCustomerActive(customerId, isActive, currentAdminId) {
  if (parseInt(customerId, 10) === parseInt(currentAdminId, 10)) {
    const error = new Error('Administrators cannot modify their own active account status.');
    error.statusCode = 400;
    throw error;
  }

  const updated = await setCustomerActiveStatus(customerId, isActive);
  if (!updated) {
    const error = new Error('Customer account not found or cannot be modified.');
    error.statusCode = 404;
    throw error;
  }
  return updated;
}

export async function updateInventory(
  productId,
  stockQuantity,
  lowStockThreshold,
  actorUserId = null
) {
  const updated = await setProductInventory(
    productId,
    stockQuantity,
    lowStockThreshold,
    actorUserId
  );
  if (!updated) {
    const error = new Error('Product not found.');
    error.statusCode = 404;
    throw error;
  }
  return updated;
}
