import { body, param, query as queryValidator } from 'express-validator';
import validateRequest from '../middleware/validateRequest.js';

export const createLocationValidator = [
  body('code')
    .trim()
    .notEmpty()
    .withMessage('Location code is required')
    .isLength({ min: 2, max: 32 })
    .withMessage('Code must be between 2 and 32 characters'),
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Location name is required')
    .isLength({ min: 2, max: 120 }),
  body('type')
    .optional()
    .isIn(['warehouse', 'store', 'fulfillment_hub'])
    .withMessage('type must be warehouse, store, or fulfillment_hub'),
  body('isDefault').optional().isBoolean(),
  validateRequest,
];

export const updateLocationValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid location ID required').toInt(),
  body('name').optional().trim().isLength({ min: 2, max: 120 }),
  body('type').optional().isIn(['warehouse', 'store', 'fulfillment_hub']),
  body('isActive').optional().isBoolean(),
  body('isDefault').optional().isBoolean(),
  validateRequest,
];

export const adjustStockValidator = [
  body('locationId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
  body('productId').isInt({ min: 1 }).withMessage('Valid productId is required').toInt(),
  body('variantId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
  body('mode')
    .isIn(['delta', 'count', 'receipt', 'damage', 'recover', 'target_available'])
    .withMessage('mode must be delta, count, receipt, damage, recover, or target_available'),
  body('quantity')
    .isInt({ min: -100000, max: 100000 })
    .withMessage('Quantity must be a valid integer')
    .toInt(),
  body('reorderPoint').optional({ values: 'null' }).isInt({ min: 0 }).toInt(),
  body('reason')
    .trim()
    .notEmpty()
    .withMessage('Adjustment reason is required for the audit ledger')
    .isLength({ max: 500 }),
  validateRequest,
];

export const transferStockValidator = [
  body('fromLocationId').isInt({ min: 1 }).withMessage('Valid fromLocationId is required').toInt(),
  body('toLocationId').isInt({ min: 1 }).withMessage('Valid toLocationId is required').toInt(),
  body('productId').isInt({ min: 1 }).withMessage('Valid productId is required').toInt(),
  body('variantId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
  body('quantity').isInt({ min: 1 }).withMessage('Transfer quantity must be at least 1').toInt(),
  body('reason').optional({ values: 'falsy' }).trim().isLength({ max: 500 }),
  validateRequest,
];

export const createReservationValidator = [
  body('locationId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
  body('productId').isInt({ min: 1 }).withMessage('Valid productId is required').toInt(),
  body('variantId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
  body('quantity').isInt({ min: 1 }).withMessage('Reservation quantity must be at least 1').toInt(),
  body('expiresInMinutes').optional().isInt({ min: 1, max: 43200 }).toInt(),
  body('notes').optional({ values: 'falsy' }).trim().isLength({ max: 500 }),
  validateRequest,
];

export const reservationIdParamValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid reservation ID required').toInt(),
  validateRequest,
];

export const inventoryQueryValidator = [
  queryValidator('locationId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  queryValidator('productId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  queryValidator('page').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  queryValidator('limit').optional({ values: 'falsy' }).isInt({ min: 1, max: 100 }).toInt(),
  validateRequest,
];
