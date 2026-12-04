import { body } from 'express-validator';
import validateRequest from '../middleware/validateRequest.js';

export const updateSettingsValidator = [
  body('storeName')
    .optional()
    .trim()
    .isLength({ min: 2, max: 120 })
    .withMessage('Store name must be between 2 and 120 characters'),
  body('storeTagline')
    .optional()
    .trim()
    .isLength({ min: 2, max: 200 })
    .withMessage('Tagline must be between 2 and 200 characters'),
  body('storeDescription')
    .optional()
    .trim()
    .isLength({ min: 5, max: 2000 })
    .withMessage('Description must be between 5 and 2000 characters'),
  body('supportEmail')
    .optional()
    .trim()
    .isEmail()
    .withMessage('Support email must be a valid email address'),
  body('supportPhone')
    .optional()
    .trim()
    .isLength({ min: 3, max: 40 })
    .withMessage('Support phone must be between 3 and 40 characters'),
  body('businessAddress')
    .optional()
    .isObject()
    .withMessage('businessAddress must be an object'),
  body('logoUrl')
    .optional({ values: 'null' })
    .custom((val) => {
      if (val === '' || val === null) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        throw new Error('logoUrl must be a valid http/https URL');
      }
    }),
  body('currencyCode')
    .optional()
    .trim()
    .matches(/^[A-Za-z]{3}$/)
    .withMessage('currencyCode must be a 3-letter ISO currency code (e.g. USD, EUR, GBP)'),
  body('locale')
    .optional()
    .trim()
    .isLength({ min: 2, max: 20 })
    .withMessage('locale must be between 2 and 20 characters'),
  body('timezone')
    .optional()
    .trim()
    .isLength({ min: 2, max: 64 })
    .withMessage('timezone must be between 2 and 64 characters'),
  body('taxRate')
    .optional()
    .isFloat({ min: 0, max: 0.5 })
    .withMessage('taxRate must be between 0 and 0.50 (50%)')
    .toFloat(),
  body('taxInclusive').optional().isBoolean().withMessage('taxInclusive must be a boolean'),
  body('standardShippingFee')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('standardShippingFee must be 0 or greater')
    .toFloat(),
  body('freeShippingThreshold')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('freeShippingThreshold must be 0 or greater')
    .toFloat(),
  body('orderNumberPrefix')
    .optional()
    .trim()
    .matches(/^[A-Za-z0-9]{2,12}$/)
    .withMessage('orderNumberPrefix must be 2 to 12 alphanumeric characters'),
  body('allowGuestCart').optional().isBoolean(),
  body('enableCod').optional().isBoolean(),
  body('enableSimulatedCard').optional().isBoolean(),
  body('lowStockDefaultThreshold')
    .optional()
    .isInt({ min: 0, max: 1000 })
    .withMessage('lowStockDefaultThreshold must be between 0 and 1000')
    .toInt(),
  body('announcementEnabled').optional().isBoolean(),
  body('announcementText')
    .optional()
    .trim()
    .isLength({ max: 255 })
    .withMessage('announcementText must be 255 characters or fewer'),
  body('cancellationPolicy')
    .optional()
    .trim()
    .isLength({ min: 5, max: 2000 })
    .withMessage('cancellationPolicy must be between 5 and 2000 characters'),
  body('returnPolicy')
    .optional()
    .trim()
    .isLength({ min: 5, max: 2000 })
    .withMessage('returnPolicy must be between 5 and 2000 characters'),
  validateRequest,
];
