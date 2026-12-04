import AppError from '../utils/AppError.js';
import {
  applyInventoryAdjustmentModel,
  createInventoryLocationModel,
  createStockReservationModel,
  expireStaleReservationsModel,
  fetchInventoryLevelsModel,
  fetchInventoryLocationsModel,
  fetchInventoryMovementsModel,
  fetchInventoryReportModel,
  releaseReservationByIdModel,
  transferInventoryBetweenLocations,
  updateInventoryLocationModel,
} from '../models/inventoryModel.js';

export async function listInventoryLocations() {
  return fetchInventoryLocationsModel();
}

export async function addInventoryLocation(payload) {
  return createInventoryLocationModel(payload);
}

export async function editInventoryLocation(id, payload) {
  const updated = await updateInventoryLocationModel(id, payload);
  if (!updated) {
    throw new AppError(404, 'Inventory location not found.');
  }
  return updated;
}

export async function listInventoryLevels(filters) {
  await expireStaleReservationsModel();
  return fetchInventoryLevelsModel(filters);
}

export async function listInventoryMovements(filters) {
  return fetchInventoryMovementsModel(filters);
}

export async function getInventoryOverviewReport() {
  await expireStaleReservationsModel();
  return fetchInventoryReportModel();
}

export async function adjustInventoryStock(payload, adminUserId) {
  return applyInventoryAdjustmentModel({
    ...payload,
    createdBy: adminUserId,
  });
}

export async function transferInventoryStock(payload, adminUserId) {
  return transferInventoryBetweenLocations({
    ...payload,
    createdBy: adminUserId,
  });
}

export async function createTimedStockReservation(payload, adminUserId) {
  return createStockReservationModel({
    ...payload,
    userId: adminUserId,
  });
}

export async function releaseTimedStockReservation(reservationId, adminUserId) {
  return releaseReservationByIdModel(reservationId, adminUserId);
}

export async function runReservationExpirationSweep(adminUserId) {
  return expireStaleReservationsModel(null, { actorId: adminUserId });
}
