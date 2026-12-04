import { body, param } from 'express-validator';
import validateRequest from '../middleware/validateRequest.js';

export const createSupplierValidator = [
  body('name').trim().notEmpty().withMessage('Supplier name is required').isLength({ min: 2, max: 150 }),
  body('code').optional({ values: 'falsy' }).trim().isLength({ min: 2, max: 40 }),
  body('contactName').optional({ values: 'falsy' }).trim().isLength({ max: 120 }),
  body('email').optional({ values: 'falsy' }).trim().isEmail().withMessage('Invalid supplier email'),
  body('phone').optional({ values: 'falsy' }).trim().isLength({ max: 40 }),
  body('paymentTerms').optional({ values: 'falsy' }).trim().isLength({ max: 100 }),
  body('leadTimeDays').optional().isInt({ min: 0, max: 365 }).toInt(),
  validateRequest,
];

export const updateSupplierValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid supplier ID required').toInt(),
  body('name').optional().trim().isLength({ min: 2, max: 150 }),
  body('code').optional({ values: 'null' }).trim().isLength({ min: 2, max: 40 }),
  body('email').optional({ values: 'falsy' }).trim().isEmail(),
  body('leadTimeDays').optional().isInt({ min: 0, max: 365 }).toInt(),
  body('isActive').optional().isBoolean(),
  validateRequest,
];

export const createPurchaseOrderValidator = [
  body('supplierId').isInt({ min: 1 }).withMessage('Valid supplierId is required').toInt(),
  body('locationId').isInt({ min: 1 }).withMessage('Valid destination locationId is required').toInt(),
  body('status').optional().isIn(['draft', 'ordered']).withMessage('Initial status must be draft or ordered'),
  body('supplierReference').optional({ values: 'falsy' }).trim().isLength({ max: 100 }),
  body('expectedDeliveryDate').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid date format'),
  body('items').isArray({ min: 1 }).withMessage('At least one line item is required'),
  body('items.*.productId').isInt({ min: 1 }).withMessage('Each item needs a valid productId').toInt(),
  body('items.*.variantId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
  body('items.*.quantityOrdered').isInt({ min: 1 }).withMessage('Ordered quantity must be >= 1').toInt(),
  body('items.*.unitCost').isFloat({ min: 0 }).withMessage('Unit cost must be >= 0').toFloat(),
  validateRequest,
];

export const poIdParamValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid purchase order ID required').toInt(),
  validateRequest,
];

export const updatePurchaseOrderStatusValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid purchase order ID required').toInt(),
  body('status').isIn(['ordered', 'cancelled']).withMessage('status must be ordered or cancelled'),
  validateRequest,
];

export const receivePurchaseOrderValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid purchase order ID required').toInt(),
  body('items').isArray({ min: 1 }).withMessage('Specify at least one item to receive'),
  body('items.*.itemId').isInt({ min: 1 }).withMessage('Valid PO itemId required').toInt(),
  body('items.*.acceptedQuantity').isInt({ min: 0 }).withMessage('acceptedQuantity must be >= 0').toInt(),
  body('items.*.damagedQuantity').optional().isInt({ min: 0 }).withMessage('damagedQuantity must be >= 0').toInt(),
  body('items.*.unitCost').optional({ values: 'null' }).isFloat({ min: 0 }).toFloat(),
  validateRequest,
];
