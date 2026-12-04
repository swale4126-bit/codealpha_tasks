import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Banknote,
  Eye,
  MapPin,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import {
  collectAdminOrderPayment,
  createAdminOrderShipment,
  getAdminOrders,
  refundAdminOrderPayment,
  updateAdminOrderStatus,
  updateAdminShipment,
} from '../../services/adminService.js';
import { getInventoryLocations } from '../../services/inventoryService.js';
import { getOrderByIdRequest } from '../../services/orderService.js';
import useToast from '../../hooks/useToast.js';
import useDebounce from '../../hooks/useDebounce.js';
import useSettings from '../../hooks/useSettings.js';
import {
  extractApiError,
  formatDate,
  formatDateTime,
  getFulfillmentStatusMeta,
  getPaymentStatusMeta,
  getReturnStatusMeta,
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
  const [locations, setLocations] = useState([]);

  const [showShipmentForm, setShowShipmentForm] = useState(false);
  const [shipmentForm, setShipmentForm] = useState({
    carrier: '',
    trackingNumber: '',
    trackingUrl: '',
    locationId: '',
    status: 'shipped',
    notes: '',
  });
  const [shipmentQtys, setShipmentQtys] = useState({});
  const [savingShipment, setSavingShipment] = useState(false);

  const [showRefundForm, setShowRefundForm] = useState(false);
  const [refundAmountInput, setRefundAmountInput] = useState('');
  const [refundNotesInput, setRefundNotesInput] = useState('');
  const [processingPayment, setProcessingPayment] = useState(false);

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
      const updatedFulfillmentStatus =
        res.data?.fulfillmentStatus || order.fulfillmentStatus;
      toast.success(`Order ${order.orderNumber} updated to "${nextStatus}".`);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                status: nextStatus,
                paymentStatus: updatedPaymentStatus,
                fulfillmentStatus: updatedFulfillmentStatus,
              }
            : o
        )
      );
      if (selectedOrder?.id === order.id) {
        setSelectedOrder((prev) => ({
          ...prev,
          status: nextStatus,
          paymentStatus: updatedPaymentStatus,
          fulfillmentStatus: updatedFulfillmentStatus,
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

  const getRemainingUnshippedQty = (order, orderItemId) => {
    const item = order?.items?.find((i) => i.id === orderItemId);
    if (!item) return 0;
    const shipped = (order?.shipments || [])
      .filter((s) => s.status !== 'returned')
      .reduce(
        (sum, s) =>
          sum +
          (s.items || [])
            .filter((si) => si.orderItemId === orderItemId)
            .reduce((a, b) => a + Number(b.quantity || 0), 0),
        0
      );
    return Math.max(0, item.quantity - shipped);
  };

  const syncSelectedOrder = useCallback((prevOrd, fullOrder, locs = null) => {
    const merged = {
      ...prevOrd,
      items: fullOrder.items,
      payment: fullOrder.payment,
      paymentStatus: fullOrder.payment?.paymentStatus || prevOrd.paymentStatus,
      paymentMethod: fullOrder.payment?.paymentMethod || prevOrd.paymentMethod,
      refundedAmount: fullOrder.payment?.refundedAmount ?? prevOrd.refundedAmount ?? 0,
      status: fullOrder.status,
      fulfillmentStatus: fullOrder.fulfillmentStatus,
      returnStatus: fullOrder.returnStatus,
      couponCode: fullOrder.couponCode,
      discountAmount: fullOrder.discountAmount,
      paymentAttempts: fullOrder.paymentAttempts || [],
      shipments: fullOrder.shipments || [],
      returns: fullOrder.returns || [],
      shippingAddressSnapshot: fullOrder.shippingAddress,
    };

    const nextQtys = {};
    (fullOrder.items || []).forEach((it) => {
      nextQtys[it.id] = getRemainingUnshippedQty(fullOrder, it.id);
    });
    setShipmentQtys(nextQtys);

    const activeLocs = locs || locations;
    const defLoc = activeLocs.find((l) => l.isDefault)?.id || activeLocs[0]?.id || '';
    setShipmentForm((f) => ({ ...f, locationId: f.locationId || (defLoc ? String(defLoc) : '') }));

    setOrders((list) =>
      list.map((o) =>
        o.id === fullOrder.id
          ? {
              ...o,
              status: fullOrder.status,
              paymentStatus: fullOrder.payment?.paymentStatus || o.paymentStatus,
              fulfillmentStatus: fullOrder.fulfillmentStatus,
              returnStatus: fullOrder.returnStatus,
              refundedAmount: fullOrder.payment?.refundedAmount ?? o.refundedAmount ?? 0,
            }
          : o
      )
    );
    return merged;
  }, [locations]);

  const handleInspectOrder = async (ord) => {
    setSelectedOrder(ord);
    setShowShipmentForm(false);
    setShowRefundForm(false);
    setLoadingOrderDetail(true);
    try {
      const [fullOrder, locs] = await Promise.all([
        getOrderByIdRequest(ord.id),
        locations.length > 0 ? Promise.resolve(locations) : getInventoryLocations(),
      ]);
      if (locations.length === 0 && locs) setLocations(locs);
      setSelectedOrder((prev) =>
        prev && prev.id === ord.id ? syncSelectedOrder(prev, fullOrder, locs) : prev
      );
    } catch {
      // Fall back silently to summary fields already present on ord
    } finally {
      setLoadingOrderDetail(false);
    }
  };

  const refreshInspectedOrder = async (orderObj) => {
    const fullOrder = await getOrderByIdRequest(orderObj.id);
    setSelectedOrder((prev) =>
      prev && prev.id === orderObj.id ? syncSelectedOrder(prev, fullOrder) : prev
    );
  };

  const handleCollectCod = async () => {
    if (!selectedOrder) return;
    setProcessingPayment(true);
    try {
      await collectAdminOrderPayment(selectedOrder.id, {
        notes: 'Cash collected from courier/counter by admin',
      });
      await refreshInspectedOrder(selectedOrder);
      toast.success(`COD payment collected for ${selectedOrder.orderNumber}.`);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to record COD collection.'));
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleIssueRefund = async (e) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setProcessingPayment(true);
    try {
      const updatedPay = await refundAdminOrderPayment(selectedOrder.id, {
        amount: Number(refundAmountInput),
        notes: refundNotesInput.trim() || undefined,
      });
      await refreshInspectedOrder(selectedOrder);
      setShowRefundForm(false);
      setRefundAmountInput('');
      setRefundNotesInput('');
      toast.success(`Refund recorded (${updatedPay.paymentStatus}).`);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to process refund.'));
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleCreateShipment = async (e) => {
    e.preventDefault();
    if (!selectedOrder) return;
    const allocatedItems = Object.entries(shipmentQtys)
      .map(([orderItemId, quantity]) => ({
        orderItemId: Number(orderItemId),
        quantity: Number(quantity || 0),
      }))
      .filter((x) => x.quantity > 0);

    if (allocatedItems.length === 0) {
      toast.error('Select at least one remaining quantity to include in this shipment.');
      return;
    }

    setSavingShipment(true);
    try {
      const { shipmentResult, order: updatedFullOrder } = await createAdminOrderShipment(
        selectedOrder.id,
        {
          carrier: shipmentForm.carrier.trim() || undefined,
          trackingNumber: shipmentForm.trackingNumber.trim() || undefined,
          trackingUrl: shipmentForm.trackingUrl.trim() || undefined,
          locationId: shipmentForm.locationId ? Number(shipmentForm.locationId) : undefined,
          status: shipmentForm.status,
          items: allocatedItems,
          notes: shipmentForm.notes.trim() || undefined,
        }
      );
      setSelectedOrder((prev) =>
        prev && prev.id === selectedOrder.id ? syncSelectedOrder(prev, updatedFullOrder) : prev
      );
      setShowShipmentForm(false);
      setShipmentForm((f) => ({
        ...f,
        carrier: '',
        trackingNumber: '',
        trackingUrl: '',
        notes: '',
      }));
      toast.success(
        `Shipment ${shipmentResult.shipmentNumber} created (${shipmentResult.fulfillmentStatus}).`
      );
    } catch (err) {
      toast.error(extractApiError(err, 'Could not create shipment.'));
    } finally {
      setSavingShipment(false);
    }
  };

  const handleUpdateShipmentStatus = async (shipmentId, nextShipmentStatus) => {
    if (!selectedOrder) return;
    try {
      await updateAdminShipment(shipmentId, { status: nextShipmentStatus });
      await refreshInspectedOrder(selectedOrder);
      toast.success(`Shipment updated to "${nextShipmentStatus}".`);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update shipment status.'));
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
                  const fulfillmentMeta = getFulfillmentStatusMeta(ord.fulfillmentStatus);
                  const returnMeta =
                    ord.returnStatus && ord.returnStatus !== 'none'
                      ? getReturnStatusMeta(ord.returnStatus)
                      : null;
                  return (
                    <tr key={ord.id} className="transition-colors hover:bg-stone-50/60">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">
                        {ord.orderNumber}
                        {ord.couponCode && (
                          <span className="mt-0.5 block font-sans text-[10px] font-semibold text-emerald-700">
                            Promo: {ord.couponCode}
                          </span>
                        )}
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
                        <div className="flex flex-col items-start gap-1">
                          <Badge variant={paymentMeta.variant}>{paymentMeta.label}</Badge>
                          {ord.status !== 'cancelled' &&
                            ord.fulfillmentStatus &&
                            ord.fulfillmentStatus !== 'unfulfilled' && (
                              <Badge variant={fulfillmentMeta.variant}>
                                {fulfillmentMeta.label}
                              </Badge>
                            )}
                          {returnMeta && (
                            <Badge variant={returnMeta.variant}>{returnMeta.label}</Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Select
                          value={ord.status}
                          aria-label={`Update status for ${ord.orderNumber}`}
                          disabled={updatingId === ord.id || ord.status === 'cancelled'}
                          onChange={(e) => handleStatusDropdownChange(ord, e.target.value)}
                          selectClassName={`h-8 min-w-28 text-xs font-semibold ${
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
          <div className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-xl sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-slate-400">
                    Order Inspection
                  </span>
                  {selectedOrder.fulfillmentStatus && (
                    <Badge
                      variant={getFulfillmentStatusMeta(selectedOrder.fulfillmentStatus).variant}
                    >
                      {getFulfillmentStatusMeta(selectedOrder.fulfillmentStatus).label}
                    </Badge>
                  )}
                  {selectedOrder.returnStatus && selectedOrder.returnStatus !== 'none' && (
                    <Badge variant={getReturnStatusMeta(selectedOrder.returnStatus).variant}>
                      {getReturnStatusMeta(selectedOrder.returnStatus).label}
                    </Badge>
                  )}
                </div>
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
                    Payment &amp; Operations
                  </div>
                  <p>
                    <span className="text-slate-500">Customer:</span>{' '}
                    <strong>{selectedOrder.customer.fullName}</strong> ({selectedOrder.customer.email})
                  </p>
                  <p>
                    <span className="text-slate-500">Method:</span>{' '}
                    <strong className="uppercase">{selectedOrder.paymentMethod}</strong>
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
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
                  {Number(selectedOrder.refundedAmount || selectedOrder.payment?.refundedAmount || 0) > 0 && (
                    <p className="font-semibold text-amber-700">
                      Refunded:{' '}
                      {formatMoney(
                        selectedOrder.refundedAmount ?? selectedOrder.payment?.refundedAmount ?? 0
                      )}
                    </p>
                  )}

                  {/* COD Cash Collection & Refund Action Buttons */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {selectedOrder.paymentMethod === 'cash_on_delivery' &&
                      selectedOrder.paymentStatus === 'pending' &&
                      selectedOrder.status !== 'cancelled' && (
                        <Button
                          size="sm"
                          loading={processingPayment}
                          onClick={handleCollectCod}
                        >
                          <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                          Record Cash Collected
                        </Button>
                      )}
                    {['simulated_paid', 'paid', 'collected', 'partially_refunded'].includes(
                      selectedOrder.paymentStatus
                    ) &&
                      Number(selectedOrder.totalAmount) -
                        Number(
                          selectedOrder.refundedAmount ??
                            selectedOrder.payment?.refundedAmount ??
                            0
                        ) >
                        0 && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const maxRef = Math.max(
                              0,
                              Number(selectedOrder.totalAmount) -
                                Number(
                                  selectedOrder.refundedAmount ??
                                    selectedOrder.payment?.refundedAmount ??
                                    0
                                )
                            ).toFixed(2);
                            setRefundAmountInput(maxRef);
                            setShowRefundForm((v) => !v);
                          }}
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Issue Refund
                        </Button>
                      )}
                  </div>

                  {showRefundForm && (
                    <form
                      onSubmit={handleIssueRefund}
                      className="mt-2 space-y-2 rounded-lg border border-stone-200 bg-white p-3"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <Input
                          type="number"
                          step="0.01"
                          min="0.01"
                          required
                          label="Amount"
                          value={refundAmountInput}
                          onChange={(e) => setRefundAmountInput(e.target.value)}
                          inputClassName="h-8 text-xs"
                        />
                        <Input
                          label="Notes (optional)"
                          value={refundNotesInput}
                          onChange={(e) => setRefundNotesInput(e.target.value)}
                          placeholder="Reason for refund"
                          inputClassName="h-8 text-xs"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setShowRefundForm(false)}
                        >
                          Cancel
                        </Button>
                        <Button type="submit" size="sm" loading={processingPayment}>
                          Confirm Refund
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              </div>

              {/* Shipments & Split Dispatch Section */}
              <div className="rounded-xl border border-stone-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <Truck className="h-4 w-4 text-brand-600" aria-hidden="true" />
                    Shipments &amp; Tracking
                  </div>
                  {selectedOrder.status !== 'cancelled' &&
                    selectedOrder.items?.some(
                      (it) => getRemainingUnshippedQty(selectedOrder, it.id) > 0
                    ) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setShowShipmentForm((v) => !v)}
                      >
                        <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        {showShipmentForm ? 'Hide Dispatch Form' : 'Dispatch Shipment'}
                      </Button>
                    )}
                </div>

                {showShipmentForm && selectedOrder.items?.length > 0 && (
                  <form
                    onSubmit={handleCreateShipment}
                    className="mt-3 space-y-3 rounded-xl border border-brand-200 bg-brand-50/40 p-3.5"
                  >
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <Input
                        label="Carrier"
                        value={shipmentForm.carrier}
                        onChange={(e) =>
                          setShipmentForm((p) => ({ ...p, carrier: e.target.value }))
                        }
                        placeholder="UPS / FedEx / DHL"
                        inputClassName="h-8 text-xs"
                      />
                      <Input
                        label="Tracking Number"
                        value={shipmentForm.trackingNumber}
                        onChange={(e) =>
                          setShipmentForm((p) => ({ ...p, trackingNumber: e.target.value }))
                        }
                        placeholder="1Z999AA101..."
                        inputClassName="h-8 font-mono text-xs"
                      />
                      <div>
                        <label className="mb-1 block font-semibold text-slate-700">
                          Warehouse Origin
                        </label>
                        <Select
                          value={shipmentForm.locationId}
                          onChange={(e) =>
                            setShipmentForm((p) => ({ ...p, locationId: e.target.value }))
                          }
                          selectClassName="h-8 text-xs"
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
                          Initial Status
                        </label>
                        <Select
                          value={shipmentForm.status}
                          onChange={(e) =>
                            setShipmentForm((p) => ({ ...p, status: e.target.value }))
                          }
                          selectClassName="h-8 text-xs"
                        >
                          <option value="preparing">Preparing</option>
                          <option value="packed">Packed</option>
                          <option value="shipped">Shipped</option>
                          <option value="delivered">Delivered</option>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Allocate Quantities for This Shipment
                      </p>
                      {selectedOrder.items.map((item) => {
                        const rem = getRemainingUnshippedQty(selectedOrder, item.id);
                        if (rem <= 0) return null;
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5"
                          >
                            <span className="truncate font-medium text-slate-800">
                              {item.productName}
                              {item.variantTitle ? ` (${item.variantTitle})` : ''} &middot; Remaining:{' '}
                              {rem}
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={rem}
                              value={shipmentQtys[item.id] ?? rem}
                              onChange={(e) =>
                                setShipmentQtys((prev) => ({
                                  ...prev,
                                  [item.id]: Math.min(rem, Math.max(0, Number(e.target.value) || 0)),
                                }))
                              }
                              className="h-7 w-16 rounded-lg border border-stone-200 px-2 text-center font-mono text-xs font-bold"
                            />
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setShowShipmentForm(false)}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" size="sm" loading={savingShipment}>
                        Confirm Dispatch
                      </Button>
                    </div>
                  </form>
                )}

                {selectedOrder.shipments && selectedOrder.shipments.length > 0 ? (
                  <div className="mt-3 space-y-2">
                    {selectedOrder.shipments.map((shp) => (
                      <div
                        key={shp.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 bg-stone-50/70 p-3"
                      >
                        <div>
                          <p className="font-mono font-bold text-slate-900">
                            {shp.shipmentNumber}
                            {shp.carrier ? ` • ${shp.carrier}` : ''}
                            {shp.trackingNumber ? ` (${shp.trackingNumber})` : ''}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {(shp.items || [])
                              .map((si) => `${si.quantity}× ${si.productName}`)
                              .join(', ')}
                          </p>
                        </div>
                        <Select
                          value={shp.status}
                          onChange={(e) => handleUpdateShipmentStatus(shp.id, e.target.value)}
                          selectClassName="h-8 text-xs font-semibold"
                        >
                          <option value="preparing">Preparing</option>
                          <option value="packed">Packed</option>
                          <option value="shipped">Shipped</option>
                          <option value="in_transit">In Transit</option>
                          <option value="delivered">Delivered</option>
                          <option value="returned">Returned</option>
                        </Select>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-[11px] text-slate-400">
                    No parcel shipments recorded yet.
                  </p>
                )}
              </div>

              {/* Payment Attempts Log */}
              {selectedOrder.paymentAttempts && selectedOrder.paymentAttempts.length > 0 && (
                <div className="rounded-xl border border-stone-200 p-4">
                  <p className="font-bold text-slate-900">Payment Ledger &amp; Attempts</p>
                  <div className="mt-2 divide-y divide-stone-100">
                    {selectedOrder.paymentAttempts.map((att) => (
                      <div
                        key={att.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-[11px]"
                      >
                        <div>
                          <span className="font-semibold capitalize text-slate-900">
                            Attempt #{att.attemptNumber} &bull; {att.status}
                          </span>{' '}
                          <span className="text-slate-500">
                            ({att.paymentMethod}) &bull; {formatDateTime(att.createdAt)}
                          </span>
                          {att.notes && <p className="text-slate-500">{att.notes}</p>}
                        </div>
                        <span className="font-mono font-bold text-slate-800">
                          {formatMoney(att.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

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
                {Number(selectedOrder.discountAmount || 0) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Promo ({selectedOrder.couponCode || 'DISCOUNT'})</span>
                    <span className="tabular-nums">
                      -{formatMoney(selectedOrder.discountAmount)}
                    </span>
                  </div>
                )}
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
