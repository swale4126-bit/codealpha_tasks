import { Router } from 'express';
import { authenticate, authorize } from '../middleware/authMiddleware.js';
import validateRequest from '../middleware/validateRequest.js';
import {
  bulkUpdateProductsCategory,
  bulkUpdateProductsStatus,
  getAdminProductById,
  getAdminProducts,
  getCustomers,
  getDashboard,
  getOrders,
  getSalesSummary,
  updateCustomerStatus,
  updateOrderStatus,
  updateProductStock,
} from '../controllers/adminController.js';
import {
  bulkProductCategoryValidator,
  bulkProductStatusValidator,
  salesSummaryValidator,
  updateCustomerStatusValidator,
  updateInventoryValidator,
  updateOrderStatusValidator,
} from '../validators/adminValidator.js';
import { productIdParamValidation } from '../validators/productValidator.js';
import {
  getAdminSettingsHandler,
  updateAdminSettingsHandler,
} from '../controllers/settingsController.js';
import { updateSettingsValidator } from '../validators/settingsValidator.js';
import { uploadProductImageHandler } from '../controllers/uploadController.js';

const router = Router();

// Protect all admin endpoints with authentication and admin role check
router.use(authenticate, authorize('admin'));

router.get('/dashboard', getDashboard);
router.get('/sales-summary', salesSummaryValidator, getSalesSummary);
router.get('/settings', getAdminSettingsHandler);
router.put('/settings', updateSettingsValidator, updateAdminSettingsHandler);

router.get('/products', getAdminProducts);
router.patch('/products/bulk-status', bulkProductStatusValidator, bulkUpdateProductsStatus);
router.patch('/products/bulk-category', bulkProductCategoryValidator, bulkUpdateProductsCategory);
router.get('/products/:id', productIdParamValidation, validateRequest, getAdminProductById);
router.patch('/products/:id/inventory', updateInventoryValidator, updateProductStock);

router.post('/uploads/product-image', uploadProductImageHandler);

router.get('/orders', getOrders);
router.patch('/orders/:id/status', updateOrderStatusValidator, updateOrderStatus);
router.get('/customers', getCustomers);
router.patch('/customers/:id/status', updateCustomerStatusValidator, updateCustomerStatus);

export default router;
