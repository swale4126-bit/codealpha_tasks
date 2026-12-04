import { body, param } from 'express-validator';
import validateRequest from '../middleware/validateRequest.js';

export const applyCouponValidator = [
  body('code')
    .trim()
    .notEmpty()
    .withMessage('Promo code is required')
    .isLength({ min: 2, max: 40 })
    .withMessage('Promo code must be between 2 and 40 characters'),
  validateRequest,
];

export const createCouponValidator = [
  body('code')
    .trim()
    .notEmpty()
    .withMessage('Coupon code is required')
    .isLength({ min: 2, max: 40 })
    .matches(/^[A-Za-z0-9_-]+$/)
    .withMessage('Coupon code may contain letters, numbers, hyphens, and underscores only'),
  body('description').optional({ values: 'falsy' }).trim().isLength({ max: 255 }),
  body('discountType')
    .isIn(['percentage', 'fixed_amount', 'free_shipping'])
    .withMessage('discountType must be percentage, fixed_amount, or free_shipping'),
  body('discountValue')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('discountValue must be >= 0')
    .toFloat()
    .custom((val, { req }) => {
      if (req.body.discountType === 'percentage' && Number(val) > 100) {
        throw new Error('Percentage discount cannot exceed 100%');
      }
      return true;
    }),
  body('minOrderAmount').optional().isFloat({ min: 0 }).toFloat(),
  body('maxDiscountAmount').optional({ values: 'null' }).isFloat({ min: 0 }).toFloat(),
  body('usageLimit').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
  body('startsAt').optional({ values: 'null' }).isISO8601(),
  body('expiresAt').optional({ values: 'null' }).isISO8601(),
  body('isActive').optional().isBoolean(),
  validateRequest,
];

export const updateCouponValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid coupon ID required').toInt(),
  body('code').optional().trim().isLength({ min: 2, max: 40 }),
  body('description').optional({ values: 'null' }).trim().isLength({ max: 255 }),
  body('discountType').optional().isIn(['percentage', 'fixed_amount', 'free_shipping']),
  body('discountValue').optional().isFloat({ min: 0 }).toFloat(),
  body('minOrderAmount').optional().isFloat({ min: 0 }).toFloat(),
  body('maxDiscountAmount').optional({ values: 'null' }).isFloat({ min: 0 }).toFloat(),
  body('usageLimit').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
  body('startsAt').optional({ values: 'null' }).isISO8601(),
  body('expiresAt').optional({ values: 'null' }).isISO8601(),
  body('isActive').optional().isBoolean(),
  validateRequest,
];
