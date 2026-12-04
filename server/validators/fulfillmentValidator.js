import { body, param } from 'express-validator';
import validateRequest from '../middleware/validateRequest.js';
import { isValidMediaUrl } from '../utils/validationHelpers.js';

export const createShipmentValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid order ID required').toInt(),
  body('carrier').optional({ values: 'falsy' }).trim().isLength({ max: 80 }),
  body('trackingNumber').optional({ values: 'falsy' }).trim().isLength({ max: 120 }),
  body('trackingUrl')
    .optional({ values: 'falsy' })
    .trim()
    .custom((val) => {
      if (!isValidMediaUrl(val)) {
        throw new Error('trackingUrl must be a valid http/https URL');
      }
      return true;
    }),
  body('locationId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
  body('status')
    .optional()
    .isIn(['preparing', 'packed', 'shipped', 'in_transit', 'delivered'])
    .withMessage('Invalid initial shipment status'),
  body('items').optional().isArray(),
  body('items.*.orderItemId').if(body('items').exists()).isInt({ min: 1 }).toInt(),
  body('items.*.quantity').if(body('items').exists()).isInt({ min: 1 }).toInt(),
  body('notes').optional({ values: 'falsy' }).trim().isLength({ max: 500 }),
  validateRequest,
];

export const updateShipmentValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid shipment ID required').toInt(),
  body('status')
    .isIn(['preparing', 'packed', 'shipped', 'in_transit', 'delivered', 'returned'])
    .withMessage('Invalid shipment status'),
  body('carrier').optional({ values: 'null' }).trim().isLength({ max: 80 }),
  body('trackingNumber').optional({ values: 'null' }).trim().isLength({ max: 120 }),
  body('notes').optional({ values: 'null' }).trim().isLength({ max: 500 }),
  validateRequest,
];

export const collectCodPaymentValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid order ID required').toInt(),
  body('reference').optional({ values: 'falsy' }).trim().isLength({ max: 120 }),
  body('notes').optional({ values: 'falsy' }).trim().isLength({ max: 500 }),
  validateRequest,
];

export const refundPaymentValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid order ID required').toInt(),
  body('amount').isFloat({ gt: 0 }).withMessage('Refund amount must be greater than 0').toFloat(),
  body('notes').optional({ values: 'falsy' }).trim().isLength({ max: 500 }),
  validateRequest,
];

export const createReturnValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid order ID required').toInt(),
  body('reason').trim().notEmpty().withMessage('Return reason is required').isLength({ max: 150 }),
  body('customerNotes').optional({ values: 'falsy' }).trim().isLength({ max: 1000 }),
  body('items').isArray({ min: 1 }).withMessage('Select at least one item to return'),
  body('items.*.orderItemId').isInt({ min: 1 }).toInt(),
  body('items.*.quantity').isInt({ min: 1 }).toInt(),
  validateRequest,
];

export const processReturnValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid return ID required').toInt(),
  body('status')
    .isIn(['approved', 'received', 'refunded', 'rejected'])
    .withMessage('status must be approved, received, refunded, or rejected'),
  body('refundAmount').optional({ values: 'null' }).isFloat({ min: 0 }).toFloat(),
  body('restockLocationId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
  body('restockCondition').optional().isIn(['sellable', 'damaged']),
  body('adminNotes').optional({ values: 'null' }).trim().isLength({ max: 1000 }),
  validateRequest,
];
