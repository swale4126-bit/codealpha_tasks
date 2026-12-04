import api from './api.js';

export async function createOrderRequest(payload, idempotencyKey = null) {
  const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined;
  const res = await api.post('/orders', payload, { headers });
  return res.data.data.order;
}

export async function getMyOrdersRequest(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  );
  const res = await api.get('/orders/my-orders', { params: cleanParams });
  return {
    orders: res.data.data.orders,
    meta: res.data.meta,
  };
}

export async function getOrderByIdRequest(orderId) {
  const res = await api.get(`/orders/${orderId}`);
  return res.data.data.order;
}

export async function cancelOrderRequest(orderId) {
  const res = await api.patch(`/orders/${orderId}/cancel`);
  return res.data.data.order;
}

export async function getOrderReturnsRequest(orderId) {
  const res = await api.get(`/orders/${orderId}/returns`);
  return res.data.data.returns;
}

export async function createReturnRequest(orderId, payload) {
  const res = await api.post(`/orders/${orderId}/returns`, payload);
  return res.data.data.returnRequest;
}
