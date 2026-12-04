import bcrypt from 'bcryptjs';
import env from '../config/env.js';
import {
  fetchDashboardMetrics,
  fetchSalesSummary,
  findAdminCustomerDetail,
  findAdminCustomers,
  findAdminOrders,
  setCustomerActiveStatus,
  setCustomerAdminNotes,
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
import {
  createStaffAccountModel,
  findAllStaffUsers,
  findUserByEmailWithPassword,
  updateStaffAccountModel,
} from '../models/userModel.js';
import { findAdminReviewsModel, moderateReviewModel } from '../models/reviewModel.js';
import { fetchAuditLogsModel, recordAuditLog } from '../models/auditModel.js';
import { ALL_PERMISSION_KEYS, DEFAULT_ROLE_PERMISSIONS, PERMISSION_CATALOG } from '../utils/permissions.js';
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

export async function getCustomerDetailData(customerId) {
  const detail = await findAdminCustomerDetail(customerId);
  if (!detail) {
    throw new AppError(404, 'Customer account not found.');
  }
  return detail;
}

export async function saveCustomerNotes(customerId, adminNotes, actorUser = null) {
  const updated = await setCustomerAdminNotes(customerId, adminNotes);
  if (!updated) {
    throw new AppError(404, 'Customer account not found.');
  }
  if (actorUser) {
    await recordAuditLog(null, {
      actorUser,
      action: 'customer.notes_updated',
      resourceType: 'user',
      resourceId: updated.id,
      summary: `Updated internal notes for customer ${updated.email}`,
    });
  }
  return updated;
}

export async function getStaffDirectoryData() {
  const staff = await findAllStaffUsers();
  return {
    staff,
    permissionCatalog: PERMISSION_CATALOG,
    defaultRolePermissions: DEFAULT_ROLE_PERMISSIONS,
  };
}

export async function createStaffAccountService(
  { fullName, email, password, phone, role, permissions },
  actorUser
) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await findUserByEmailWithPassword(normalizedEmail);
  if (existing) {
    throw new AppError(409, 'An account with this email address already exists.');
  }

  const passwordHash = await bcrypt.hash(password, env.security.bcryptSaltRounds);
  const created = await createStaffAccountModel({
    fullName,
    email: normalizedEmail,
    passwordHash,
    phone,
    role,
    permissions,
  });

  await recordAuditLog(null, {
    actorUser,
    action: 'staff.created',
    resourceType: 'user',
    resourceId: created.id,
    summary: `Created ${created.role} account for ${created.email}`,
    metadata: { role: created.role, permissions: created.permissions },
  });

  return created;
}

export async function updateStaffAccountService(
  targetUserId,
  { fullName, phone, role, permissions, isActive },
  actorUser
) {
  const targetId = Number(targetUserId);
  if (targetId === Number(actorUser.id)) {
    if (isActive === false) {
      throw new AppError(400, 'You cannot deactivate your own account.');
    }
    if (role && role !== 'admin' && actorUser.role === 'admin') {
      throw new AppError(400, 'Administrators cannot downgrade their own role.');
    }
    if (
      Array.isArray(permissions) &&
      actorUser.role !== 'admin' &&
      !permissions.includes('staff.manage')
    ) {
      throw new AppError(400, 'You cannot remove your own staff management permission.');
    }
  }

  const sanitizedPerms = Array.isArray(permissions)
    ? permissions.filter((p) => ALL_PERMISSION_KEYS.includes(p))
    : undefined;

  const updated = await updateStaffAccountModel(targetId, {
    fullName,
    phone,
    role,
    permissions: sanitizedPerms,
    isActive,
  });
  if (!updated) {
    throw new AppError(404, 'Staff or admin account not found.');
  }

  await recordAuditLog(null, {
    actorUser,
    action: 'staff.updated',
    resourceType: 'user',
    resourceId: updated.id,
    summary: `Updated team member ${updated.email} (role=${updated.role}, active=${updated.isActive})`,
    metadata: { role: updated.role, permissions: updated.permissions, isActive: updated.isActive },
  });

  return updated;
}

export async function getAdminReviewsList(filters) {
  return findAdminReviewsModel(filters);
}

export async function moderateAdminReview(reviewId, { status, adminReply }, actorUser) {
  const updated = await moderateReviewModel(reviewId, {
    status,
    adminReply,
    actorUserId: actorUser?.id || null,
  });
  if (!updated) {
    throw new AppError(404, 'Review not found.');
  }

  await recordAuditLog(null, {
    actorUser,
    action: 'review.moderated',
    resourceType: 'review',
    resourceId: updated.id,
    summary: `Moderated review #${updated.id} (status=${updated.status})`,
    metadata: { status: updated.status, hasReply: Boolean(updated.adminReply) },
  });

  return updated;
}

export async function getAuditLogsList(filters) {
  return fetchAuditLogsModel(filters);
}
