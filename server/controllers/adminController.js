import {
  bulkChangeProductCategory,
  bulkChangeProductStatus,
  changeOrderStatus,
  createStaffAccountService,
  getAdminCustomersList,
  getAdminOrdersList,
  getAdminProductDetail,
  getAdminProductsList,
  getAdminReviewsList,
  getAuditLogsList,
  getCustomerDetailData,
  getDashboardData,
  getSalesSummaryData,
  getStaffDirectoryData,
  moderateAdminReview,
  saveCustomerNotes,
  toggleCustomerActive,
  updateInventory,
  updateStaffAccountService,
} from '../services/adminService.js';
import { recordAuditLog } from '../models/auditModel.js';

export async function getAdminProducts(req, res, next) {
  try {
    const result = await getAdminProductsList({
      search: req.query.search,
      category: req.query.category,
      brand: req.query.brand,
      status: req.query.status,
      inStock: req.query.inStock,
      lowStock: req.query.lowStock,
      sort: req.query.sort,
      page: req.query.page,
      limit: req.query.limit,
    });
    res.json({
      success: true,
      data: { products: result.products },
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}

export async function getAdminProductById(req, res, next) {
  try {
    const product = await getAdminProductDetail(req.params.id);
    res.json({
      success: true,
      data: { product },
    });
  } catch (error) {
    next(error);
  }
}

export async function bulkUpdateProductsStatus(req, res, next) {
  try {
    const result = await bulkChangeProductStatus(req.body.productIds, req.body.status);
    res.json({
      success: true,
      message: `${result.updatedCount} product(s) updated to "${result.status}" status.`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function bulkUpdateProductsCategory(req, res, next) {
  try {
    const result = await bulkChangeProductCategory(req.body.productIds, req.body.categoryId);
    res.json({
      success: true,
      message: `${result.updatedCount} product(s) reassigned to selected category.`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getDashboard(req, res, next) {
  try {
    const data = await getDashboardData();
    res.json({
      success: true,
      message: 'Admin dashboard metrics retrieved successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function getSalesSummary(req, res, next) {
  try {
    const data = await getSalesSummaryData(req.query.days);
    res.json({
      success: true,
      message: 'Sales summary retrieved successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function getOrders(req, res, next) {
  try {
    const { status, search, page = 1, limit = 15 } = req.query;
    const result = await getAdminOrdersList({
      status,
      search,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
    res.json({
      success: true,
      data: result.orders,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateOrderStatus(req, res, next) {
  try {
    const orderId = req.params.id;
    const { status } = req.body;
    const updated = await changeOrderStatus(orderId, status, req.user.id);
    await recordAuditLog(null, {
      actorUser: req.user,
      action: 'order.status_updated',
      resourceType: 'order',
      resourceId: orderId,
      summary: `Updated order ${updated.order_number || '#' + orderId} status to "${status}"`,
    });
    res.json({
      success: true,
      message: `Order status updated to '${status}'.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

export async function getCustomers(req, res, next) {
  try {
    const { search, page = 1, limit = 15 } = req.query;
    const result = await getAdminCustomersList({
      search,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
    res.json({
      success: true,
      data: result.customers,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}

export async function getCustomerDetail(req, res, next) {
  try {
    const customer = await getCustomerDetailData(req.params.id);
    res.json({
      success: true,
      data: { customer },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateCustomerNotes(req, res, next) {
  try {
    const updated = await saveCustomerNotes(req.params.id, req.body.adminNotes, req.user);
    res.json({
      success: true,
      message: 'Customer internal notes saved.',
      data: { customer: updated },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateCustomerStatus(req, res, next) {
  try {
    const customerId = req.params.id;
    const { isActive } = req.body;
    const updated = await toggleCustomerActive(customerId, isActive, req.user.id);
    await recordAuditLog(null, {
      actorUser: req.user,
      action: 'customer.status_changed',
      resourceType: 'user',
      resourceId: customerId,
      summary: `${isActive ? 'Activated' : 'Suspended'} customer ${updated.email}`,
    });
    res.json({
      success: true,
      message: `Customer account ${isActive ? 'activated' : 'deactivated'} successfully.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateProductStock(req, res, next) {
  try {
    const productId = req.params.id;
    const { stockQuantity, lowStockThreshold } = req.body;
    const updated = await updateInventory(productId, stockQuantity, lowStockThreshold, req.user.id);
    await recordAuditLog(null, {
      actorUser: req.user,
      action: 'inventory.quick_updated',
      resourceType: 'product',
      resourceId: productId,
      summary: `Adjusted inventory for ${updated.name || '#' + productId} -> ${stockQuantity}`,
    });
    res.json({
      success: true,
      message: 'Product inventory updated successfully.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

export async function getStaffDirectory(_req, res, next) {
  try {
    const data = await getStaffDirectoryData();
    res.json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function createStaffMember(req, res, next) {
  try {
    const staff = await createStaffAccountService(req.body, req.user);
    res.status(201).json({
      success: true,
      message: `Team member "${staff.fullName}" created.`,
      data: { staff },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateStaffMember(req, res, next) {
  try {
    const staff = await updateStaffAccountService(req.params.id, req.body, req.user);
    res.json({
      success: true,
      message: `Team member "${staff.fullName}" updated.`,
      data: { staff },
    });
  } catch (error) {
    next(error);
  }
}

export async function getAdminReviews(req, res, next) {
  try {
    const result = await getAdminReviewsList({
      status: req.query.status,
      rating: req.query.rating,
      search: req.query.search,
      page: req.query.page,
      limit: req.query.limit,
    });
    res.json({
      success: true,
      data: { reviews: result.reviews },
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}

export async function moderateReviewHandler(req, res, next) {
  try {
    const review = await moderateAdminReview(req.params.id, req.body, req.user);
    res.json({
      success: true,
      message: `Review #${review.id} updated (${review.status}).`,
      data: { review },
    });
  } catch (error) {
    next(error);
  }
}

export async function getAuditLogsHandler(req, res, next) {
  try {
    const result = await getAuditLogsList({
      resourceType: req.query.resourceType,
      action: req.query.action,
      search: req.query.search,
      page: req.query.page,
      limit: req.query.limit,
    });
    res.json({
      success: true,
      data: { logs: result.logs },
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}
