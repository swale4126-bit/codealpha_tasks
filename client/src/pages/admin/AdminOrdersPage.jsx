import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, MapPin, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import { getAdminOrders, updateAdminOrderStatus } from '../../services/adminService.js';
import { getOrderByIdRequest } from '../../services/orderService.js';
import useToast from '../../hooks/useToast.js';
import useDebounce from '../../hooks/useDebounce.js';
import useSettings from '../../hooks/useSettings.js';
import {
  extractApiError,
  formatDate,
  getPaymentStatusMeta,
} from '../../utils/formatters.js';
import Badge from '../../components/common/Badge.jsx';
import Button from '../../components/common/Button.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { Input, Select } from '../../components/common/FormField.jsx';
import Pagination from '../../components/common/Pagination.jsx';
import SafeImage from '../../components/common/SafeImage.jsx';
import { EmptyState, ErrorState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';

const STATUS_OPTIONS = [
  'all',
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
];

export default function AdminOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const { formatMoney } = useSettings();

  const currentStatus = searchParams.get('status') || 'all';
  const currentPage = Math.max(parseInt(searchParams.get('page') || '1', 10) || 1, 1);

  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
  const debouncedSearch = useDebounce(searchInput, 350);

  const [orders, setOrders] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loadingOrderDetail, setLoadingOrderDetail] = useState(false);

  const [pendingCancelOrder, setPendingCancelOrder] = useState(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminOrders({
        status: currentStatus !== 'all' ? currentStatus : undefined,
        search: debouncedSearch || undefined,
        page: currentPage,
        limit: 12,
      });
      setOrders(res.orders);
      setMeta(res.meta);
    } catch (err) {
      setError(extractApiError(err, 'Failed to fetch customer orders.'));
    } finally {
      setLoading(false);
    }
  }, [currentStatus, debouncedSearch, currentPage]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleStatusTab = (status) => {
    const next = new URLSearchParams(searchParams);
    if (status === 'all') {
      next.delete('status');
    } else {
      next.set('status', status);
    }
    next.delete('page');
    setSearchParams(next);
  };

  const handlePageChange = (newPage) => {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(newPage));
    setSearchParams(next);
  };

  const executeStatusChange = async (order, nextStatus) => {
    setUpdatingId(order.id);
    try {
      const res = await updateAdminOrderStatus(order.id, nextStatus);
      const updatedPaymentStatus = res.data?.paymentStatus || order.paymentStatus;
      toast.success(`Order ${order.orderNumber} updated to "${nextStatus}".`);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? { ...o, status: nextStatus, paymentStatus: updatedPaymentStatus }
            : o
        )
      );
      if (selectedOrder?.id === order.id) {
        setSelectedOrder((prev) => ({
          ...prev,
          status: nextStatus,
          paymentStatus: updatedPaymentStatus,
        }));
      }
      setPendingCancelOrder(null);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to change order status.'));
    } finally {
      setUpdatingId(null);
    }
  };

  const handleStatusDropdownChange = (order, nextStatus) => {
    if (nextStatus === 'cancelled') {
      setPendingCancelOrder(order);
      return;
    }
    executeStatusChange(order, nextStatus);
  };

  const handleInspectOrder = async (ord) => {
    setSelectedOrder(ord);
    setLoadingOrderDetail(true);
    try {
      const fullOrder = await getOrderByIdRequest(ord.id);
      setSelectedOrder((prev) =>
        prev && prev.id === ord.id
          ? {
              ...prev,
              items: fullOrder.items,
              payment: fullOrder.payment,
              shippingAddressSnapshot: fullOrder.shippingAddress,
            }
          : prev
      );
    } catch {
      // Fall back silently to summary fields already present on ord
    } finally {
      setLoadingOrderDetail(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Title & Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Order Fulfillment
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Filter orders, inspect purchased items, and advance delivery statuses.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadOrders} className="w-fit">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </Button>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1 rounded-xl border border-stone-200 bg-white p-1 shadow-xs">
          {STATUS_OPTIONS.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => handleStatusTab(status)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                currentStatus === status
                  ? 'bg-brand-500 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-stone-100 hover:text-slate-900'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <Input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search order #, customer, email..."
          aria-label="Search orders"
          leftIcon={<Search className="h-4 w-4" />}
          className="w-full lg:w-72"
          inputClassName="h-9 text-xs shadow-xs"
        />
      </div>

      {/* Orders Table */}
      {loading ? (
        <LoadingSpinner label="Loading customer orders..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadOrders} />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No orders found"
          description={
            searchInput || currentStatus !== 'all'
              ? 'Try resetting your search query or picking a different status filter.'
              : 'Orders placed by customers will appear here.'
          }
          action={
            (searchInput || currentStatus !== 'all') && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchInput('');
                  handleStatusTab('all');
                }}
              >
                Reset Filters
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
                  <th className="px-4 py-3">Order Number</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-slate-700">
                {orders.map((ord) => {
                  const paymentMeta = getPaymentStatusMeta({
                    paymentStatus: ord.paymentStatus,
                    paymentMethod: ord.paymentMethod,
                  });
                  return (
                    <tr key={ord.id} className="transition-colors hover:bg-stone-50/60">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">
                        {ord.orderNumber}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{ord.customer.fullName}</p>
                        <p className="text-[11px] text-slate-400">{ord.customer.email}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                        {formatDate(ord.createdAt)}
                      </td>
                      <td className="px-4 py-3 tabular-nums font-medium">
                        {ord.itemCount} item(s)
                      </td>
                      <td className="px-4 py-3 font-display font-bold tabular-nums text-slate-900">
                        {formatMoney(ord.totalAmount)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={paymentMeta.variant}>{paymentMeta.label}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Select
                          value={ord.status}
                          aria-label={`Update status for ${ord.orderNumber}`}
                          disabled={updatingId === ord.id || ord.status === 'cancelled'}
                          onChange={(e) => handleStatusDropdownChange(ord, e.target.value)}
                          selectClassName={`h-8 text-xs font-semibold ${
                            ord.status === 'delivered'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : ord.status === 'cancelled'
                                ? 'cursor-not-allowed border-red-200 bg-red-50 text-red-800 opacity-75'
                                : 'border-stone-200 bg-white text-slate-800'
                          }`}
                        >
                          <option value="pending">Pending</option>
                          <option value="confirmed">Confirmed</option>
                          <option value="processing">Processing</option>
                          <option value="shipped">Shipped</option>
                          <option value="delivered">Delivered</option>
                          <option value="cancelled">Cancelled</option>
                        </Select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleInspectOrder(ord)}
                          className="text-slate-600 hover:text-brand-600"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          Details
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
              itemLabel="orders"
              onPageChange={handlePageChange}
              className="mt-0"
            />
          </div>
        </div>
      )}

      {/* Inspect Order Modal */}
      {selectedOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Order ${selectedOrder.orderNumber} details`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-4">
              <div>
                <span className="font-mono text-xs font-bold text-slate-400">Order Inspection</span>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {selectedOrder.orderNumber}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close order inspection modal"
                onClick={() => setSelectedOrder(null)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-stone-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs text-slate-700">
              {/* Customer, Shipping & Payment */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5 rounded-xl border border-stone-200 bg-stone-50 p-4">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <MapPin className="h-4 w-4 text-brand-600" aria-hidden="true" />
                    Shipping Destination
                  </div>
                  <p className="font-semibold text-slate-900">
                    {selectedOrder.shippingAddressSnapshot?.recipientName ||
                      selectedOrder.shippingAddressSnapshot?.fullName ||
                      selectedOrder.customer.fullName}
                  </p>
                  <p className="text-slate-600">
                    {selectedOrder.shippingAddressSnapshot?.streetLine1 ||
                      selectedOrder.shippingAddressSnapshot?.addressLine1}
                    {(selectedOrder.shippingAddressSnapshot?.streetLine2 ||
                      selectedOrder.shippingAddressSnapshot?.addressLine2) &&
                      `, ${
                        selectedOrder.shippingAddressSnapshot?.streetLine2 ||
                        selectedOrder.shippingAddressSnapshot?.addressLine2
                      }`}
                  </p>
                  <p className="text-slate-600">
                    {selectedOrder.shippingAddressSnapshot?.city},{' '}
                    {selectedOrder.shippingAddressSnapshot?.state}{' '}
                    {selectedOrder.shippingAddressSnapshot?.postalCode}
                  </p>
                  <p className="text-slate-500">{selectedOrder.shippingAddressSnapshot?.country}</p>
                  <p className="font-mono text-slate-500">
                    Phone:{' '}
                    {selectedOrder.shippingAddressSnapshot?.phone ||
                      selectedOrder.customer.phone ||
                      'N/A'}
                  </p>
                </div>

                <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-4">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <ShieldCheck className="h-4 w-4 text-brand-600" aria-hidden="true" />
                    Payment &amp; Customer
                  </div>
                  <p>
                    <span className="text-slate-500">Customer:</span>{' '}
                    <strong>{selectedOrder.customer.fullName}</strong> ({selectedOrder.customer.email})
                  </p>
                  <p>
                    <span className="text-slate-500">Method:</span>{' '}
                    <strong className="uppercase">{selectedOrder.paymentMethod}</strong>
                  </p>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500">Payment:</span>
                    <Badge
                      variant={
                        getPaymentStatusMeta({
                          paymentStatus: selectedOrder.paymentStatus,
                          paymentMethod: selectedOrder.paymentMethod,
                        }).variant
                      }
                    >
                      {
                        getPaymentStatusMeta({
                          paymentStatus: selectedOrder.paymentStatus,
                          paymentMethod: selectedOrder.paymentMethod,
                        }).label
                      }
                    </Badge>
                  </div>
                  {selectedOrder.payment?.transactionRef && (
                    <p className="font-mono text-[11px] text-slate-500">
                      Ref: {selectedOrder.payment.transactionRef}
                    </p>
                  )}
                </div>
              </div>

              {/* Line Items */}
              <div className="rounded-xl border border-stone-200 p-4">
                <p className="font-bold text-slate-900">Order Items</p>
                {loadingOrderDetail ? (
                  <p className="py-3 text-slate-400">Loading purchased line items...</p>
                ) : selectedOrder.items?.length > 0 ? (
                  <div className="mt-2.5 divide-y divide-stone-100">
                    {selectedOrder.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-3 py-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
                            <SafeImage
                              src={item.primaryImage}
                              alt={item.productName}
                              iconSizeClass="h-4 w-4"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">
                              {item.productName}
                            </p>
                            {item.variantTitle && (
                              <p className="text-[11px] font-medium text-brand-700">
                                {item.variantTitle}
                              </p>
                            )}
                            <p className="font-mono text-[11px] text-slate-400">
                              SKU: {item.sku} &middot; {item.quantity} &times;{' '}
                              {formatMoney(item.unitPrice)}
                            </p>
                          </div>
                        </div>
                        <span className="font-display font-bold tabular-nums text-slate-900">
                          {formatMoney(item.lineTotal)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-2 text-slate-400">{selectedOrder.itemCount} item(s)</p>
                )}
              </div>

              {/* Financial Breakdown */}
              <div className="space-y-1.5 border-t border-stone-200 pt-3">
                <div className="flex justify-between text-slate-500">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatMoney(selectedOrder.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Shipping Fee</span>
                  <span className="tabular-nums">
                    {selectedOrder.shippingFee === 0
                      ? 'FREE'
                      : formatMoney(selectedOrder.shippingFee)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Tax</span>
                  <span className="tabular-nums">{formatMoney(selectedOrder.taxAmount)}</span>
                </div>
                <div className="flex justify-between border-t border-stone-200 pt-2 font-display text-sm font-bold text-slate-900">
                  <span>Total Amount</span>
                  <span className="tabular-nums">{formatMoney(selectedOrder.totalAmount)}</span>
                </div>
              </div>

              {selectedOrder.notes && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                  <span className="font-semibold text-amber-900">Customer Notes:</span>
                  <p className="mt-1 text-slate-700">{selectedOrder.notes}</p>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <Button variant="outline" size="sm" onClick={() => setSelectedOrder(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingCancelOrder)}
        title={`Cancel order ${pendingCancelOrder?.orderNumber}?`}
        description="Cancelling this order will immediately restore reserved stock quantities back to inventory and mark simulated payments refunded. Cancelled orders cannot be re-opened."
        confirmLabel="Cancel Order"
        loading={updatingId === pendingCancelOrder?.id}
        onConfirm={() => executeStatusChange(pendingCancelOrder, 'cancelled')}
        onCancel={() => setPendingCancelOrder(null)}
      />
    </div>
  );
}
