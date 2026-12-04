import { Router } from 'express';
import { authenticate, authorize, authorizePermission } from '../middleware/authMiddleware.js';
import validateRequest from '../middleware/validateRequest.js';
import {
  bulkUpdateProductsCategory,
  bulkUpdateProductsStatus,
  createStaffMember,
  getAdminProductById,
  getAdminProducts,
  getAdminReviews,
  getAuditLogsHandler,
  getCustomerDetail,
  getCustomers,
  getDashboard,
  getOrders,
  getSalesSummary,
  getStaffDirectory,
  moderateReviewHandler,
  updateCustomerNotes,
  updateCustomerStatus,
  updateOrderStatus,
  updateProductStock,
  updateStaffMember,
} from '../controllers/adminController.js';
import {
  bulkProductCategoryValidator,
  bulkProductStatusValidator,
  createStaffValidator,
  moderateReviewValidator,
  salesSummaryValidator,
  updateCustomerNotesValidator,
  updateCustomerStatusValidator,
  updateInventoryValidator,
  updateOrderStatusValidator,
  updateStaffValidator,
} from '../validators/adminValidator.js';
import { productIdParamValidation } from '../validators/productValidator.js';
import {
  getAdminSettingsHandler,
  updateAdminSettingsHandler,
} from '../controllers/settingsController.js';
import { updateSettingsValidator } from '../validators/settingsValidator.js';
import { uploadProductImageHandler } from '../controllers/uploadController.js';
import {
  adjustInventoryHandler,
  createLocationHandler,
  createReservationHandler,
  expireReservationsHandler,
  getInventoryLevelsHandler,
  getInventoryMovementsHandler,
  getInventoryReportHandler,
  getLocationsHandler,
  releaseReservationHandler,
  transferInventoryHandler,
  updateLocationHandler,
} from '../controllers/inventoryController.js';
import {
  adjustStockValidator,
  createLocationValidator,
  createReservationValidator,
  inventoryQueryValidator,
  reservationIdParamValidator,
  transferStockValidator,
  updateLocationValidator,
} from '../validators/inventoryValidator.js';
import {
  createPurchaseOrderHandler,
  createSupplierHandler,
  getPurchaseOrderByIdHandler,
  getPurchaseOrdersHandler,
  getSuppliersHandler,
  receivePurchaseOrderHandler,
  updatePurchaseOrderStatusHandler,
  updateSupplierHandler,
} from '../controllers/purchasingController.js';
import {
  createPurchaseOrderValidator,
  createSupplierValidator,
  poIdParamValidator,
  receivePurchaseOrderValidator,
  updatePurchaseOrderStatusValidator,
  updateSupplierValidator,
} from '../validators/purchasingValidator.js';
import {
  collectOrderPaymentHandler,
  createShipmentHandler,
  getAdminReturnsHandler,
  processAdminReturnHandler,
  refundOrderPaymentHandler,
  updateShipmentHandler,
} from '../controllers/fulfillmentController.js';
import {
  collectCodPaymentValidator,
  createShipmentValidator,
  processReturnValidator,
  refundPaymentValidator,
  updateShipmentValidator,
} from '../validators/fulfillmentValidator.js';
import {
  createCouponHandler,
  getCouponsHandler,
  updateCouponHandler,
} from '../controllers/couponController.js';
import {
  createCouponValidator,
  updateCouponValidator,
} from '../validators/couponValidator.js';

const router = Router();

// Protect all backoffice endpoints with authentication and backoffice role check
router.use(authenticate, authorize('admin', 'manager', 'staff'));

router.get('/dashboard', authorizePermission('reports.view'), getDashboard);
router.get('/sales-summary', authorizePermission('reports.view'), salesSummaryValidator, getSalesSummary);
router.get('/audit-logs', authorizePermission('reports.view', 'staff.manage'), getAuditLogsHandler);

router.get('/settings', authorizePermission('settings.manage'), getAdminSettingsHandler);
router.put('/settings', authorizePermission('settings.manage'), updateSettingsValidator, updateAdminSettingsHandler);

router.get('/products', authorizePermission('catalog.manage', 'inventory.manage'), getAdminProducts);
router.patch('/products/bulk-status', authorizePermission('catalog.manage'), bulkProductStatusValidator, bulkUpdateProductsStatus);
router.patch('/products/bulk-category', authorizePermission('catalog.manage'), bulkProductCategoryValidator, bulkUpdateProductsCategory);
router.get('/products/:id', authorizePermission('catalog.manage', 'inventory.manage'), productIdParamValidation, validateRequest, getAdminProductById);
router.patch('/products/:id/inventory', authorizePermission('inventory.manage', 'catalog.manage'), updateInventoryValidator, updateProductStock);

router.post('/uploads/product-image', authorizePermission('catalog.manage'), uploadProductImageHandler);

// Phase 6: Multi-location inventory, ledger & reservations
router.get('/inventory/locations', authorizePermission('inventory.manage', 'orders.manage', 'returns.manage'), getLocationsHandler);
router.post('/inventory/locations', authorizePermission('inventory.manage'), createLocationValidator, createLocationHandler);
router.patch('/inventory/locations/:id', authorizePermission('inventory.manage'), updateLocationValidator, updateLocationHandler);
router.get('/inventory/levels', authorizePermission('inventory.manage'), inventoryQueryValidator, getInventoryLevelsHandler);
router.get('/inventory/movements', authorizePermission('inventory.manage'), inventoryQueryValidator, getInventoryMovementsHandler);
router.get('/inventory/report', authorizePermission('inventory.manage', 'reports.view'), getInventoryReportHandler);
router.post('/inventory/adjustments', authorizePermission('inventory.manage'), adjustStockValidator, adjustInventoryHandler);
router.post('/inventory/transfers', authorizePermission('inventory.manage'), transferStockValidator, transferInventoryHandler);
router.post('/inventory/reservations', authorizePermission('inventory.manage'), createReservationValidator, createReservationHandler);
router.post('/inventory/reservations/expire', authorizePermission('inventory.manage'), expireReservationsHandler);
router.post(
  '/inventory/reservations/:id/release',
  authorizePermission('inventory.manage'),
  reservationIdParamValidator,
  releaseReservationHandler
);

// Phase 6: Suppliers & Purchase Orders
router.get('/suppliers', authorizePermission('inventory.manage'), getSuppliersHandler);
router.post('/suppliers', authorizePermission('inventory.manage'), createSupplierValidator, createSupplierHandler);
router.patch('/suppliers/:id', authorizePermission('inventory.manage'), updateSupplierValidator, updateSupplierHandler);
router.get('/purchase-orders', authorizePermission('inventory.manage'), inventoryQueryValidator, getPurchaseOrdersHandler);
router.post('/purchase-orders', authorizePermission('inventory.manage'), createPurchaseOrderValidator, createPurchaseOrderHandler);
router.get('/purchase-orders/:id', authorizePermission('inventory.manage'), poIdParamValidator, getPurchaseOrderByIdHandler);
router.patch(
  '/purchase-orders/:id/status',
  authorizePermission('inventory.manage'),
  updatePurchaseOrderStatusValidator,
  updatePurchaseOrderStatusHandler
);
router.post('/purchase-orders/:id/receive', authorizePermission('inventory.manage'), receivePurchaseOrderValidator, receivePurchaseOrderHandler);

// Phase 7: Orders, COD collection, refunds, shipments, returns & coupons
router.get('/orders', authorizePermission('orders.manage'), getOrders);
router.patch('/orders/:id/status', authorizePermission('orders.manage'), updateOrderStatusValidator, updateOrderStatus);
router.post('/orders/:id/payment-collect', authorizePermission('orders.manage'), collectCodPaymentValidator, collectOrderPaymentHandler);
router.post('/orders/:id/payment-refund', authorizePermission('orders.manage'), refundPaymentValidator, refundOrderPaymentHandler);
router.post('/orders/:id/shipments', authorizePermission('orders.manage'), createShipmentValidator, createShipmentHandler);
router.patch('/shipments/:id', authorizePermission('orders.manage'), updateShipmentValidator, updateShipmentHandler);

router.get('/returns', authorizePermission('returns.manage', 'orders.manage'), getAdminReturnsHandler);
router.patch('/returns/:id', authorizePermission('returns.manage'), processReturnValidator, processAdminReturnHandler);

router.get('/coupons', authorizePermission('promotions.manage'), getCouponsHandler);
router.post('/coupons', authorizePermission('promotions.manage'), createCouponValidator, createCouponHandler);
router.patch('/coupons/:id', authorizePermission('promotions.manage'), updateCouponValidator, updateCouponHandler);

// Phase 8: Customer management, review moderation & staff permissions
router.get('/customers', authorizePermission('customers.manage'), getCustomers);
router.get('/customers/:id', authorizePermission('customers.manage'), getCustomerDetail);
router.patch('/customers/:id/status', authorizePermission('customers.manage'), updateCustomerStatusValidator, updateCustomerStatus);
router.patch('/customers/:id/notes', authorizePermission('customers.manage'), updateCustomerNotesValidator, updateCustomerNotes);

router.get('/reviews', authorizePermission('reviews.moderate'), getAdminReviews);
router.patch('/reviews/:id', authorizePermission('reviews.moderate'), moderateReviewValidator, moderateReviewHandler);

router.get('/staff', authorizePermission('staff.manage'), getStaffDirectory);
router.post('/staff', authorizePermission('staff.manage'), createStaffValidator, createStaffMember);
router.patch('/staff/:id', authorizePermission('staff.manage'), updateStaffValidator, updateStaffMember);

export default router;
