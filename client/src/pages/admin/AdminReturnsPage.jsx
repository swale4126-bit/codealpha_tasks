import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, RotateCcw, X } from 'lucide-react';
import { getAdminReturns, processAdminReturn } from '../../services/adminService.js';
import { getInventoryLocations } from '../../services/inventoryService.js';
import useSettings from '../../hooks/useSettings.js';
import useToast from '../../hooks/useToast.js';
import {
  extractApiError,
  formatDateTime,
  getReturnStatusMeta,
} from '../../utils/formatters.js';
import Badge from '../../components/common/Badge.jsx';
import Button from '../../components/common/Button.jsx';
import { Input, Select, Textarea } from '../../components/common/FormField.jsx';
import Pagination from '../../components/common/Pagination.jsx';
import { EmptyState, ErrorState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';

const RETURN_TABS = ['all', 'requested', 'approved', 'received', 'refunded', 'rejected'];

export default function AdminReturnsPage() {
  const { formatMoney } = useSettings();
  const toast = useToast();

  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [returnsList, setReturnsList] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [selectedRma, setSelectedRma] = useState(null);
  const [nextStatus, setNextStatus] = useState('approved');
  const [refundAmount, setRefundAmount] = useState('');
  const [restockLocationId, setRestockLocationId] = useState('');
  const [restockCondition, setRestockCondition] = useState('sellable');
  const [adminNotes, setAdminNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [retData, locsData] = await Promise.all([
        getAdminReturns({
          status: statusFilter !== 'all' ? statusFilter : undefined,
          page,
          limit: 12,
        }),
        getInventoryLocations(),
      ]);
      setReturnsList(retData.returns);
      setMeta(retData.meta);
      setLocations(locsData || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load return requests.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openProcessModal = (rma) => {
    setSelectedRma(rma);
    const defaultNext =
      rma.status === 'requested'
        ? 'approved'
        : rma.status === 'approved'
          ? 'received'
          : rma.status === 'received'
            ? 'refunded'
            : rma.status;
    setNextStatus(defaultNext);
    setRefundAmount(String(rma.refundAmount ?? 0));
    const defaultLoc =
      rma.restockLocationId ||
      locations.find((l) => l.isDefault)?.id ||
      locations[0]?.id ||
      '';
    setRestockLocationId(defaultLoc ? String(defaultLoc) : '');
    setRestockCondition(rma.restockCondition || 'sellable');
    setAdminNotes(rma.adminNotes || '');
  };

  const handleProcessSubmit = async (e) => {
    e.preventDefault();
    if (!selectedRma) return;
    setSaving(true);
    try {
      const updated = await processAdminReturn(selectedRma.id, {
        status: nextStatus,
        refundAmount: refundAmount !== '' ? Number(refundAmount) : undefined,
        restockLocationId: restockLocationId ? Number(restockLocationId) : undefined,
        restockCondition,
        adminNotes: adminNotes.trim() || undefined,
      });
      toast.success(`RMA ${updated.rmaNumber} updated to "${updated.status}".`);
      setSelectedRma(null);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to process return request.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Returns &amp; RMAs
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Review customer return requests, receive items into warehouse stock, and record refunds.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadData} className="w-fit">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </Button>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-stone-200 bg-white p-1 shadow-xs w-fit">
        {RETURN_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => {
              setStatusFilter(tab);
              setPage(1);
            }}
            className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
              statusFilter === tab
                ? 'bg-brand-500 text-white shadow-xs'
                : 'text-slate-600 hover:bg-stone-100 hover:text-slate-900'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingSpinner label="Loading return authorizations..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : returnsList.length === 0 ? (
        <EmptyState
          icon={RotateCcw}
          title="No return requests found"
          description={
            statusFilter !== 'all'
              ? `There are no return requests in "${statusFilter}" status.`
              : 'Customer return requests (RMAs) submitted from delivered orders will appear here.'
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-stone-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">RMA #</th>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Reason &amp; Items</th>
                  <th className="px-4 py-3">Refund Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-slate-700">
                {returnsList.map((rma) => {
                  const rMeta = getReturnStatusMeta(rma.status);
                  const finalized = rma.status === 'refunded' || rma.status === 'rejected';
                  return (
                    <tr key={rma.id} className="hover:bg-stone-50/60">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">
                        {rma.rmaNumber}
                        <p className="mt-0.5 font-sans text-[11px] font-normal text-slate-400">
                          {formatDateTime(rma.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-brand-700">
                        {rma.orderNumber}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{rma.customerName}</p>
                        <p className="text-[11px] text-slate-400">{rma.customerEmail}</p>
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <p className="font-semibold text-slate-900">{rma.reason}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {(rma.items || [])
                            .map((i) => `${i.quantity}× ${i.productName}`)
                            .join(', ')}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-display font-bold tabular-nums text-slate-900">
                        {formatMoney(rma.refundAmount)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={rMeta.variant}>{rMeta.label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant={finalized ? 'ghost' : 'outline'}
                          disabled={finalized}
                          onClick={() => openProcessModal(rma)}
                        >
                          {finalized ? 'Closed' : 'Process RMA'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 pb-4">
            <Pagination
              page={meta.page}
              totalPages={meta.totalPages}
              total={meta.total}
              itemLabel="returns"
              onPageChange={setPage}
              className="mt-0"
            />
          </div>
        </div>
      )}

      {selectedRma && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleProcessSubmit}
            className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <p className="font-mono text-xs font-bold text-slate-400">
                  {selectedRma.rmaNumber} &bull; {selectedRma.orderNumber}
                </p>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Process Return Authorization
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRma(null)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="rounded-xl bg-stone-50 p-3">
                <p className="font-bold text-slate-800">{selectedRma.reason}</p>
                {selectedRma.customerNotes && (
                  <p className="mt-1 text-slate-600">&ldquo;{selectedRma.customerNotes}&rdquo;</p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Next Status</label>
                  <Select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value)}
                    selectClassName="h-9 text-xs"
                  >
                    <option value="approved">Approved</option>
                    <option value="received">Received &amp; Restocked</option>
                    <option value="refunded">Refunded (Restock + Refund)</option>
                    <option value="rejected">Rejected</option>
                  </Select>
                </div>

                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  label="Refund Amount"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  inputClassName="h-9 text-xs"
                />
              </div>

              {(nextStatus === 'received' || nextStatus === 'refunded') && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Restock Location
                    </label>
                    <Select
                      value={restockLocationId}
                      onChange={(e) => setRestockLocationId(e.target.value)}
                      selectClassName="h-9 text-xs"
                    >
                      {locations.map((loc) => (
                        <option key={loc.id} value={String(loc.id)}>
                          {loc.name} ({loc.code})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Item Condition
                    </label>
                    <Select
                      value={restockCondition}
                      onChange={(e) => setRestockCondition(e.target.value)}
                      selectClassName="h-9 text-xs"
                    >
                      <option value="sellable">Sellable (Return to Available)</option>
                      <option value="damaged">Damaged (Unavailable Quarantine)</option>
                    </Select>
                  </div>
                </div>
              )}

              <Textarea
                id="rma-admin-notes"
                label="Resolution Notes"
                rows={2}
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="Inspection outcome, refund method, or rejection reason..."
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => setSelectedRma(null)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={saving}>
                Save Resolution
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
