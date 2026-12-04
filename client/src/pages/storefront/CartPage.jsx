import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ShieldCheck, ShoppingBag, Trash2, Truck } from 'lucide-react';
import useCart from '../../hooks/useCart.js';
import useSettings from '../../hooks/useSettings.js';
import Breadcrumbs from '../../components/common/Breadcrumbs.jsx';
import Button from '../../components/common/Button.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import CartItemRow from '../../components/cart/CartItemRow.jsx';
import PromoCodeBox from '../../components/cart/PromoCodeBox.jsx';
import { EmptyState } from '../../components/common/StateBlocks.jsx';

export default function CartPage() {
  const { cart, updateQuantity, removeItem, clearCart } = useCart();
  const { settings, formatMoney, taxPercentLabel } = useSettings();
  const navigate = useNavigate();
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const freeShippingThreshold = Number(settings.freeShippingThreshold ?? 100);
  const hasFreeThreshold = freeShippingThreshold > 0;
  const remainingForFree = hasFreeThreshold
    ? Math.max(0, freeShippingThreshold - cart.subtotal)
    : 0;
  const freePct = hasFreeThreshold
    ? Math.min(100, Math.round((cart.subtotal / freeShippingThreshold) * 100))
    : 0;

  const handleClearConfirm = async () => {
    setClearing(true);
    try {
      await clearCart();
      setConfirmClearOpen(false);
    } finally {
      setClearing(false);
    }
  };

  if (cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Shopping Cart' }]} />
        <div className="mt-6">
          <EmptyState
            icon={ShoppingBag}
            title="Your shopping cart is empty"
            description="Looks like you haven't added anything yet. Explore our curated collections for work, audio, and daily living."
            action={
              <Link
                to="/products"
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-semibold text-white hover:bg-brand-600"
              >
                Browse Products
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Shopping Cart' }]} />

      {/* Header */}
      <div className="mt-4 flex flex-col gap-2 border-b border-stone-200 pb-5 sm:flex-row sm:items-baseline sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Shopping Cart
          </h1>
          <p className="mt-1 text-sm tabular-nums text-slate-500">
            {cart.itemCount} {cart.itemCount === 1 ? 'item' : 'items'} in your cart
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConfirmClearOpen(true)}
          className="inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Clear Cart
        </button>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Items List */}
        <div className="lg:col-span-8">
          {/* Free Shipping Banner */}
          {hasFreeThreshold && (
            <div className="mb-5 rounded-2xl border border-brand-200 bg-brand-50/70 p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-brand-900">
                <Truck className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                {remainingForFree > 0 ? (
                  <span>
                    Add{' '}
                    <strong className="font-bold tabular-nums">
                      {formatMoney(remainingForFree)}
                    </strong>{' '}
                    more to unlock Free Standard Shipping!
                  </span>
                ) : (
                  <span className="font-bold text-emerald-800">
                    Congratulations! You unlocked Free Standard Shipping on this order.
                  </span>
                )}
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-brand-100">
                <div
                  className="h-full rounded-full bg-brand-500 transition-all duration-300"
                  style={{ width: `${freePct}%` }}
                />
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-stone-200 bg-white px-5 py-2 sm:px-6">
            {cart.items.map((item) => (
              <CartItemRow
                key={item.itemId || item.productId}
                item={item}
                onUpdateQuantity={updateQuantity}
                onRemove={removeItem}
              />
            ))}
          </div>

          <div className="mt-5">
            <Link
              to="/products"
              className="inline-flex items-center gap-2 text-xs font-semibold text-brand-600 hover:underline"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Continue Shopping
            </Link>
          </div>
        </div>

        {/* Order Summary Panel */}
        <div className="lg:col-span-4">
          <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">Order Summary</h2>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-semibold tabular-nums text-slate-900">
                  {formatMoney(cart.subtotal)}
                </span>
              </div>
              {Number(cart.discountAmount || 0) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Promo ({cart.coupon?.code || 'DISCOUNT'})</span>
                  <span className="font-semibold tabular-nums">
                    -{formatMoney(cart.discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Estimated Shipping</span>
                <span className="font-semibold tabular-nums">
                  {cart.shippingFee === 0 ? (
                    <span className="text-emerald-700">FREE</span>
                  ) : (
                    formatMoney(cart.shippingFee)
                  )}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Estimated Tax ({taxPercentLabel})</span>
                <span className="font-semibold tabular-nums text-slate-900">
                  {formatMoney(cart.taxAmount)}
                </span>
              </div>
              <div className="flex justify-between border-t border-stone-200 pt-3 text-base">
                <span className="font-bold text-slate-900">Total</span>
                <span className="font-display text-xl font-extrabold tabular-nums text-slate-900">
                  {formatMoney(cart.totalAmount)}
                </span>
              </div>
            </div>

            <PromoCodeBox />

            <Button size="lg" onClick={() => navigate('/checkout')} className="w-full">
              Proceed to Checkout
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>

            <div className="flex items-center justify-center gap-2 border-t border-stone-100 pt-3 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
              <span>
                {[
                  settings.enableCod && 'Cash on Delivery',
                  settings.enableSimulatedCard && 'Simulated Demo Payment',
                ]
                  .filter(Boolean)
                  .join(' & ')}
              </span>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear Shopping Cart?"
        description="This will remove all items currently saved in your cart."
        confirmLabel="Clear Cart"
        loading={clearing}
        onConfirm={handleClearConfirm}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}
