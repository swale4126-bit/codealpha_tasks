import AppError from '../utils/AppError.js';
import slugify from '../utils/slugify.js';
import { findCategoryById } from '../models/categoryModel.js';
import { getStoreSettings } from '../models/settingsModel.js';
import {
  createProductWithImages,
  deleteProductSafely,
  findDistinctBrands,
  findProductByIdOrSlug,
  findProducts,
  findRelatedProducts,
  updateProductWithImages,
} from '../models/productModel.js';

function resolveStatusFlags(payload, existing = null) {
  let nextStatus;
  if (payload.status !== undefined) {
    nextStatus = payload.status;
  } else if (payload.isActive !== undefined) {
    nextStatus = payload.isActive ? 'active' : 'archived';
  } else {
    nextStatus = existing ? existing.status : 'active';
  }

  const nextIsActive = nextStatus === 'active';
  const nextDeletedAt =
    nextStatus === 'archived' ? existing?.deletedAt || new Date() : null;

  return {
    status: nextStatus,
    isActive: nextIsActive,
    deletedAt: nextDeletedAt,
  };
}

function validatePublishReadiness({ name, sku, categoryId, description, price }) {
  if (!name || !String(name).trim()) {
    throw new AppError(400, 'Product name is required before publishing.');
  }
  if (!sku || !String(sku).trim()) {
    throw new AppError(400, 'Product SKU is required before publishing.');
  }
  if (!categoryId) {
    throw new AppError(400, 'Category is required before publishing.');
  }
  if (!description || String(description).trim().length < 10) {
    throw new AppError(400, 'Product description (min 10 characters) is required before publishing.');
  }
  if (price === undefined || price === null || Number(price) < 0) {
    throw new AppError(400, 'Valid non-negative price is required before publishing.');
  }
}

export async function listStorefrontProducts(filters) {
  return findProducts({
    ...filters,
    includeInactive: false,
    includeCost: false,
  });
}

export async function listCatalogBrands({ includeInactive = false } = {}) {
  return findDistinctBrands({ includeInactive });
}

export async function getProductDetails(idOrSlug) {
  const product = await findProductByIdOrSlug(idOrSlug, {
    includeInactive: false,
    includeCost: false,
  });
  if (!product) {
    throw new AppError(404, 'Product not found.');
  }

  const relatedProducts = await findRelatedProducts(product.category.id, product.id, 4);
  return { product, relatedProducts };
}

export async function addProduct(payload) {
  const category = await findCategoryById(payload.categoryId);
  if (!category) {
    throw new AppError(400, 'Selected category does not exist.');
  }

  const baseSlug = slugify(payload.name);
  if (!baseSlug) {
    throw new AppError(400, 'Product name must contain alphanumeric characters.');
  }

  const statusFlags = resolveStatusFlags(payload, null);
  if (statusFlags.status === 'active') {
    validatePublishReadiness(payload);
  }

  const slug = `${baseSlug}-${slugify(payload.sku)}`;
  let resolvedLowStockThreshold = payload.lowStockThreshold;
  if (resolvedLowStockThreshold === undefined) {
    const settings = await getStoreSettings('default');
    resolvedLowStockThreshold = settings.lowStockDefaultThreshold;
  }

  return createProductWithImages({
    ...payload,
    ...statusFlags,
    lowStockThreshold: resolvedLowStockThreshold,
    slug,
  });
}

export async function editProduct(id, payload) {
  const existing = await findProductByIdOrSlug(id, {
    includeInactive: true,
    includeCost: true,
  });
  if (!existing) {
    throw new AppError(404, 'Product not found.');
  }

  if (payload.categoryId !== undefined) {
    const category = await findCategoryById(payload.categoryId);
    if (!category) {
      throw new AppError(400, 'Selected category does not exist.');
    }
  }

  const nextPrice = payload.price !== undefined ? payload.price : existing.price;
  const nextCompare =
    payload.compareAtPrice !== undefined ? payload.compareAtPrice : existing.compareAtPrice;
  if (nextCompare !== null && nextCompare < nextPrice) {
    throw new AppError(400, 'compareAtPrice must be greater than or equal to price.');
  }

  const statusFlags = resolveStatusFlags(payload, existing);
  if (statusFlags.status === 'active') {
    validatePublishReadiness({
      name: payload.name ?? existing.name,
      sku: payload.sku ?? existing.sku,
      categoryId: payload.categoryId ?? existing.category.id,
      description: payload.description ?? existing.description,
      price: nextPrice,
    });
  }

  let nextSlug;
  if (payload.name !== undefined || payload.sku !== undefined) {
    const nextName = payload.name ?? existing.name;
    const nextSku = payload.sku ?? existing.sku;
    nextSlug = `${slugify(nextName)}-${slugify(nextSku)}`;
  }

  return updateProductWithImages(id, {
    ...payload,
    ...statusFlags,
    ...(nextSlug && { slug: nextSlug }),
  });
}

export async function removeProduct(id) {
  const result = await deleteProductSafely(id);
  if (!result) {
    throw new AppError(404, 'Product not found.');
  }
  return result;
}
