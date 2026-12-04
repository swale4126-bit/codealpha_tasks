import { Router } from 'express';
import {
  addCartItem,
  applyCouponHandler,
  clearCart,
  getCart,
  mergeCart,
  previewCouponHandler,
  removeCartItem,
  removeCouponHandler,
  updateCartItem,
} from '../controllers/cartController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import validateRequest from '../middleware/validateRequest.js';
import {
  addCartItemValidation,
  cartItemIdParamValidation,
  mergeCartValidation,
  updateCartItemValidation,
} from '../validators/cartValidator.js';
import { applyCouponValidator } from '../validators/couponValidator.js';

const router = Router();

// Public coupon preview endpoint for guest cart estimates
router.post('/preview-coupon', applyCouponValidator, previewCouponHandler);

router.use(authenticate);

router.get('/', getCart);
router.post('/items', addCartItemValidation, validateRequest, addCartItem);
router.patch(
  '/items/:itemId',
  cartItemIdParamValidation,
  updateCartItemValidation,
  validateRequest,
  updateCartItem
);
router.delete('/items/:itemId', cartItemIdParamValidation, validateRequest, removeCartItem);
router.delete('/', clearCart);
router.post('/merge', mergeCartValidation, validateRequest, mergeCart);
router.post('/coupon', applyCouponValidator, applyCouponHandler);
router.delete('/coupon', removeCouponHandler);

export default router;
