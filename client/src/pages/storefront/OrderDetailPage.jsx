import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Package,
  RotateCcw,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import {
  cancelOrderRequest,
  createReturnRequest,
  getOrderByIdRequest,
} from '../../services/orderService.js';
import useSettings from '../../hooks/useSettings.js';
import useToast from '../../hooks/useToast.js';
import {
  extractApiError,
  formatDate,
  formatDateTime,
  getFulfillmentStatusMeta,
  getPaymentStatusMeta,
  getReturnStatusMeta,
} from '../../utils/formatters.js';
import AccountNav from '../../components/common/AccountNav.jsx';
import Badge from '../../components/common/Badge.jsx';
import Breadcrumbs from '../../components/common/Breadcrumbs.jsx';
import Button from '../../components/common/Button.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { Select, Textarea } from '../../components/common/FormField.jsx';
import SafeImage from '../../components/common/SafeImage.jsx';
import { ErrorState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';

const TIMELINE_STEPS = [
  { key: 'pending', label: 'Order Placed', icon: Clock },
  { key: 'confirmed', label: 'Confirmed', icon: CheckCircle2 },
  { key: 'processing', label: 'Processing', icon: Package },
  { key: 'shipped', label: 'Shipped', icon: Truck },
  { key: 'delivered', label: 'Delivered', icon: Check },
];

const SHIPMENT_VARIANTS = {
  preparing: 'warning',
  packed: 'brand',
  shipped: 'brand',
  in_transit: 'brand',
  delivered: 'success',
  returned: 'neutral',
};

const RETURN_REASONS = [
  'Defective or damaged item',
  'Wrong item delivered',
  'Size or variant does not fit',
  'Item not as described',
  'No longer needed',
];

export default function OrderDetailPage() {
  const { id } = useParams();
  const { formatMoney } = useSettings();
  const toast = useToast();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnReason, setReturnReason] = useState(RETURN_REASONS[0]);
  const [returnNotes, setReturnNotes] = useState('');
  const [returnQtys, setReturnQtys] = useState({});
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const fetchOrder = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getOrderByIdRequest(id);
      setOrder(data);
    } catch (err) {
      setError(extractApiError(err, 'Order details not found.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  const handleCancelOrder = async () => {
    setCancelling(true);
    try {
      const updated = await cancelOrderRequest(id);
      setOrder(updated);
      setShowCancelConfirm(false);
      toast.success('Your order has been cancelled and inventory was restored.');
    } catch (err) {
      toast.error(extractApiError(err, 'Could not cancel order.'));
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <LoadingSpinner label="Loading order details..." />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <ErrorState title="Order not found" message={error} onRetry={fetchOrder} />
      </div>
    );
  }

  const isCancelled = order.status === 'cancelled';
  const currentStepIdx = TIMELINE_STEPS.findIndex((s) => s.key === order.status);
  const canCancel = order.status === 'pending' || order.status === 'confirmed';
  const paymentMeta = getPaymentStatusMeta(order.payment);
  const fulfillmentMeta = getFulfillmentStatusMeta(order.fulfillmentStatus);
  const returnMeta =
    order.returnStatus && order.returnStatus !== 'none'
      ? getReturnStatusMeta(order.returnStatus)
      : null;

  const returnedQtyByItem = {};
  (order.returns || [])
    .filter((r) => r.status !== 'rejected')
    .forEach((ret) => {
      (ret.items || []).forEach((ri) => {
        returnedQtyByItem[ri.orderItemId] =
          (returnedQtyByItem[ri.orderItemId] || 0) + Number(ri.quantity || 0);
      });
    });

  const returnableItems = order.items
    .map((item) => {
      const already = returnedQtyByItem[item.id] || 0;
      return { ...item, remainingQty: Math.max(0, item.quantity - already) };
    })
    .filter((item) => item.remainingQty > 0);

  const canRequestReturn = order.status === 'delivered' && returnableItems.length > 0;

  const openReturnModal = () => {
    const initial = {};
    returnableItems.forEach((item) => {
      initial[item.id] = 0;
    });
    setReturnQtys(initial);
    setReturnReason(RETURN_REASONS[0]);
    setReturnNotes('');
    setShowReturnModal(true);
  };

  const handleSubmitReturn = async (e) => {
    e.preventDefault();
    const selectedItems = Object.entries(returnQtys)
      .map(([orderItemId, quantity]) => ({
        orderItemId: Number(orderItemId),
        quantity: Number(quantity || 0),
      }))
      .filter((x) => x.quantity > 0);

    if (selectedItems.length === 0) {
      toast.error('Please select at least one item quantity to return.');
      return;
    }

    setSubmittingReturn(true);
    try {
      const rma = await createReturnRequest(order.id, {
        reason: returnReason,
        customerNotes: returnNotes.trim() || undefined,
        items: selectedItems,
      });
      toast.success(`Return request ${rma.rmaNumber} submitted.`);
      setShowReturnModal(false);
      await fetchOrder();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to submit return request.'));
    } finally {
      setSubmittingReturn(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: 'Orders', to: '/orders' },
          { label: order.orderNumber },
        ]}
      />

      {/* Title & Cancel Action */}
      <div className="mt-4 border-b border-stone-200 pb-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link
              to="/orders"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-brand-600"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Orders
            </Link>
            <div className="mt-2 flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-extrabold text-slate-900">
                Order {order.orderNumber}
              </h1>
              <Badge
                variant={isCancelled ? 'danger' : order.status === 'delivered' ? 'success' : 'brand'}
                className="uppercase tracking-wider"
              >
                {order.status}
              </Badge>
              {order.fulfillmentStatus &&
                order.fulfillmentStatus !== 'unfulfilled' &&
                !isCancelled && (
                  <Badge variant={fulfillmentMeta.variant}>{fulfillmentMeta.label}</Badge>
                )}
              {returnMeta && <Badge variant={returnMeta.variant}>{returnMeta.label}</Badge>}
            </div>
            <p className="mt-1 text-xs tabular-nums text-slate-500">
              Placed on {formatDate(order.createdAt)} &bull; {order.items.length} unique line item(s)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canRequestReturn && (
              <Button variant="outline" size="sm" onClick={openReturnModal}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Request Return
              </Button>
            )}
            {canCancel && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowCancelConfirm(true)}
                className="w-fit border-red-200 text-red-600 hover:bg-red-50"
              >
                Cancel Order
              </Button>
            )}
          </div>
        </div>

        <AccountNav />
      </div>

      {/* Visual Tracking Timeline */}
      <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Order Status Tracker
        </h2>

        {isCancelled ? (
          <div className="mt-4 flex items-center gap-3 rounded-xl bg-red-50 p-4 text-red-800">
            <XCircle className="h-6 w-6 shrink-0 text-red-600" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold">This order was cancelled</p>
              <p className="text-xs text-red-700">
                Items were returned to available inventory and any associated simulated payment was marked refunded.
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-5">
            {TIMELINE_STEPS.map((step, idx) => {
              const Icon = step.icon;
              const isPastOrCurrent = currentStepIdx >= idx;
              const isCurrent = currentStepIdx === idx;

              return (
                <div key={step.key} className="flex flex-col items-center text-center">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-2xl transition-all ${
                      isCurrent
                        ? 'bg-brand-500 text-white shadow-sm ring-4 ring-brand-500/20'
                        : isPastOrCurrent
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-stone-100 text-stone-400'
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span
                    className={`mt-2 text-xs font-bold ${
                      isCurrent
                        ? 'text-brand-600'
                        : isPastOrCurrent
                          ? 'text-slate-900'
                          : 'text-stone-400'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Split Details Section */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Items breakdown */}
        <div className="lg:col-span-8">
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="font-display text-base font-bold text-slate-900">Line Items Snapshot</h2>
            <div className="mt-4 divide-y divide-stone-100">
              {order.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-4 py-3.5">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-stone-200 bg-stone-100">
                      <SafeImage
                        src={item.primaryImage}
                        alt={item.productName}
                        iconSizeClass="h-6 w-6"
                      />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-slate-900">
                        {item.productName}
                      </h3>
                      {item.variantTitle && (
                        <p className="text-xs font-medium text-brand-700">{item.variantTitle}</p>
                      )}
                      <p className="font-mono text-xs text-slate-400">SKU: {item.sku}</p>
                      <p className="mt-0.5 text-xs tabular-nums text-slate-500">
                        {item.quantity} &times; {formatMoney(item.unitPrice)}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 font-display text-sm font-bold tabular-nums text-slate-900">
                    {formatMoney(item.lineTotal)}
                  </span>
                </div>
              ))}
            </div>

            {/* Financials */}
            <div className="mt-5 space-y-2 border-t border-stone-200 pt-4 text-xs text-slate-600">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-semibold tabular-nums text-slate-900">
                  {formatMoney(order.subtotal)}
                </span>
              </div>
              {Number(order.discountAmount || 0) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Promo ({order.couponCode || 'DISCOUNT'})</span>
                  <span className="font-semibold tabular-nums">
                    -{formatMoney(order.discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Shipping</span>
                <span className="font-semibold tabular-nums">
                  {order.shippingFee === 0 ? 'FREE' : formatMoney(order.shippingFee)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Tax</span>
                <span className="font-semibold tabular-nums text-slate-900">
                  {formatMoney(order.taxAmount)}
                </span>
              </div>
              <div className="flex justify-between border-t border-stone-100 pt-2.5 text-base font-bold text-slate-900">
                <span>Total Amount</span>
                <span className="font-display text-lg font-extrabold tabular-nums text-slate-900">
                  {formatMoney(order.totalAmount)}
                </span>
              </div>
              {Number(order.payment?.refundedAmount || 0) > 0 && (
                <div className="flex justify-between text-xs font-semibold text-amber-700">
                  <span>Total Refunded</span>
                  <span className="tabular-nums">
                    {formatMoney(order.payment.refundedAmount)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Shipments & Tracking Cards */}
          {order.shipments && order.shipments.length > 0 && (
            <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Shipments &amp; Tracking
                </h2>
                <Badge variant={fulfillmentMeta.variant}>{fulfillmentMeta.label}</Badge>
              </div>
              <div className="mt-4 space-y-3">
                {order.shipments.map((shipment) => (
                  <div
                    key={shipment.id}
                    className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-slate-900">
                          {shipment.shipmentNumber}
                        </span>
                        {shipment.locationName && (
                          <span className="ml-2 text-slate-500">
                            from {shipment.locationName}
                          </span>
                        )}
                      </div>
                      <Badge
                        variant={SHIPMENT_VARIANTS[shipment.status] || 'neutral'}
                        className="uppercase tracking-wider"
                      >
                        {shipment.status.replace('_', ' ')}
                      </Badge>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
                      {shipment.carrier && (
                        <span>
                          Carrier: <strong className="text-slate-900">{shipment.carrier}</strong>
                        </span>
                      )}
                      {shipment.trackingNumber && (
                        <span>
                          Tracking:{' '}
                          <span className="font-mono font-semibold text-slate-900">
                            {shipment.trackingNumber}
                          </span>
                        </span>
                      )}
                      {shipment.trackingUrl && (
                        <a
                          href={shipment.trackingUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline"
                        >
                          Track package <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                    {shipment.items && shipment.items.length > 0 && (
                      <ul className="mt-2 space-y-1 border-t border-stone-200/70 pt-2 text-[11px] text-slate-600">
                        {shipment.items.map((si) => (
                          <li key={si.id}>
                            {si.quantity}&times; {si.productName}
                            {si.variantTitle ? ` (${si.variantTitle})` : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                    {shipment.deliveredAt && (
                      <p className="mt-1.5 text-[11px] text-emerald-700">
                        Delivered: {formatDateTime(shipment.deliveredAt)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Customer Return Requests */}
          {order.returns && order.returns.length > 0 && (
            <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-slate-900">Return Requests</h2>
                {returnMeta && <Badge variant={returnMeta.variant}>{returnMeta.label}</Badge>}
              </div>
              <div className="mt-4 space-y-3">
                {order.returns.map((ret) => {
                  const rMeta = getReturnStatusMeta(ret.status);
                  return (
                    <div
                      key={ret.id}
                      className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-slate-900">
                          {ret.rmaNumber}
                        </span>
                        <Badge variant={rMeta.variant}>{rMeta.label}</Badge>
                      </div>
                      <p className="mt-1.5 font-semibold text-slate-800">{ret.reason}</p>
                      {ret.customerNotes && (
                        <p className="mt-0.5 text-slate-600">{ret.customerNotes}</p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">
                        <span>Estimated Refund: {formatMoney(ret.refundAmount)}</span>
                        <span>Requested: {formatDateTime(ret.createdAt)}</span>
                      </div>
                      {ret.adminNotes && (
                        <p className="mt-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] text-slate-700">
                          <strong>Store note:</strong> {ret.adminNotes}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Shipping + Payment Cards */}
        <div className="space-y-5 lg:col-span-4">
          {/* Shipping Snapshot Card */}
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Truck className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Delivery Destination
            </div>
            <p className="mt-3 text-sm font-bold text-slate-900">
              {order.shippingAddress.recipientName}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {order.shippingAddress.streetLine1}
              {order.shippingAddress.streetLine2 ? `, ${order.shippingAddress.streetLine2}` : ''}
            </p>
            <p className="text-xs text-slate-600">
              {order.shippingAddress.city}, {order.shippingAddress.state}{' '}
              {order.shippingAddress.postalCode}
            </p>
            <p className="text-xs text-slate-500">{order.shippingAddress.country}</p>
            <p className="mt-2 text-xs text-slate-500">Phone: {order.shippingAddress.phone}</p>
            {order.notes && (
              <div className="mt-3 rounded-lg bg-stone-50 p-2.5 text-xs italic text-slate-600">
                &ldquo;{order.notes}&rdquo;
              </div>
            )}
          </div>

          {/* Payment Snapshot Card */}
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              <ShieldCheck className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Payment Information
            </div>
            <div className="mt-3 space-y-2.5 text-xs text-slate-600">
              <div className="flex justify-between gap-2">
                <span>Method:</span>
                <strong className="text-slate-900">
                  {order.payment?.paymentMethod === 'simulated_card'
                    ? 'Simulated Demo Card'
                    : 'Cash on Delivery'}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Status:</span>
                <Badge variant={paymentMeta.variant}>{paymentMeta.label}</Badge>
              </div>
              {order.payment?.transactionRef && (
                <div className="flex justify-between gap-2">
                  <span>Reference:</span>
                  <span className="font-mono text-slate-500">{order.payment.transactionRef}</span>
                </div>
              )}
              {order.payment?.collectedAt && (
                <div className="flex justify-between gap-2">
                  <span>Collected:</span>
                  <span className="text-slate-700">{formatDateTime(order.payment.collectedAt)}</span>
                </div>
              )}
            </div>

            {order.paymentAttempts && order.paymentAttempts.length > 0 && (
              <div className="mt-4 border-t border-stone-100 pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Payment Activity
                </p>
                <div className="mt-2 space-y-2">
                  {order.paymentAttempts.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-start justify-between gap-2 text-[11px] text-slate-600"
                    >
                      <div>
                        <span className="font-semibold capitalize text-slate-800">
                          #{att.attemptNumber} &bull; {att.status.replace('_', ' ')}
                        </span>
                        {att.notes && <p className="text-[10px] text-slate-400">{att.notes}</p>}
                      </div>
                      <span className="shrink-0 font-mono font-semibold text-slate-700">
                        {formatMoney(att.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Request Return Modal */}
      {showReturnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => !submittingReturn && setShowReturnModal(false)}
            aria-hidden="true"
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
          />
          <form
            onSubmit={handleSubmitReturn}
            className="relative z-10 w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl"
          >
            <h3 className="font-display text-lg font-bold text-slate-900">
              Request Return for {order.orderNumber}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Select the items and quantities you would like to return.
            </p>

            <div className="mt-4 max-h-52 space-y-2 overflow-y-auto pr-1">
              {returnableItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-slate-900">{item.productName}</p>
                    <p className="text-slate-500">
                      Max returnable: {item.remainingQty} &times; {formatMoney(item.unitPrice)}
                    </p>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={item.remainingQty}
                    value={returnQtys[item.id] ?? 0}
                    onChange={(e) =>
                      setReturnQtys((prev) => ({
                        ...prev,
                        [item.id]: Math.min(
                          item.remainingQty,
                          Math.max(0, Number(e.target.value) || 0)
                        ),
                      }))
                    }
                    className="h-9 w-20 rounded-xl border border-stone-200 px-2.5 text-center font-mono text-xs font-bold text-slate-900 focus:border-brand-500 focus:outline-none"
                  />
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Return Reason
                </label>
                <Select
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  selectClassName="h-10 text-xs"
                >
                  {RETURN_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </Select>
              </div>
              <Textarea
                id="return-customer-notes"
                label="Additional Details (optional)"
                rows={2}
                maxLength={500}
                value={returnNotes}
                onChange={(e) => setReturnNotes(e.target.value)}
                placeholder="Share condition notes or preferred resolution..."
              />
            </div>

            <div className="mt-5 flex justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                disabled={submittingReturn}
                onClick={() => setShowReturnModal(false)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={submittingReturn}>
                Submit Return Request
              </Button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={showCancelConfirm}
        title={`Cancel order ${order.orderNumber}?`}
        description="Your reserved inventory will be restored immediately and any associated paid transaction will be refunded."
        confirmLabel="Yes, Cancel Order"
        cancelLabel="Keep Order"
        loading={cancelling}
        onConfirm={handleCancelOrder}
        onCancel={() => setShowCancelConfirm(false)}
      />
    </div>
  );
}
