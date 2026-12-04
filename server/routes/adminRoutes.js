import { Router } from 'express';
import { authenticate, authorize } from '../middleware/authMiddleware.js';
import {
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
  salesSummaryValidator,
  updateCustomerStatusValidator,
  updateInventoryValidator,
  updateOrderStatusValidator,
} from '../validators/adminValidator.js';
import {
  getAdminSettingsHandler,
  updateAdminSettingsHandler,
} from '../controllers/settingsController.js';
import { updateSettingsValidator } from '../validators/settingsValidator.js';

const router = Router();

// Protect all admin endpoints with authentication and admin role check
router.use(authenticate, authorize('admin'));

router.get('/dashboard', getDashboard);
router.get('/sales-summary', salesSummaryValidator, getSalesSummary);
router.get('/settings', getAdminSettingsHandler);
router.put('/settings', updateSettingsValidator, updateAdminSettingsHandler);
router.get('/products', getAdminProducts);
router.get('/orders', getOrders);
router.patch('/orders/:id/status', updateOrderStatusValidator, updateOrderStatus);
router.get('/customers', getCustomers);
router.patch('/customers/:id/status', updateCustomerStatusValidator, updateCustomerStatus);
router.patch('/products/:id/inventory', updateInventoryValidator, updateProductStock);

export default router;
