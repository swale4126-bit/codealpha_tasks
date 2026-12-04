import AppError from '../utils/AppError.js';
import {
  getPublicStoreSettings,
  getStoreSettings,
  updateStoreSettings,
} from '../models/settingsModel.js';

export async function fetchPublicSettings() {
  return getPublicStoreSettings('default');
}

export async function fetchAdminSettings() {
  return getStoreSettings('default');
}

export async function saveAdminSettings(payload, adminUserId) {
  const current = await getStoreSettings('default');
  const nextCod = payload.enableCod !== undefined ? Boolean(payload.enableCod) : current.enableCod;
  const nextCard =
    payload.enableSimulatedCard !== undefined
      ? Boolean(payload.enableSimulatedCard)
      : current.enableSimulatedCard;

  if (!nextCod && !nextCard) {
    throw new AppError(
      400,
      'At least one payment method (Cash on Delivery or Simulated Demo Card) must remain enabled.'
    );
  }

  return updateStoreSettings(payload, adminUserId, 'default');
}
