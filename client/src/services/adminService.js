import api from './api.js';

export async function getAdminDashboard() {
  const response = await api.get('/admin/dashboard');
  return response.data.data;
}

export async function getAdminSalesSummary(days = 30) {
  const response = await api.get('/admin/sales-summary', { params: { days } });
  return response.data.data;
}

export async function getAdminProducts(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  );
  const response = await api.get('/admin/products', { params: cleanParams });
  return {
    products: response.data.data.products,
    meta: response.data.meta,
  };
}

export async function getAdminProductDetail(productId) {
  const response = await api.get(`/admin/products/${productId}`);
  return response.data.data.product;
}

export async function bulkUpdateProductStatus(productIds, status) {
  const response = await api.patch('/admin/products/bulk-status', { productIds, status });
  return response.data;
}

export async function bulkAssignProductCategory(productIds, categoryId) {
  const response = await api.patch('/admin/products/bulk-category', { productIds, categoryId });
  return response.data;
}

export async function uploadProductImageFile({ fileName, mimeType, dataBase64 }) {
  const response = await api.post('/admin/uploads/product-image', {
    fileName,
    mimeType,
    dataBase64,
  });
  return response.data.data;
}

export async function getAdminOrders(params = {}) {
  const response = await api.get('/admin/orders', { params });
  return {
    orders: response.data.data,
    meta: response.data.meta,
  };
}

export async function updateAdminOrderStatus(orderId, status) {
  const response = await api.patch(`/admin/orders/${orderId}/status`, { status });
  return response.data;
}

export async function getAdminCustomers(params = {}) {
  const response = await api.get('/admin/customers', { params });
  return {
    customers: response.data.data,
    meta: response.data.meta,
  };
}

export async function updateAdminCustomerStatus(customerId, isActive) {
  const response = await api.patch(`/admin/customers/${customerId}/status`, { isActive });
  return response.data;
}

export async function updateAdminProductInventory(productId, payload) {
  const response = await api.patch(`/admin/products/${productId}/inventory`, payload);
  return response.data;
}

export async function collectAdminOrderPayment(orderId, payload = {}) {
  const response = await api.post(`/admin/orders/${orderId}/payment-collect`, payload);
  return response.data.data.payment;
}

export async function refundAdminOrderPayment(orderId, payload) {
  const response = await api.post(`/admin/orders/${orderId}/payment-refund`, payload);
  return response.data.data.payment;
}

export async function createAdminOrderShipment(orderId, payload) {
  const response = await api.post(`/admin/orders/${orderId}/shipments`, payload);
  return response.data.data;
}

export async function updateAdminShipment(shipmentId, payload) {
  const response = await api.patch(`/admin/shipments/${shipmentId}`, payload);
  return response.data.data.shipment;
}

export async function getAdminReturns(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  );
  const response = await api.get('/admin/returns', { params: cleanParams });
  return {
    returns: response.data.data.returns,
    meta: response.data.meta,
  };
}

export async function processAdminReturn(returnId, payload) {
  const response = await api.patch(`/admin/returns/${returnId}`, payload);
  return response.data.data.returnRequest;
}

export async function getAdminCoupons() {
  const response = await api.get('/admin/coupons');
  return response.data.data.coupons;
}

export async function createAdminCoupon(payload) {
  const response = await api.post('/admin/coupons', payload);
  return response.data.data.coupon;
}

export async function updateAdminCoupon(couponId, payload) {
  const response = await api.patch(`/admin/coupons/${couponId}`, payload);
  return response.data.data.coupon;
}

export async function getAdminCustomerDetail(customerId) {
  const response = await api.get(`/admin/customers/${customerId}`);
  return response.data.data.customer;
}

export async function updateAdminCustomerNotes(customerId, adminNotes) {
  const response = await api.patch(`/admin/customers/${customerId}/notes`, { adminNotes });
  return response.data.data.customer;
}

export async function getAdminReviews(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  );
  const response = await api.get('/admin/reviews', { params: cleanParams });
  return {
    reviews: response.data.data.reviews,
    meta: response.data.meta,
  };
}

export async function moderateAdminReview(reviewId, payload) {
  const response = await api.patch(`/admin/reviews/${reviewId}`, payload);
  return response.data.data.review;
}

export async function getAdminStaff() {
  const response = await api.get('/admin/staff');
  return response.data.data;
}

export async function createAdminStaff(payload) {
  const response = await api.post('/admin/staff', payload);
  return response.data.data.staff;
}

export async function updateAdminStaff(staffId, payload) {
  const response = await api.patch(`/admin/staff/${staffId}`, payload);
  return response.data.data.staff;
}

export async function getAdminAuditLogs(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  );
  const response = await api.get('/admin/audit-logs', { params: cleanParams });
  return {
    logs: response.data.data.logs,
    meta: response.data.meta,
  };
}
