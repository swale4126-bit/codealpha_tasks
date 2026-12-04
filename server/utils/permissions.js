export const PERMISSION_CATALOG = [
  { key: 'reports.view', label: 'Analytics & Audit Logs', description: 'View KPIs, sales summary, and operational audit logs' },
  { key: 'orders.manage', label: 'Orders & Shipments', description: 'Inspect orders, dispatch shipments, record COD cash, issue refunds' },
  { key: 'returns.manage', label: 'Returns & RMAs', description: 'Approve, receive, restock, refund, or reject customer returns' },
  { key: 'catalog.manage', label: 'Catalog & Categories', description: 'Create/edit products, variants, categories, and upload media' },
  { key: 'inventory.manage', label: 'Inventory & Purchasing', description: 'Manage warehouses, transfers, adjustments, suppliers, and POs' },
  { key: 'promotions.manage', label: 'Promotions & Coupons', description: 'Create and toggle storefront promo codes' },
  { key: 'reviews.moderate', label: 'Reviews Moderation', description: 'Approve/hide/flag customer reviews and post store replies' },
  { key: 'customers.manage', label: 'Customers Directory', description: 'Inspect customer history, add notes, and manage account status' },
  { key: 'settings.manage', label: 'Store Settings', description: 'Configure taxes, shipping thresholds, currency, and branding' },
  { key: 'staff.manage', label: 'Staff & Permissions', description: 'Create staff/manager accounts and assign granular permissions' },
];

export const ALL_PERMISSION_KEYS = PERMISSION_CATALOG.map((p) => p.key);

export const DEFAULT_ROLE_PERMISSIONS = {
  admin: ALL_PERMISSION_KEYS,
  manager: [
    'reports.view',
    'orders.manage',
    'returns.manage',
    'catalog.manage',
    'inventory.manage',
    'promotions.manage',
    'reviews.moderate',
    'customers.manage',
  ],
  staff: ['reports.view', 'orders.manage', 'inventory.manage', 'reviews.moderate'],
  customer: [],
};

export function isBackofficeRole(role) {
  return role === 'admin' || role === 'manager' || role === 'staff';
}

export function normalizePermissionsForRole(role, requestedPermissions = null) {
  if (role === 'admin') {
    return ALL_PERMISSION_KEYS;
  }
  if (role === 'customer') {
    return [];
  }
  if (Array.isArray(requestedPermissions)) {
    const allowed = new Set(ALL_PERMISSION_KEYS);
    return [...new Set(requestedPermissions.filter((p) => allowed.has(p)))];
  }
  return DEFAULT_ROLE_PERMISSIONS[role] || [];
}

export function userHasAnyPermission(user, requiredPermissions = []) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (!isBackofficeRole(user.role)) return false;
  if (!requiredPermissions || requiredPermissions.length === 0) return true;
  const userPerms = Array.isArray(user.permissions) ? user.permissions : [];
  return requiredPermissions.some((perm) => userPerms.includes(perm));
}
