import api from './api.js';

export async function getCartRequest() {
  const res = await api.get('/cart');
  return res.data.data.cart;
}

export async function addCartItemRequest({ productId, variantId = null, quantity }) {
  const payload = { productId, quantity };
  if (variantId) {
    payload.variantId = variantId;
  }
  const res = await api.post('/cart/items', payload);
  return res.data.data.cart;
}

export async function updateCartItemRequest(itemId, quantity) {
  const res = await api.patch(`/cart/items/${itemId}`, { quantity });
  return res.data.data.cart;
}

export async function removeCartItemRequest(itemId) {
  const res = await api.delete(`/cart/items/${itemId}`);
  return res.data.data.cart;
}

export async function clearCartRequest() {
  const res = await api.delete('/cart');
  return res.data.data.cart;
}

export async function mergeCartRequest(items) {
  const res = await api.post('/cart/merge', { items });
  return res.data.data.cart;
}

export async function applyCouponRequest(code) {
  const res = await api.post('/cart/coupon', { code });
  return res.data.data.cart;
}

export async function removeCouponRequest() {
  const res = await api.delete('/cart/coupon');
  return res.data.data.cart;
}

export async function previewCouponRequest(code, subtotal = 0) {
  const res = await api.post('/cart/preview-coupon', { code, subtotal });
  return res.data.data;
}
