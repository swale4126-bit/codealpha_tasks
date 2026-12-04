import { body, param, query } from 'express-validator';
import validateRequest from '../middleware/validateRequest.js';
import { ALL_PERMISSION_KEYS } from '../utils/permissions.js';

export const updateOrderStatusValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid order ID is required'),
  body('status')
    .isIn(['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'])
    .withMessage(
      'Status must be one of: pending, confirmed, processing, shipped, delivered, cancelled'
    ),
  validateRequest,
];

export const updateInventoryValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid product ID is required'),
  body('stockQuantity')
    .isInt({ min: 0 })
    .withMessage('Stock quantity must be an integer 0 or greater'),
  body('lowStockThreshold')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Low stock threshold must be an integer 0 or greater'),
  validateRequest,
];

export const bulkProductStatusValidator = [
  body('productIds')
    .isArray({ min: 1 })
    .withMessage('Select at least one product'),
  body('productIds.*')
    .isInt({ min: 1 })
    .withMessage('Each productId must be a positive integer')
    .toInt(),
  body('status')
    .isIn(['draft', 'active', 'archived'])
    .withMessage('status must be one of: draft, active, archived'),
  validateRequest,
];

export const bulkProductCategoryValidator = [
  body('productIds')
    .isArray({ min: 1 })
    .withMessage('Select at least one product'),
  body('productIds.*')
    .isInt({ min: 1 })
    .withMessage('Each productId must be a positive integer')
    .toInt(),
  body('categoryId')
    .isInt({ min: 1 })
    .withMessage('Valid categoryId is required')
    .toInt(),
  validateRequest,
];

export const updateCustomerStatusValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid customer ID is required'),
  body('isActive').isBoolean().withMessage('isActive must be a boolean (true or false)'),
  validateRequest,
];

export const salesSummaryValidator = [
  query('days')
    .optional()
    .isInt({ min: 1, max: 365 })
    .withMessage('Days parameter must be between 1 and 365'),
  validateRequest,
];

export const updateCustomerNotesValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid customer ID is required').toInt(),
  body('adminNotes').optional({ values: 'null' }).trim().isLength({ max: 2000 }),
  validateRequest,
];

export const createStaffValidator = [
  body('fullName')
    .trim()
    .notEmpty()
    .withMessage('Full name is required')
    .isLength({ min: 2, max: 120 }),
  body('email')
    .trim()
    .notEmpty()
    .isEmail()
    .withMessage('Valid email is required')
    .normalizeEmail({ gmail_remove_dots: false }),
  body('password')
    .notEmpty()
    .isLength({ min: 8, max: 72 })
    .withMessage('Password must be 8-72 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/)
    .withMessage('Password must include uppercase, lowercase, and numeric characters'),
  body('phone').optional({ values: 'falsy' }).trim().isLength({ max: 30 }),
  body('role').isIn(['staff', 'manager', 'admin']).withMessage('role must be staff, manager, or admin'),
  body('permissions').optional().isArray(),
  body('permissions.*').optional().isIn(ALL_PERMISSION_KEYS).withMessage('Invalid permission key'),
  validateRequest,
];

export const updateStaffValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid staff user ID is required').toInt(),
  body('fullName').optional().trim().isLength({ min: 2, max: 120 }),
  body('phone').optional({ values: 'null' }).trim().isLength({ max: 30 }),
  body('role').optional().isIn(['staff', 'manager', 'admin']),
  body('permissions').optional().isArray(),
  body('permissions.*').optional().isIn(ALL_PERMISSION_KEYS),
  body('isActive').optional().isBoolean(),
  validateRequest,
];

export const moderateReviewValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid review ID is required').toInt(),
  body('status')
    .optional()
    .isIn(['pending', 'approved', 'hidden', 'flagged'])
    .withMessage('status must be pending, approved, hidden, or flagged'),
  body('adminReply').optional({ values: 'null' }).trim().isLength({ max: 1500 }),
  validateRequest,
];
