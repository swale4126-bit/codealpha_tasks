import { useCallback, useEffect, useState } from 'react';
import { Mail, Phone, RefreshCw, Search, UserCheck, UserX } from 'lucide-react';
import { getAdminCustomers, updateAdminCustomerStatus } from '../../services/adminService.js';
import useToast from '../../hooks/useToast.js';
import useDebounce from '../../hooks/useDebounce.js';
import useSettings from '../../hooks/useSettings.js';
import { extractApiError, formatDate } from '../../utils/formatters.js';
import Badge from '../../components/common/Badge.jsx';
import Button from '../../components/common/Button.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { Input } from '../../components/common/FormField.jsx';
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
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Orders</th>
                  <th className="px-4 py-3">Lifetime Spend</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-slate-700">
                {customers.map((c) => (
                  <tr key={c.id} className="transition-colors hover:bg-stone-50/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-700">
                          {c.fullName?.charAt(0) || 'U'}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-bold text-slate-900">{c.fullName}</p>
                          <span className="font-mono text-[11px] text-slate-400">ID #{c.id}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="flex items-center gap-1.5 text-slate-700">
                        <Mail className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                        {c.email}
                      </p>
                      {c.phone && (
                        <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                          <Phone className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                          {c.phone}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 tabular-nums font-medium">{c.totalOrders} order(s)</td>
                    <td className="px-4 py-3 font-display font-bold tabular-nums text-slate-900">
                      {formatMoney(c.lifetimeSpend)}
                    </td>
                    <td className="px-4 py-3">
                      {c.isActive ? (
                        <Badge variant="success">Active</Badge>
                      ) : (
                        <Badge variant="danger">Suspended</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                      {formatDate(c.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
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
