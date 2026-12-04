import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Package } from 'lucide-react';
import { getMyOrdersRequest } from '../../services/orderService.js';
import useSettings from '../../hooks/useSettings.js';
import {
  extractApiError,
  formatDate,
  getFulfillmentStatusMeta,
  getPaymentStatusMeta,
  getReturnStatusMeta,
} from '../../utils/formatters.js';
import AccountNav from '../../components/common/AccountNav.jsx';
import Badge from '../../components/common/Badge.jsx';
import Breadcrumbs from '../../components/common/Breadcrumbs.jsx';
import Button from '../../components/common/Button.jsx';
import { Select } from '../../components/common/FormField.jsx';
import Pagination from '../../components/common/Pagination.jsx';
import { EmptyState, ErrorState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';

const STATUS_VARIANTS = {
  pending: 'warning',
  confirmed: 'brand',
  processing: 'brand',
  shipped: 'brand',
  delivered: 'success',
  cancelled: 'danger',
};

export default function OrdersPage() {
  const { formatMoney } = useSettings();
  const [orders, setOrders] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getMyOrdersRequest({
        status: statusFilter || undefined,
        page,
        limit: 10,
      });
      setOrders(data.orders);
      setMeta(data.meta);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load your order history.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const handleStatusChange = (nextStatus) => {
    setStatusFilter(nextStatus);
    setPage(1);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: 'Account', to: '/profile' },
          { label: 'Orders' },
        ]}
      />

      <div className="mt-4 border-b border-stone-200 pb-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Your Orders
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Track fulfillment, check payment states, or inspect past purchases.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="order-status-filter" className="text-xs font-semibold text-slate-600">
              Filter status:
            </label>
            <Select
              id="order-status-filter"
              value={statusFilter}
              onChange={(e) => handleStatusChange(e.target.value)}
              selectClassName="h-9 text-xs font-semibold"
            >
              <option value="">All Orders</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="processing">Processing</option>
              <option value="shipped">Shipped</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </div>
        </div>

        <AccountNav />
      </div>

      <div className="mt-6">
        {loading ? (
          <LoadingSpinner label="Loading your order history..." />
        ) : error ? (
          <ErrorState message={error} onRetry={fetchOrders} />
        ) : orders.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No orders found"
            description={
              statusFilter
                ? `You have no orders matching status "${statusFilter}".`
                : 'You have not placed any orders yet. Explore our catalog to get started.'
            }
            action={
              statusFilter ? (
                <Button variant="outline" size="sm" onClick={() => handleStatusChange('')}>
                  Show All Orders
                </Button>
              ) : (
                <Link
                  to="/products"
                  className="inline-flex h-10 items-center rounded-xl bg-brand-500 px-5 text-sm font-semibold text-white hover:bg-brand-600"
                >
                  Start Shopping
                </Link>
              )
            }
          />
        ) : (
          <>
            <div className="space-y-4">
              {orders.map((order) => {
                const variant = STATUS_VARIANTS[order.status] || 'neutral';
                const paymentMeta = getPaymentStatusMeta(order.payment);
                const fulfillmentMeta = getFulfillmentStatusMeta(order.fulfillmentStatus);
                const returnMeta =
                  order.returnStatus && order.returnStatus !== 'none'
                    ? getReturnStatusMeta(order.returnStatus)
                    : null;
                return (
                  <article
                    key={order.id}
                    className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs transition-colors hover:border-stone-300"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3.5">
                      <div>
                        <span className="font-mono text-xs font-bold text-slate-600">
                          {order.orderNumber}
                        </span>
                        <p className="mt-0.5 text-xs text-slate-400">
                          Placed on {formatDate(order.createdAt)}
                          {order.couponCode ? ` • Promo ${order.couponCode}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={variant} className="uppercase tracking-wider">
                          {order.status}
                        </Badge>
                        {order.fulfillmentStatus &&
                          order.fulfillmentStatus !== 'unfulfilled' &&
                          order.status !== 'cancelled' && (
                            <Badge variant={fulfillmentMeta.variant}>{fulfillmentMeta.label}</Badge>
                          )}
                        <Badge variant={paymentMeta.variant}>{paymentMeta.label}</Badge>
                        {returnMeta && (
                          <Badge variant={returnMeta.variant}>{returnMeta.label}</Badge>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                      <div className="text-xs text-slate-600">
                        <span>
                          Recipient: <strong>{order.shippingAddress?.recipientName}</strong>
                        </span>
                        <span className="mx-2">&bull;</span>
                        <span>
                          Destination:{' '}
                          <strong>
                            {order.shippingAddress?.city}, {order.shippingAddress?.state}
                          </strong>
                        </span>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <span className="text-xs text-slate-500">Total</span>
                          <p className="font-display text-base font-bold tabular-nums text-slate-900">
                            {formatMoney(order.totalAmount)}
                          </p>
                        </div>

                        <Link to={`/orders/${order.id}`}>
                          <Button variant="outline" size="sm">
                            Details &amp; Tracking
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <Pagination
              page={meta.page}
              totalPages={meta.totalPages}
              total={meta.total}
              itemLabel="orders"
              onPageChange={(nextPage) => setPage(nextPage)}
            />
          </>
        )}
      </div>
    </div>
  );
}
