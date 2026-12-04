import { body, param } from 'express-validator';
import { isValidMediaUrl } from '../utils/validationHelpers.js';

export const categoryIdParamValidation = [
  param('id').isInt({ min: 1 }).withMessage('Category ID must be a positive integer').toInt(),
];

export const createCategoryValidation = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Category name is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Category name must be between 2 and 100 characters'),
  body('parentId')
    .optional({ values: 'null' })
    .isInt({ min: 1 })
    .withMessage('parentId must be a positive integer')
    .toInt(),
  body('description')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Description must be 1000 characters or fewer'),
  body('imageUrl')
    .optional({ values: 'falsy' })
    .trim()
    .custom((val) => {
      if (!isValidMediaUrl(val)) {
        throw new Error('Image URL must be a valid http/https URL or uploaded media path');
      }
      return true;
    }),
];

export const updateCategoryValidation = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Category name must be between 2 and 100 characters'),
  body('parentId')
    .optional({ values: 'null' })
    .custom((val) => {
      if (val === null || val === '') return true;
      const num = Number(val);
      if (!Number.isInteger(num) || num < 1) {
        throw new Error('parentId must be a positive integer');
      }
      return true;
    }),
  body('description')
    .optional({ values: 'null' })
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Description must be 1000 characters or fewer'),
  body('imageUrl')
    .optional({ values: 'falsy' })
    .trim()
    .custom((val) => {
      if (!isValidMediaUrl(val)) {
        throw new Error('Image URL must be a valid http/https URL or uploaded media path');
      }
      return true;
    }),
];
