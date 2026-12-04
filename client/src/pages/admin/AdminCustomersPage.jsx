import { useCallback, useEffect, useState } from 'react';
import { Eye, Mail, Phone, RefreshCw, Search, ShieldCheck, UserCheck, UserX, X } from 'lucide-react';
import {
  getAdminCustomerDetail,
  getAdminCustomers,
  updateAdminCustomerNotes,
  updateAdminCustomerStatus,
} from '../../services/adminService.js';
import useToast from '../../hooks/useToast.js';
import useDebounce from '../../hooks/useDebounce.js';
import useSettings from '../../hooks/useSettings.js';
import { extractApiError, formatDate, formatDateTime } from '../../utils/formatters.js';
import Badge from '../../components/common/Badge.jsx';
import Button from '../../components/common/Button.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { Input, Textarea } from '../../components/common/FormField.jsx';
import Pagination from '../../components/common/Pagination.jsx';
import { EmptyState, ErrorState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';

export default function AdminCustomersPage() {
  const toast = useToast();
  const { formatMoney } = useSettings();
  const [customers, setCustomers] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 350);
  const [page, setPage] = useState(1);
  const [togglingId, setTogglingId] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null);

  const [inspectedCustomer, setInspectedCustomer] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [notesInput, setNotesInput] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminCustomers({
        search: debouncedSearch || undefined,
        page,
        limit: 12,
      });
      setCustomers(res.customers);
      setMeta(res.meta);
    } catch (err) {
      setError(extractApiError(err, 'Failed to fetch customer list.'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, page]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const handleToggleConfirm = async () => {
    if (!confirmTarget) return;
    const nextStatus = !confirmTarget.isActive;
    setTogglingId(confirmTarget.id);
    try {
      await updateAdminCustomerStatus(confirmTarget.id, nextStatus);
      toast.success(
        `Customer "${confirmTarget.fullName}" account ${nextStatus ? 'activated' : 'suspended'}.`
      );
      setCustomers((prev) =>
        prev.map((c) => (c.id === confirmTarget.id ? { ...c, isActive: nextStatus } : c))
      );
      setConfirmTarget(null);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update customer status.'));
    } finally {
      setTogglingId(null);
    }
  };

  const handleInspectCustomer = async (customer) => {
    setInspectedCustomer(customer);
    setNotesInput(customer.adminNotes || '');
    setLoadingDetail(true);
    try {
      const detail = await getAdminCustomerDetail(customer.id);
      setInspectedCustomer(detail);
      setNotesInput(detail.adminNotes || '');
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load full customer profile.'));
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSaveNotes = async (e) => {
    e.preventDefault();
    if (!inspectedCustomer) return;
    setSavingNotes(true);
    try {
      await updateAdminCustomerNotes(inspectedCustomer.id, notesInput);
      const nextNotes = notesInput.trim() || null;
      setInspectedCustomer((prev) => ({ ...prev, adminNotes: nextNotes }));
      setCustomers((prev) =>
        prev.map((c) => (c.id === inspectedCustomer.id ? { ...c, adminNotes: nextNotes } : c))
      );
      toast.success('Internal customer notes updated.');
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save customer notes.'));
    } finally {
      setSavingNotes(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Customer Directory
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Review registered customer accounts, lifetime order spend, and account access.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadCustomers} className="w-fit">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </Button>
      </div>

      {/* Search Input */}
      <Input
        type="search"
        value={searchTerm}
        onChange={(e) => {
          setSearchTerm(e.target.value);
          setPage(1);
        }}
        placeholder="Search customer by name, email, phone..."
        aria-label="Search customers"
        leftIcon={<Search className="h-4 w-4" />}
        className="w-full sm:w-80"
        inputClassName="h-9 text-xs shadow-xs"
      />

      {/* Customers Table */}
      {loading ? (
        <LoadingSpinner label="Loading customer accounts..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadCustomers} />
      ) : customers.length === 0 ? (
        <EmptyState
          title="No customer accounts found"
          description="Registered shoppers will appear here once they create accounts."
          action={
            searchTerm && (
              <Button size="sm" variant="outline" onClick={() => setSearchTerm('')}>
                Clear Search
              </Button>
            )
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-stone-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-3 py-3">Customer</th>
                  <th className="px-3 py-3">Contact</th>
                  <th className="px-3 py-3">Orders</th>
                  <th className="px-3 py-3">Spend</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Joined</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-slate-700">
                {customers.map((c) => (
                  <tr key={c.id} className="transition-colors hover:bg-stone-50/60">
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-700">
                          {c.fullName?.charAt(0) || 'U'}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-bold text-slate-900">{c.fullName}</p>
                          <span className="font-mono text-[11px] text-slate-400">ID #{c.id}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="flex max-w-44 items-center gap-1.5 truncate text-slate-700" title={c.email}>
                        <Mail className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                        <span className="truncate">{c.email}</span>
                      </p>
                      {c.phone && (
                        <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                          <Phone className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                          {c.phone}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums font-medium">{c.totalOrders}</td>
                    <td className="px-3 py-2.5 font-display font-bold tabular-nums text-slate-900">
                      {formatMoney(c.lifetimeSpend)}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-col items-start gap-1">
                        {c.isActive ? (
                          <Badge variant="success">Active</Badge>
                        ) : (
                          <Badge variant="danger">Suspended</Badge>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
                            c.emailVerified ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          {c.emailVerified ? 'Verified' : 'Unverified'}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-slate-500">
                      {formatDate(c.createdAt)}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleInspectCustomer(c)}
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          Inspect
                        </Button>
                        <Button
                          size="sm"
                          variant={c.isActive ? 'outline' : 'primary'}
                          loading={togglingId === c.id}
                          onClick={() => setConfirmTarget(c)}
                          className={
                            c.isActive ? 'text-red-600 hover:border-red-300 hover:bg-red-50' : ''
                          }
                        >
                          {c.isActive ? (
                            <>
                              <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                              Suspend
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              Reactivate
                            </>
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 pb-4">
            <Pagination
              page={meta.page}
              totalPages={meta.totalPages}
              total={meta.total}
              itemLabel="customers"
              onPageChange={setPage}
              className="mt-0"
            />
          </div>
        </div>
      )}

      {inspectedCustomer && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <p className="font-mono text-xs text-slate-400">Customer #{inspectedCustomer.id}</p>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {inspectedCustomer.fullName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectedCustomer(null)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {loadingDetail ? (
              <LoadingSpinner label="Loading customer dossier..." />
            ) : (
              <div className="mt-4 space-y-4 text-xs">
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-900">{inspectedCustomer.email}</p>
                    <p className="text-slate-600">{inspectedCustomer.phone || 'No phone on file'}</p>
                    <p className="text-slate-500">
                      Last Sign-In:{' '}
                      {inspectedCustomer.lastLoginAt
                        ? formatDateTime(inspectedCustomer.lastLoginAt)
                        : 'No recorded login'}
                    </p>
                  </div>
                  <div className="space-y-1 sm:text-right">
                    <p className="font-bold text-slate-900">
                      Lifetime Spend: {formatMoney(inspectedCustomer.lifetimeSpend)}
                    </p>
                    <p className="text-slate-600">{inspectedCustomer.totalOrders} total order(s)</p>
                    <Badge variant={inspectedCustomer.emailVerified ? 'success' : 'warning'}>
                      {inspectedCustomer.emailVerified ? 'Email Verified' : 'Unverified Email'}
                    </Badge>
                  </div>
                </div>

                {inspectedCustomer.recentOrders && inspectedCustomer.recentOrders.length > 0 && (
                  <div className="rounded-xl border border-stone-200 p-4">
                    <p className="font-bold text-slate-900">Recent Orders</p>
                    <div className="mt-2 divide-y divide-stone-100">
                      {inspectedCustomer.recentOrders.map((ord) => (
                        <div
                          key={ord.id}
                          className="flex items-center justify-between gap-2 py-2"
                        >
                          <div>
                            <span className="font-mono font-bold text-slate-900">
                              {ord.orderNumber}
                            </span>
                            <span className="ml-2 text-slate-400">
                              {formatDate(ord.createdAt)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant="brand" className="uppercase">
                              {ord.status}
                            </Badge>
                            <span className="font-display font-bold text-slate-900">
                              {formatMoney(ord.totalAmount)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <form onSubmit={handleSaveNotes} className="space-y-2.5">
                  <Textarea
                    id="customer-admin-notes"
                    label="Internal Staff Notes"
                    rows={3}
                    value={notesInput}
                    onChange={(e) => setNotesInput(e.target.value)}
                    placeholder="VIP status, delivery preferences, support escalation notes..."
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setInspectedCustomer(null)}
                    >
                      Close
                    </Button>
                    <Button type="submit" size="sm" loading={savingNotes}>
                      Save Notes
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={
          confirmTarget?.isActive
            ? `Suspend "${confirmTarget?.fullName}"?`
            : `Reactivate "${confirmTarget?.fullName}"?`
        }
        description={
          confirmTarget?.isActive
            ? 'Suspended accounts cannot sign in or use existing sessions until reactivated.'
            : 'Restores customer login and storefront checkout access immediately.'
        }
        confirmLabel={confirmTarget?.isActive ? 'Suspend Account' : 'Reactivate Account'}
        variant={confirmTarget?.isActive ? 'danger' : 'primary'}
        loading={togglingId === confirmTarget?.id}
        onConfirm={handleToggleConfirm}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
