import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ShoppingBag, Truck, X } from 'lucide-react';
import useCart from '../../hooks/useCart.js';
import useSettings from '../../hooks/useSettings.js';
import Button from '../common/Button.jsx';
import CartItemRow from './CartItemRow.jsx';

export default function CartDrawer() {
  const { cart, isDrawerOpen, closeDrawer, updateQuantity, removeItem } = useCart();
  const { settings, formatMoney, taxPercentLabel } = useSettings();
  const navigate = useNavigate();

  if (!isDrawerOpen) return null;

  const freeShippingThreshold = Number(settings.freeShippingThreshold ?? 100);
  const hasFreeThreshold = freeShippingThreshold > 0;
  const remainingForFreeShipping = hasFreeThreshold
    ? Math.max(0, freeShippingThreshold - cart.subtotal)
    : 0;
  const freeShippingPct = hasFreeThreshold
    ? Math.min(100, Math.round((cart.subtotal / freeShippingThreshold) * 100))
    : 0;

  const handleGoToCheckout = () => {
    closeDrawer();
    navigate('/checkout');
  };

  const handleGoToCart = () => {
    closeDrawer();
    navigate('/cart');
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        onClick={closeDrawer}
        aria-hidden="true"
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
      />

      <div className="fixed inset-y-0 right-0 flex max-w-full pl-6 sm:pl-10">
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Shopping Cart Drawer"
          className="flex w-screen max-w-md flex-col bg-white shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4 sm:px-6">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-brand-600" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-900">Your Cart</h2>
              <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold tabular-nums text-brand-700">
                {cart.itemCount}
              </span>
            </div>
            <button
              type="button"
              onClick={closeDrawer}
              aria-label="Close cart drawer"
              className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-stone-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Free Shipping Progress Helper */}
          {hasFreeThreshold && (
            <div className="border-b border-stone-100 bg-brand-50/60 px-5 py-3 sm:px-6">
              <div className="flex items-center gap-2 text-xs font-medium text-brand-800">
                <Truck className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                {remainingForFreeShipping > 0 ? (
                  <span>
                    Add{' '}
                    <strong className="font-bold tabular-nums">
                      {formatMoney(remainingForFreeShipping)}
                    </strong>{' '}
                    more for Free Standard Shipping!
                  </span>
                ) : (
                  <span className="font-bold text-emerald-800">
                    You have unlocked Free Standard Shipping!
                  </span>
                )}
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-brand-100">
                <div
                  className="h-full rounded-full bg-brand-500 transition-all duration-300"
                  style={{ width: `${freeShippingPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Items List */}
          <div className="flex-1 divide-y divide-stone-100 overflow-y-auto px-5 sm:px-6">
            {cart.items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-stone-100 text-stone-400">
                  <ShoppingBag className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">Your cart is empty</h3>
                <p className="mt-1 max-w-xs text-xs text-slate-500">
                  Explore our curated collections and add essentials to get started.
                </p>
                <Link
                  to="/products"
                  onClick={closeDrawer}
                  className="mt-5 inline-flex h-10 items-center rounded-xl bg-brand-500 px-5 text-xs font-semibold text-white hover:bg-brand-600"
                >
                  Start Shopping
                </Link>
              </div>
            ) : (
              cart.items.map((item) => (
                <CartItemRow
                  key={item.itemId || item.productId}
                  item={item}
                  compact
                  onUpdateQuantity={updateQuantity}
                  onRemove={removeItem}
                />
              ))
            )}
          </div>

          {/* Footer Totals & CTAs */}
          {cart.items.length > 0 && (
            <div className="space-y-2.5 border-t border-stone-200 bg-stone-50/75 p-5 sm:p-6">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Subtotal</span>
                <span className="font-semibold tabular-nums text-slate-900">
                  {formatMoney(cart.subtotal)}
                </span>
              </div>
              {Number(cart.discountAmount || 0) > 0 && (
                <div className="flex items-center justify-between text-xs font-medium text-emerald-700">
                  <span>Promo ({cart.coupon?.code || 'DISCOUNT'})</span>
                  <span className="tabular-nums">-{formatMoney(cart.discountAmount)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Shipping</span>
                <span className="tabular-nums">
                  {cart.shippingFee === 0 ? (
                    <strong className="font-semibold text-emerald-700">FREE</strong>
                  ) : (
                    formatMoney(cart.shippingFee)
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Estimated Tax ({taxPercentLabel})</span>
                <span className="font-semibold tabular-nums text-slate-900">
                  {formatMoney(cart.taxAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-stone-200 pt-2.5 text-base">
                <span className="font-bold text-slate-900">Estimated Total</span>
                <span className="font-display text-lg font-extrabold tabular-nums text-slate-900">
                  {formatMoney(cart.totalAmount)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <Button variant="outline" onClick={handleGoToCart}>
                  View Cart
                </Button>
                <Button onClick={handleGoToCheckout}>
                  Checkout
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
