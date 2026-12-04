import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Package, ShoppingBag, Truck } from 'lucide-react';
import { getOrderByIdRequest } from '../../services/orderService.js';
import useSettings from '../../hooks/useSettings.js';
import { formatDate, getPaymentStatusMeta } from '../../utils/formatters.js';
import Badge from '../../components/common/Badge.jsx';
import Breadcrumbs from '../../components/common/Breadcrumbs.jsx';
import Button from '../../components/common/Button.jsx';
import SafeImage from '../../components/common/SafeImage.jsx';
import { ErrorState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';
import { getFulfillmentStatusMeta } from '../../utils/formatters.js';

export default function OrderConfirmationPage() {
  const { id } = useParams();
  const { settings, formatMoney } = useSettings();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    getOrderByIdRequest(id)
      .then(setOrder)
      .catch((err) => setError(err.message || 'Could not load order confirmation.'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <LoadingSpinner label="Loading order receipt..." />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <ErrorState title="Order not found" message={error} />
      </div>
    );
  }

  const paymentMeta = getPaymentStatusMeta(order.payment);
  const fulfillmentMeta = getFulfillmentStatusMeta(order.fulfillmentStatus);

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: 'Orders', to: '/orders' },
          { label: `Confirmation (${order.orderNumber})` },
        ]}
      />

      {/* Confirmation Hero */}
      <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center sm:p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
        </div>
        <h1 className="mt-3 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
          Order Confirmed!
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Thank you for shopping with {settings.storeName}. We have received your order and reserved your items.
        </p>
        <p className="mt-2.5 font-mono text-xs font-bold text-emerald-800">
          Order Number: {order.orderNumber}
        </p>
      </div>

      {/* Summary Card */}
      <div className="mt-6 space-y-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
          <div>
            <p className="text-xs text-slate-500">Order Placed</p>
            <p className="text-sm font-semibold text-slate-900">{formatDate(order.createdAt)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Order / Fulfillment</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
              <Badge variant="brand" className="uppercase tracking-wider">
                {order.status}
              </Badge>
              <Badge variant={fulfillmentMeta.variant}>{fulfillmentMeta.label}</Badge>
            </div>
          </div>
          <div>
            <p className="text-xs text-slate-500">Payment Status</p>
            <Badge variant={paymentMeta.variant} className="mt-0.5">
              {paymentMeta.label}
            </Badge>
          </div>
        </div>

        {/* Shipping Address Snapshot */}
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Truck className="h-4 w-4 text-brand-600" aria-hidden="true" />
            Shipping Destination
          </div>
          <p className="mt-2 text-sm font-bold text-slate-900">
            {order.shippingAddress.recipientName}
          </p>
          <p className="text-xs text-slate-600">
            {order.shippingAddress.streetLine1}
            {order.shippingAddress.streetLine2 ? `, ${order.shippingAddress.streetLine2}` : ''}
          </p>
          <p className="text-xs text-slate-600">
            {order.shippingAddress.city}, {order.shippingAddress.state}{' '}
            {order.shippingAddress.postalCode}
          </p>
          <p className="mt-1 text-xs text-slate-500">Contact: {order.shippingAddress.phone}</p>
        </div>

        {/* Purchased Items */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Items Ordered</h3>
          <div className="mt-3 divide-y divide-stone-100">
            {order.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
                    <SafeImage
                      src={item.primaryImage}
                      alt={item.productName}
                      iconSizeClass="h-5 w-5"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900">{item.productName}</p>
                    <p className="text-xs tabular-nums text-slate-500">
                      Qty: {item.quantity} &times; {formatMoney(item.unitPrice)}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-display text-sm font-bold tabular-nums text-slate-900">
                  {formatMoney(item.lineTotal)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Financial Breakdown */}
        <div className="space-y-1.5 border-t border-stone-200 pt-4 text-xs text-slate-600">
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
            <span>Shipping Fee</span>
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
          <div className="flex justify-between border-t border-stone-100 pt-2 text-base font-bold text-slate-900">
            <span>Total Paid / Due</span>
            <span className="font-display text-lg font-extrabold tabular-nums">
              {formatMoney(order.totalAmount)}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-3 pt-2">
          <Link to={`/orders/${order.id}`} className="flex-1 min-w-44">
            <Button variant="primary" className="w-full">
              <Package className="h-4 w-4" aria-hidden="true" />
              Track Order Status
            </Button>
          </Link>
          <Link to="/products" className="flex-1 min-w-44">
            <Button variant="outline" className="w-full">
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              Continue Shopping
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
