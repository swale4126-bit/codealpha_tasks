import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import {
  addInventoryLocation,
  adjustInventoryStock,
  createTimedStockReservation,
  editInventoryLocation,
  getInventoryOverviewReport,
  listInventoryLevels,
  listInventoryLocations,
  listInventoryMovements,
  releaseTimedStockReservation,
  runReservationExpirationSweep,
  transferInventoryStock,
} from '../services/inventoryService.js';

export const getLocationsHandler = asyncHandler(async (_req, res) => {
  const locations = await listInventoryLocations();
  return sendSuccess(res, {
    message: 'Inventory locations retrieved successfully',
    data: { locations },
  });
});

export const createLocationHandler = asyncHandler(async (req, res) => {
  const location = await addInventoryLocation(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Inventory location created successfully',
    data: { location },
  });
});

export const updateLocationHandler = asyncHandler(async (req, res) => {
  const location = await editInventoryLocation(req.params.id, req.body);
  return sendSuccess(res, {
    message: 'Inventory location updated successfully',
    data: { location },
  });
});

export const getInventoryLevelsHandler = asyncHandler(async (req, res) => {
  const { levels, meta } = await listInventoryLevels({
    locationId: req.query.locationId,
    search: req.query.search,
    lowStockOnly: req.query.lowStockOnly,
    page: req.query.page,
    limit: req.query.limit,
  });
  return sendSuccess(res, {
    message: 'Inventory levels retrieved successfully',
    data: { levels },
    meta,
  });
});

export const getInventoryMovementsHandler = asyncHandler(async (req, res) => {
  const { movements, meta } = await listInventoryMovements({
    locationId: req.query.locationId,
    productId: req.query.productId,
    movementType: req.query.movementType,
    search: req.query.search,
    page: req.query.page,
    limit: req.query.limit,
  });
  return sendSuccess(res, {
    message: 'Inventory movement ledger retrieved successfully',
    data: { movements },
    meta,
  });
});

export const getInventoryReportHandler = asyncHandler(async (_req, res) => {
  const report = await getInventoryOverviewReport();
  return sendSuccess(res, {
    message: 'Inventory valuation & health report generated',
    data: report,
  });
});

export const adjustInventoryHandler = asyncHandler(async (req, res) => {
  const result = await adjustInventoryStock(req.body, req.user.id);
  return sendSuccess(res, {
    message: 'Inventory adjusted and recorded in audit ledger',
    data: result,
  });
});

export const transferInventoryHandler = asyncHandler(async (req, res) => {
  const result = await transferInventoryStock(req.body, req.user.id);
  return sendSuccess(res, {
    message: `Transferred ${result.quantity} unit(s) cleanly`,
    data: result,
  });
});

export const createReservationHandler = asyncHandler(async (req, res) => {
  const reservation = await createTimedStockReservation(req.body, req.user.id);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Stock reservation created',
    data: { reservation },
  });
});

export const releaseReservationHandler = asyncHandler(async (req, res) => {
  const result = await releaseTimedStockReservation(req.params.id, req.user.id);
  return sendSuccess(res, {
    message: 'Stock reservation released back to available inventory',
    data: result,
  });
});

export const expireReservationsHandler = asyncHandler(async (req, res) => {
  const result = await runReservationExpirationSweep(req.user.id);
  return sendSuccess(res, {
    message: `Released ${result.expiredCount} expired stock reservation(s)`,
    data: result,
  });
});
