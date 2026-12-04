import { body, param, query as queryValidator } from 'express-validator';
import { isValidMediaUrl } from '../utils/validationHelpers.js';

function validateOptionalMediaUrl(val) {
  if (val === undefined || val === null || val === '') return true;
  if (!isValidMediaUrl(val)) {
    throw new Error('Must be a valid http/https URL or uploaded media path');
  }
  return true;
}

const variantBodyRules = [
  body('variants').optional().isArray().withMessage('variants must be an array'),
  body('variants.*.id')
    .optional({ values: 'null' })
    .isInt({ min: 1 })
    .withMessage('Variant ID must be a positive integer')
    .toInt(),
  body('variants.*.sku')
    .if(body('variants').exists())
    .trim()
    .notEmpty()
    .withMessage('Each variant requires a SKU')
    .isLength({ min: 2, max: 64 })
    .withMessage('Variant SKU must be between 2 and 64 characters'),
  body('variants.*.title')
    .if(body('variants').exists())
    .trim()
    .notEmpty()
    .withMessage('Each variant requires a title')
    .isLength({ min: 1, max: 180 })
    .withMessage('Variant title must be between 1 and 180 characters'),
  body('variants.*.barcode')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 64 })
    .withMessage('Variant barcode must be 64 characters or fewer'),
  body('variants.*.optionValues')
    .optional()
    .isObject()
    .withMessage('Variant optionValues must be an object'),
  body('variants.*.price')
    .if(body('variants').exists())
    .isFloat({ min: 0 })
    .withMessage('Variant price must be 0 or greater')
    .toFloat(),
  body('variants.*.compareAtPrice')
    .optional({ values: 'null' })
    .isFloat({ min: 0 })
    .withMessage('Variant compareAtPrice must be 0 or greater')
    .toFloat(),
  body('variants.*.costPrice')
    .optional({ values: 'null' })
    .isFloat({ min: 0 })
    .withMessage('Variant costPrice must be 0 or greater')
    .toFloat(),
  body('variants.*.stockQuantity')
    .if(body('variants').exists())
    .isInt({ min: 0 })
    .withMessage('Variant stock quantity must be a non-negative integer')
    .toInt(),
  body('variants.*.lowStockThreshold')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Variant low stock threshold must be a non-negative integer')
    .toInt(),
  body('variants.*.imageUrl').optional({ values: 'null' }).custom(validateOptionalMediaUrl),
  body('variants.*.isActive').optional().isBoolean().withMessage('Variant isActive must be boolean'),
];

const richMetadataRules = [
  body('barcode')
    .optional({ values: 'null' })
    .trim()
    .isLength({ max: 64 })
    .withMessage('Barcode must be 64 characters or fewer'),
  body('brand')
    .optional({ values: 'null' })
    .trim()
    .isLength({ max: 120 })
    .withMessage('Brand must be 120 characters or fewer'),
  body('costPrice')
    .optional({ values: 'null' })
    .isFloat({ min: 0 })
    .withMessage('Cost price must be 0 or greater')
    .toFloat(),
  body('status')
    .optional()
    .isIn(['draft', 'active', 'archived'])
    .withMessage('Status must be draft, active, or archived'),
  body('weight')
    .optional({ values: 'null' })
    .isFloat({ min: 0 })
    .withMessage('Weight must be 0 or greater')
    .toFloat(),
  body('weightUnit')
    .optional()
    .isIn(['kg', 'g', 'lb', 'oz'])
    .withMessage('weightUnit must be one of: kg, g, lb, oz'),
  body('dimensions')
    .optional({ values: 'null' })
    .isObject()
    .withMessage('dimensions must be an object'),
  body('seoTitle')
    .optional({ values: 'null' })
    .trim()
    .isLength({ max: 180 })
    .withMessage('SEO title must be 180 characters or fewer'),
  body('seoDescription')
    .optional({ values: 'null' })
    .trim()
    .isLength({ max: 320 })
    .withMessage('SEO description must be 320 characters or fewer'),
  body('specifications')
    .optional()
    .isArray()
    .withMessage('specifications must be an array of { name, value } pairs'),
  body('variantOptions')
    .optional()
    .isArray()
    .withMessage('variantOptions must be an array of { name, values } options'),
];

export const productIdParamValidation = [
  param('id').isInt({ min: 1 }).withMessage('Product ID must be a positive integer').toInt(),
];

export const listProductsQueryValidation = [
  queryValidator('minPrice')
    .optional({ values: 'falsy' })
    .isFloat({ min: 0 })
    .withMessage('minPrice must be a non-negative number'),
  queryValidator('maxPrice')
    .optional({ values: 'falsy' })
    .isFloat({ min: 0 })
    .withMessage('maxPrice must be a non-negative number'),
  queryValidator('minRating')
    .optional({ values: 'falsy' })
    .isFloat({ min: 0, max: 5 })
    .withMessage('minRating must be between 0 and 5'),
  queryValidator('brand')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 120 }),
  queryValidator('sort')
    .optional({ values: 'falsy' })
    .isIn(['newest', 'price_asc', 'price_desc', 'rating_desc'])
    .withMessage('Invalid sort value'),
  queryValidator('page')
    .optional({ values: 'falsy' })
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer')
    .toInt(),
  queryValidator('limit')
    .optional({ values: 'falsy' })
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be between 1 and 100')
    .toInt(),
];

export const createProductValidation = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Product name is required')
    .isLength({ min: 2, max: 180 })
    .withMessage('Product name must be between 2 and 180 characters'),
  body('categoryId')
    .isInt({ min: 1 })
    .withMessage('Valid categoryId is required')
    .toInt(),
  body('sku')
    .trim()
    .notEmpty()
    .withMessage('SKU is required')
    .isLength({ min: 2, max: 64 })
    .withMessage('SKU must be between 2 and 64 characters'),
  body('shortDescription')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 300 })
    .withMessage('Short description must be 300 characters or fewer'),
  body('description')
    .trim()
    .notEmpty()
    .withMessage('Product description is required')
    .isLength({ min: 10, max: 5000 })
    .withMessage('Description must be between 10 and 5000 characters'),
  body('price').isFloat({ min: 0 }).withMessage('Price must be 0 or greater').toFloat(),
  body('compareAtPrice')
    .optional({ values: 'null' })
    .isFloat({ min: 0 })
    .withMessage('compareAtPrice must be 0 or greater')
    .toFloat()
    .custom((val, { req }) => {
      if (val !== null && val !== undefined && val < Number(req.body.price)) {
        throw new Error('compareAtPrice must be greater than or equal to price');
      }
      return true;
    }),
  body('stockQuantity')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Stock quantity must be a non-negative integer')
    .toInt(),
  body('lowStockThreshold')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Low stock threshold must be a non-negative integer')
    .toInt(),
  body('isFeatured').optional().isBoolean().withMessage('isFeatured must be a boolean'),
  body('isActive').optional().isBoolean().withMessage('isActive must be a boolean'),
  body('images').optional().isArray().withMessage('images must be an array'),
  body('images.*.imageUrl')
    .if(body('images').exists())
    .trim()
    .custom((val) => {
      if (!isValidMediaUrl(val)) {
        throw new Error('Each product image must have a valid http/https URL or uploaded path');
      }
      return true;
    }),
  body('images.*.altText').optional({ values: 'falsy' }).trim().isLength({ max: 200 }),
  body('images.*.isPrimary').optional().isBoolean(),
  ...richMetadataRules,
  ...variantBodyRules,
];

export const updateProductValidation = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 180 })
    .withMessage('Product name must be between 2 and 180 characters'),
  body('categoryId')
    .optional()
    .isInt({ min: 1 })
    .withMessage('categoryId must be a positive integer')
    .toInt(),
  body('sku')
    .optional()
    .trim()
    .isLength({ min: 2, max: 64 })
    .withMessage('SKU must be between 2 and 64 characters'),
  body('shortDescription')
    .optional({ values: 'null' })
    .trim()
    .isLength({ max: 300 }),
  body('description')
    .optional()
    .trim()
    .isLength({ min: 10, max: 5000 })
    .withMessage('Description must be between 10 and 5000 characters'),
  body('price').optional().isFloat({ min: 0 }).withMessage('Price must be 0 or greater').toFloat(),
  body('compareAtPrice')
    .optional({ values: 'null' })
    .isFloat({ min: 0 })
    .withMessage('compareAtPrice must be 0 or greater')
    .toFloat(),
  body('stockQuantity')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Stock quantity must be a non-negative integer')
    .toInt(),
  body('lowStockThreshold')
    .optional()
    .isInt({ min: 0 })
    .toInt(),
  body('isFeatured').optional().isBoolean(),
  body('isActive').optional().isBoolean(),
  body('images').optional().isArray(),
  body('images.*.imageUrl')
    .if(body('images').exists())
    .trim()
    .custom((val) => {
      if (!isValidMediaUrl(val)) {
        throw new Error('Each product image must have a valid http/https URL or uploaded path');
      }
      return true;
    }),
  body('images.*.altText').optional({ values: 'falsy' }).trim().isLength({ max: 200 }),
  body('images.*.isPrimary').optional().isBoolean(),
  ...richMetadataRules,
  ...variantBodyRules,
];
