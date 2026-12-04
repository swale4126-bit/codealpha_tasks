import AppError from '../utils/AppError.js';
import { findProductByIdOrSlug } from '../models/productModel.js';
import { evaluateCouponForSubtotal, findCouponByCodeModel } from '../models/couponModel.js';
import {
  applyCouponToUserCartModel,
  clearCartForUser,
  findCartItemByIdForUser,
  findCartItemByProductForUser,
  getCartByUserId,
  mergeItemsIntoUserCart,
  removeCartItemForUser,
  removeCouponFromUserCartModel,
  updateCartItemQuantityForUser,
  upsertCartItemForUser,
} from '../models/cartModel.js';

export async function getUserCart(userId) {
  return getCartByUserId(userId);
}

export async function applyCartCoupon(userId, code) {
  try {
    return await applyCouponToUserCartModel(userId, code);
  } catch (err) {
    if (err.isOperational) throw err;
    throw new AppError(400, err.message);
  }
}

export async function removeCartCoupon(userId) {
  return removeCouponFromUserCartModel(userId);
}

export async function previewCouponForSubtotal(code, subtotal) {
  const coupon = await findCouponByCodeModel(code);
  return evaluateCouponForSubtotal(coupon, subtotal);
}

export async function addItemToUserCart(userId, { productId, variantId = null, quantity }) {
  const product = await findProductByIdOrSlug(productId, {
    includeInactive: false,
    includeCost: false,
  });
  if (!product) {
    throw new AppError(404, 'Product not found or no longer available.');
  }

  let resolvedVariantId = null;
  let availableStock = product.stockQuantity;
  let itemLabel = product.name;

  if (product.hasVariants || (product.variants && product.variants.length > 0)) {
    if (!variantId) {
      throw new AppError(400, `Please select an option for "${product.name}" before adding to cart.`);
    }
    const chosenVariant = product.variants.find(
      (v) => Number(v.id) === Number(variantId) && v.isActive
    );
    if (!chosenVariant) {
      throw new AppError(400, 'Selected product variant is unavailable.');
    }
    resolvedVariantId = chosenVariant.id;
    availableStock = chosenVariant.stockQuantity;
    itemLabel = `${product.name} (${chosenVariant.title})`;
  } else if (variantId) {
    throw new AppError(400, 'Selected product does not support variants.');
  }

  if (availableStock <= 0) {
    throw new AppError(400, `"${itemLabel}" is currently out of stock.`);
  }

  const existingItem = await findCartItemByProductForUser(productId, userId, resolvedVariantId);
  const nextQuantity = (existingItem?.quantity || 0) + quantity;

  if (nextQuantity > availableStock) {
    throw new AppError(
      400,
      `Only ${availableStock} unit(s) of "${itemLabel}" available in stock.`
    );
  }

  return upsertCartItemForUser(userId, productId, nextQuantity, resolvedVariantId);
}

export async function changeCartItemQuantity(userId, itemId, quantity) {
  const item = await findCartItemByIdForUser(itemId, userId);
  if (!item) {
    throw new AppError(404, 'Cart item not found.');
  }

  if (
    item.status !== 'active' ||
    !item.is_active ||
    item.deleted_at !== null ||
    (item.variant_id !== null && !item.variant_is_active)
  ) {
    throw new AppError(400, `"${item.name}" is no longer available.`);
  }

  if (quantity > item.stock_quantity) {
    throw new AppError(
      400,
      `Only ${item.stock_quantity} unit(s) of "${item.name}" available in stock.`
    );
  }

  return updateCartItemQuantityForUser(itemId, userId, quantity);
}

export async function deleteCartItem(userId, itemId) {
  const updatedCart = await removeCartItemForUser(itemId, userId);
  if (!updatedCart) {
    throw new AppError(404, 'Cart item not found.');
  }
  return updatedCart;
}

export async function emptyUserCart(userId) {
  return clearCartForUser(userId);
}

export async function mergeGuestCart(userId, items) {
  if (!items || items.length === 0) {
    return getCartByUserId(userId);
  }
  return mergeItemsIntoUserCart(userId, items);
}
