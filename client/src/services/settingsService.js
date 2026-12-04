import api from './api.js';

export async function getPublicSettingsRequest() {
  const res = await api.get('/settings/public');
  return res.data.data.settings;
}

export async function getAdminSettingsRequest() {
  const res = await api.get('/admin/settings');
  return res.data.data.settings;
}

export async function updateAdminSettingsRequest(payload) {
  const res = await api.put('/admin/settings', payload);
  return res.data.data.settings;
}
