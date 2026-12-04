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

// Phase 6: Multi-location inventory, ledger & reservations
router.get('/inventory/locations', getLocationsHandler);
router.post('/inventory/locations', createLocationValidator, createLocationHandler);
router.patch('/inventory/locations/:id', updateLocationValidator, updateLocationHandler);
router.get('/inventory/levels', inventoryQueryValidator, getInventoryLevelsHandler);
router.get('/inventory/movements', inventoryQueryValidator, getInventoryMovementsHandler);
router.get('/inventory/report', getInventoryReportHandler);
router.post('/inventory/adjustments', adjustStockValidator, adjustInventoryHandler);
router.post('/inventory/transfers', transferStockValidator, transferInventoryHandler);
router.post('/inventory/reservations', createReservationValidator, createReservationHandler);
router.post('/inventory/reservations/expire', expireReservationsHandler);
router.post(
  '/inventory/reservations/:id/release',
  reservationIdParamValidator,
  releaseReservationHandler
);

// Phase 6: Suppliers & Purchase Orders
router.get('/suppliers', getSuppliersHandler);
router.post('/suppliers', createSupplierValidator, createSupplierHandler);
router.patch('/suppliers/:id', updateSupplierValidator, updateSupplierHandler);
router.get('/purchase-orders', inventoryQueryValidator, getPurchaseOrdersHandler);
router.post('/purchase-orders', createPurchaseOrderValidator, createPurchaseOrderHandler);
router.get('/purchase-orders/:id', poIdParamValidator, getPurchaseOrderByIdHandler);
router.patch(
  '/purchase-orders/:id/status',
  updatePurchaseOrderStatusValidator,
  updatePurchaseOrderStatusHandler
);
router.post('/purchase-orders/:id/receive', receivePurchaseOrderValidator, receivePurchaseOrderHandler);

router.get('/orders', getOrders);
router.patch('/orders/:id/status', updateOrderStatusValidator, updateOrderStatus);

// Phase 7: Payments (COD collection & refunds), Shipments, Returns & Coupons
router.post('/orders/:id/payment-collect', collectCodPaymentValidator, collectOrderPaymentHandler);
router.post('/orders/:id/payment-refund', refundPaymentValidator, refundOrderPaymentHandler);
router.post('/orders/:id/shipments', createShipmentValidator, createShipmentHandler);
router.patch('/shipments/:id', updateShipmentValidator, updateShipmentHandler);

router.get('/returns', getAdminReturnsHandler);
router.patch('/returns/:id', processReturnValidator, processAdminReturnHandler);

router.get('/coupons', getCouponsHandler);
router.post('/coupons', createCouponValidator, createCouponHandler);
router.patch('/coupons/:id', updateCouponValidator, updateCouponHandler);

router.get('/customers', getCustomers);
router.patch('/customers/:id/status', updateCustomerStatusValidator, updateCustomerStatus);

export default router;
