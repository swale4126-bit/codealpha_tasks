import api from './api.js';

export async function getInventoryLocations() {
  const res = await api.get('/admin/inventory/locations');
  return res.data.data.locations;
}

export async function createInventoryLocation(payload) {
  const res = await api.post('/admin/inventory/locations', payload);
  return res.data.data.location;
}

export async function updateInventoryLocation(id, payload) {
  const res = await api.patch(`/admin/inventory/locations/${id}`, payload);
  return res.data.data.location;
}

export async function getInventoryLevels(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  );
  const res = await api.get('/admin/inventory/levels', { params: cleanParams });
  return {
    levels: res.data.data.levels,
    meta: res.data.meta,
  };
}

export async function getInventoryMovements(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  );
  const res = await api.get('/admin/inventory/movements', { params: cleanParams });
  return {
    movements: res.data.data.movements,
    meta: res.data.meta,
  };
}

export async function getInventoryReport() {
  const res = await api.get('/admin/inventory/report');
  return res.data.data;
}

export async function adjustInventoryStock(payload) {
  const res = await api.post('/admin/inventory/adjustments', payload);
  return res.data;
}

export async function transferInventoryStock(payload) {
  const res = await api.post('/admin/inventory/transfers', payload);
  return res.data;
}

export async function createStockReservation(payload) {
  const res = await api.post('/admin/inventory/reservations', payload);
  return res.data.data.reservation;
}

export async function releaseStockReservation(id) {
  const res = await api.post(`/admin/inventory/reservations/${id}/release`);
  return res.data;
}

export async function expireStockReservations() {
  const res = await api.post('/admin/inventory/reservations/expire');
  return res.data;
}

// Suppliers & Purchase Orders
export async function getSuppliers(params = {}) {
  const res = await api.get('/admin/suppliers', { params });
  return res.data.data.suppliers;
}

export async function createSupplier(payload) {
  const res = await api.post('/admin/suppliers', payload);
  return res.data.data.supplier;
}

export async function updateSupplier(id, payload) {
  const res = await api.patch(`/admin/suppliers/${id}`, payload);
  return res.data.data.supplier;
}

export async function getPurchaseOrders(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  );
  const res = await api.get('/admin/purchase-orders', { params: cleanParams });
  return {
    purchaseOrders: res.data.data.purchaseOrders,
    meta: res.data.meta,
  };
}

export async function getPurchaseOrderById(id) {
  const res = await api.get(`/admin/purchase-orders/${id}`);
  return res.data.data.purchaseOrder;
}

export async function createPurchaseOrder(payload) {
  const res = await api.post('/admin/purchase-orders', payload);
  return res.data.data.purchaseOrder;
}

export async function updatePurchaseOrderStatus(id, status) {
  const res = await api.patch(`/admin/purchase-orders/${id}/status`, { status });
  return res.data.data.purchaseOrder;
}

export async function receivePurchaseOrderGoods(id, payload) {
  const res = await api.post(`/admin/purchase-orders/${id}/receive`, payload);
  return res.data.data.purchaseOrder;
}
