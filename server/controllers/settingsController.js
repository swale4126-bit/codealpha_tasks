import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import {
  fetchAdminSettings,
  fetchPublicSettings,
  saveAdminSettings,
} from '../services/settingsService.js';
import { recordAuditLog } from '../models/auditModel.js';

export const getPublicSettingsHandler = asyncHandler(async (_req, res) => {
  const settings = await fetchPublicSettings();
  return sendSuccess(res, {
    message: 'Storefront settings retrieved successfully',
    data: { settings },
  });
});

export const getAdminSettingsHandler = asyncHandler(async (_req, res) => {
  const settings = await fetchAdminSettings();
  return sendSuccess(res, {
    message: 'Admin business configuration retrieved successfully',
    data: { settings },
  });
});

export const updateAdminSettingsHandler = asyncHandler(async (req, res) => {
  const settings = await saveAdminSettings(req.body, req.user.id);
  await recordAuditLog(null, {
    actorUser: req.user,
    action: 'settings.updated',
    resourceType: 'store_settings',
    resourceId: settings.id || null,
    summary: `Updated store configuration (${settings.storeName}, ${settings.currencyCode})`,
  });
  return sendSuccess(res, {
    message: 'Business configuration updated successfully',
    data: { settings },
  });
});
