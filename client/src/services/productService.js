import api from './api.js';

export async function getProducts(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  );
  const res = await api.get('/products', { params: cleanParams });
  return {
    products: res.data.data.products,
    meta: res.data.meta,
  };
}

export async function getCatalogBrands() {
  const res = await api.get('/products/brands');
  return res.data.data.brands;
}

export async function getProductByIdOrSlug(idOrSlug) {
  const res = await api.get(`/products/${idOrSlug}`);
  return res.data.data;
}

export async function createProduct(productData) {
  const res = await api.post('/products', productData);
  return res.data.data;
}

export async function updateProduct(id, productData) {
  const res = await api.put(`/products/${id}`, productData);
  return res.data.data;
}

export async function deleteProduct(id) {
  const res = await api.delete(`/products/${id}`);
  return res.data;
}
