import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, RefreshCw, Shield, X } from 'lucide-react';
import {
  createAdminStaff,
  getAdminAuditLogs,
  getAdminStaff,
  updateAdminStaff,
} from '../../services/adminService.js';
import useAuth from '../../hooks/useAuth.js';
import useToast from '../../hooks/useToast.js';
import { extractApiError, formatDateTime } from '../../utils/formatters.js';
import Badge from '../../components/common/Badge.jsx';
import Button from '../../components/common/Button.jsx';
import { Input, Select } from '../../components/common/FormField.jsx';
import Pagination from '../../components/common/Pagination.jsx';
import { ErrorState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';

export default function AdminTeamAuditPage() {
  const { user: currentUser, hasPermission } = useAuth();
  const toast = useToast();

  const canManageStaff = hasPermission('staff.manage');
  const canViewAudit = hasPermission('reports.view', 'staff.manage');
  const [activeTab, setActiveTab] = useState(canManageStaff ? 'team' : 'audit');

  // Staff state
  const [staffData, setStaffData] = useState({
    staff: [],
    permissionCatalog: [],
    defaultRolePermissions: {},
  });
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [staffError, setStaffError] = useState(null);

  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [staffForm, setStaffForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    role: 'staff',
    permissions: [],
    isActive: true,
  });
  const [savingStaff, setSavingStaff] = useState(false);

  // Audit log state
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditMeta, setAuditMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [auditSearch, setAuditSearch] = useState('');
  const [auditResource, setAuditResource] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const [loadingAudit, setLoadingAudit] = useState(false);

  const loadStaff = useCallback(async () => {
    if (!canManageStaff) return;
    setLoadingStaff(true);
    setStaffError(null);
    try {
      const data = await getAdminStaff();
      setStaffData(data);
    } catch (err) {
      setStaffError(extractApiError(err, 'Failed to load staff directory.'));
    } finally {
      setLoadingStaff(false);
    }
  }, [canManageStaff]);

  const loadAudit = useCallback(async () => {
    if (!canViewAudit) return;
    setLoadingAudit(true);
    try {
      const res = await getAdminAuditLogs({
        search: auditSearch || undefined,
        resourceType: auditResource || undefined,
        page: auditPage,
        limit: 20,
      });
      setAuditLogs(res.logs || []);
      setAuditMeta(res.meta || { page: 1, limit: 20, total: 0, totalPages: 1 });
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load audit activity.'));
    } finally {
      setLoadingAudit(false);
    }
  }, [canViewAudit, auditSearch, auditResource, auditPage, toast]);

  useEffect(() => {
    if (activeTab === 'team') loadStaff();
    if (activeTab === 'audit') loadAudit();
  }, [activeTab, loadStaff, loadAudit]);

  const openCreateModal = () => {
    const defaultRole = 'staff';
    setEditingStaff(null);
    setStaffForm({
      fullName: '',
      email: '',
      phone: '',
      password: '',
      role: defaultRole,
      permissions: staffData.defaultRolePermissions?.[defaultRole] || [],
      isActive: true,
    });
    setStaffModalOpen(true);
  };

  const openEditModal = (member) => {
    setEditingStaff(member);
    setStaffForm({
      fullName: member.fullName,
      email: member.email,
      phone: member.phone || '',
      password: '',
      role: member.role,
      permissions: member.permissions || [],
      isActive: Boolean(member.isActive),
    });
    setStaffModalOpen(true);
  };

  const handleRoleChange = (nextRole) => {
    const template = staffData.defaultRolePermissions?.[nextRole] || [];
    setStaffForm((prev) => ({
      ...prev,
      role: nextRole,
      permissions: template,
    }));
  };

  const togglePermission = (permKey) => {
    if (staffForm.role === 'admin') return;
    setStaffForm((prev) => {
      const exists = prev.permissions.includes(permKey);
      return {
        ...prev,
        permissions: exists
          ? prev.permissions.filter((k) => k !== permKey)
          : [...prev.permissions, permKey],
      };
    });
  };

  const handleSaveStaff = async (e) => {
    e.preventDefault();
    setSavingStaff(true);
    try {
      if (editingStaff) {
        await updateAdminStaff(editingStaff.id, {
          fullName: staffForm.fullName.trim(),
          phone: staffForm.phone.trim() || null,
          role: staffForm.role,
          permissions: staffForm.permissions,
          isActive: staffForm.isActive,
        });
        toast.success(`Updated "${staffForm.fullName}".`);
      } else {
        await createAdminStaff({
          fullName: staffForm.fullName.trim(),
          email: staffForm.email.trim(),
          password: staffForm.password,
          phone: staffForm.phone.trim() || undefined,
          role: staffForm.role,
          permissions: staffForm.permissions,
        });
        toast.success(`Created ${staffForm.role} account for ${staffForm.email}.`);
      }
      setStaffModalOpen(false);
      await loadStaff();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save team member.'));
    } finally {
      setSavingStaff(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Team Permissions &amp; Audit Log
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Configure backoffice staff roles, granular permissions, and inspect immutable operational logs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => (activeTab === 'team' ? loadStaff() : loadAudit())}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
          {canManageStaff && activeTab === 'team' && (
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Staff Member
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-stone-200 bg-white p-1 shadow-xs w-fit">
        {canManageStaff && (
          <button
            type="button"
            onClick={() => setActiveTab('team')}
            className={`cursor-pointer rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'team'
                ? 'bg-brand-500 text-white shadow-xs'
                : 'text-slate-600 hover:bg-stone-100'
            }`}
          >
            Staff &amp; Permissions
          </button>
        )}
        {canViewAudit && (
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`cursor-pointer rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'audit'
                ? 'bg-brand-500 text-white shadow-xs'
                : 'text-slate-600 hover:bg-stone-100'
            }`}
          >
            Operational Audit Log
          </button>
        )}
      </div>

      {activeTab === 'team' && canManageStaff && (
        loadingStaff ? (
          <LoadingSpinner label="Loading team members..." />
        ) : staffError ? (
          <ErrorState message={staffError} onRetry={loadStaff} />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 bg-stone-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Permissions</th>
                    <th className="px-4 py-3">Last Sign-In</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-slate-700">
                  {staffData.staff.map((m) => (
                    <tr key={m.id} className="hover:bg-stone-50/60">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">
                          {m.fullName}
                          {m.id === currentUser?.id && (
                            <span className="ml-1.5 text-[10px] font-semibold text-brand-600">
                              (You)
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-500">{m.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            m.role === 'admin'
                              ? 'brand'
                              : m.role === 'manager'
                                ? 'success'
                                : 'neutral'
                          }
                          className="uppercase tracking-wider"
                        >
                          {m.role}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 max-w-sm">
                        {m.role === 'admin' ? (
                          <span className="text-[11px] font-semibold text-brand-700">
                            Full Superuser Access (*)
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {(m.permissions || []).map((perm) => (
                              <span
                                key={perm}
                                className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700"
                              >
                                {perm}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                        {m.lastLoginAt ? formatDateTime(m.lastLoginAt) : 'Never'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={m.isActive ? 'success' : 'danger'}>
                          {m.isActive ? 'Active' : 'Suspended'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button size="sm" variant="ghost" onClick={() => openEditModal(m)}>
                          <Pencil className="h-3.5 w-3.5" />
                          Edit Access
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {activeTab === 'audit' && canViewAudit && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="search"
              value={auditSearch}
              onChange={(e) => {
                setAuditSearch(e.target.value);
                setAuditPage(1);
              }}
              placeholder="Search actor email, action, or summary..."
              className="w-full sm:w-72"
              inputClassName="h-9 text-xs"
            />
            <Select
              value={auditResource}
              onChange={(e) => {
                setAuditResource(e.target.value);
                setAuditPage(1);
              }}
              selectClassName="h-9 text-xs font-semibold"
            >
              <option value="">All Resources</option>
              <option value="order">Orders</option>
              <option value="return">Returns</option>
              <option value="coupon">Coupons</option>
              <option value="review">Reviews</option>
              <option value="user">Users &amp; Staff</option>
              <option value="store_settings">Settings</option>
            </Select>
          </div>

          {loadingAudit ? (
            <LoadingSpinner label="Loading immutable audit logs..." />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-stone-200 bg-stone-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-3 py-3">Timestamp</th>
                      <th className="px-3 py-3">Actor</th>
                      <th className="px-3 py-3">Event &amp; Resource</th>
                      <th className="px-3 py-3">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-slate-700">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                          No audit log events match your filter criteria.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-stone-50/60">
                          <td className="px-3 py-2.5 whitespace-nowrap text-slate-500">
                            {formatDateTime(log.createdAt)}
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="max-w-44 truncate font-semibold text-slate-900" title={log.actorEmail || 'System'}>
                              {log.actorEmail || 'System'}
                            </p>
                            {log.actorRole && (
                              <span className="font-mono text-[10px] uppercase text-slate-400">
                                {log.actorRole}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <span className="rounded bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                              {log.action}
                            </span>
                            <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                              {log.resourceType}
                              {log.resourceId ? ` #${log.resourceId}` : ''}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 max-w-xs whitespace-normal break-words text-slate-700">
                            {log.summary}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="px-4 pb-4">
                <Pagination
                  page={auditMeta.page}
                  totalPages={auditMeta.totalPages}
                  total={auditMeta.total}
                  itemLabel="events"
                  onPageChange={setAuditPage}
                  className="mt-0"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {staffModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSaveStaff}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-brand-600" />
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {editingStaff ? `Edit Access: ${editingStaff.fullName}` : 'Add Staff Account'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setStaffModalOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Full Name"
                  required
                  value={staffForm.fullName}
                  onChange={(e) => setStaffForm((p) => ({ ...p, fullName: e.target.value }))}
                  inputClassName="h-9 text-xs"
                />
                <Input
                  label="Phone (optional)"
                  value={staffForm.phone}
                  onChange={(e) => setStaffForm((p) => ({ ...p, phone: e.target.value }))}
                  inputClassName="h-9 text-xs"
                />
              </div>

              {!editingStaff && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    type="email"
                    label="Work Email"
                    required
                    value={staffForm.email}
                    onChange={(e) => setStaffForm((p) => ({ ...p, email: e.target.value }))}
                    inputClassName="h-9 text-xs"
                  />
                  <Input
                    type="password"
                    label="Initial Password"
                    required
                    minLength={8}
                    value={staffForm.password}
                    onChange={(e) => setStaffForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="Min 8 chars, upper/lower/num"
                    inputClassName="h-9 text-xs"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block font-semibold text-slate-700">Role Tier</label>
                <Select
                  value={staffForm.role}
                  onChange={(e) => handleRoleChange(e.target.value)}
                  selectClassName="h-9 text-xs"
                >
                  <option value="staff">Staff (Custom Permission Subset)</option>
                  <option value="manager">Manager (Operations Lead)</option>
                  <option value="admin">Administrator (Full Superuser)</option>
                </Select>
              </div>

              <div className="space-y-2 pt-1">
                <p className="font-semibold text-slate-700">Granular Module Permissions</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(staffData.permissionCatalog || []).map((perm) => {
                    const checked =
                      staffForm.role === 'admin' || staffForm.permissions.includes(perm.key);
                    return (
                      <label
                        key={perm.key}
                        className={`flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 ${
                          checked
                            ? 'border-brand-300 bg-brand-50/40'
                            : 'border-stone-200 hover:bg-stone-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={staffForm.role === 'admin'}
                          checked={checked}
                          onChange={() => togglePermission(perm.key)}
                          className="mt-0.5 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
                        />
                        <div>
                          <p className="font-bold text-slate-900">{perm.label}</p>
                          <p className="text-[11px] text-slate-500">{perm.description}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {editingStaff && (
                <label className="flex cursor-pointer items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    checked={staffForm.isActive}
                    onChange={(e) =>
                      setStaffForm((p) => ({ ...p, isActive: e.target.checked }))
                    }
                    className="rounded border-stone-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span className="font-semibold text-slate-700">Account Active</span>
                </label>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={savingStaff}
                onClick={() => setStaffModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={savingStaff}>
                {editingStaff ? 'Save Permissions' : 'Create Staff Account'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
