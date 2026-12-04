import { Router } from 'express';
import {
  createCategoryHandler,
  deleteCategoryHandler,
  getCategories,
  getCategory,
  updateCategoryHandler,
} from '../controllers/categoryController.js';
import { authenticate, authorizePermission } from '../middleware/authMiddleware.js';
import validateRequest from '../middleware/validateRequest.js';
import {
  categoryIdParamValidation,
  createCategoryValidation,
  updateCategoryValidation,
} from '../validators/categoryValidator.js';

const router = Router();

// Public storefront endpoints
router.get('/', getCategories);
router.get('/:slug', getCategory);

// Backoffice management endpoints
router.post(
  '/',
  authenticate,
  authorizePermission('catalog.manage'),
  createCategoryValidation,
  validateRequest,
  createCategoryHandler
);
router.put(
  '/:id',
  authenticate,
  authorizePermission('catalog.manage'),
  categoryIdParamValidation,
  updateCategoryValidation,
  validateRequest,
  updateCategoryHandler
);
router.delete(
  '/:id',
  authenticate,
  authorizePermission('catalog.manage'),
  categoryIdParamValidation,
  validateRequest,
  deleteCategoryHandler
);

export default router;
