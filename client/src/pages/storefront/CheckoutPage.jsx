import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Banknote, CreditCard, ShieldCheck, ShoppingBag, User } from 'lucide-react';
import useAuth from '../../hooks/useAuth.js';
import useCart from '../../hooks/useCart.js';
import useSettings from '../../hooks/useSettings.js';
import useToast from '../../hooks/useToast.js';
import { getAddresses, createAddress } from '../../services/addressService.js';
import { createOrderRequest } from '../../services/orderService.js';
import { extractApiError } from '../../utils/formatters.js';
import Badge from '../../components/common/Badge.jsx';
import Breadcrumbs from '../../components/common/Breadcrumbs.jsx';
import Button from '../../components/common/Button.jsx';
import { Input, Textarea } from '../../components/common/FormField.jsx';
import SafeImage from '../../components/common/SafeImage.jsx';
import PromoCodeBox from '../../components/cart/PromoCodeBox.jsx';
import { EmptyState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';

function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `km_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export default function CheckoutPage() {
  const { user } = useAuth();
  const { cart, refreshCart } = useCart();
  const { settings, formatMoney, taxPercentLabel } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();

  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [showNewAddressForm, setShowNewAddressForm] = useState(false);
  const [newAddress, setNewAddress] = useState({
    label: 'Home',
    recipientName: user?.fullName || '',
    phone: user?.phone || '',
    streetLine1: '',
    streetLine2: '',
    city: '',
    state: '',
    postalCode: '',
    country: settings.businessAddress?.country || 'United States',
  });
  const [fieldErrors, setFieldErrors] = useState({});

  const [paymentMethod, setPaymentMethod] = useState('simulated_card');
  const [notes, setNotes] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey());

  const checkoutSignature = `${cart.itemCount}-${cart.subtotal}-${cart.discountAmount || 0}-${cart.coupon?.code || ''}-${selectedAddressId || 'new'}-${paymentMethod}`;
  useEffect(() => {
    setIdempotencyKey(generateIdempotencyKey());
  }, [checkoutSignature]);

  const activePaymentMethod =
    paymentMethod === 'simulated_card' && !settings.enableSimulatedCard
      ? 'cash_on_delivery'
      : paymentMethod === 'cash_on_delivery' && !settings.enableCod
        ? 'simulated_card'
        : paymentMethod;

  useEffect(() => {
    getAddresses()
      .then((list) => {
        setAddresses(list);
        const defaultAddr = list.find((a) => a.isDefault) || list[0];
        if (defaultAddr) {
          setSelectedAddressId(defaultAddr.id);
        } else {
          setShowNewAddressForm(true);
        }
      })
      .catch((err) => {
        toast.error(extractApiError(err, 'Failed to load shipping addresses.'));
      })
      .finally(() => setLoadingInitial(false));
  }, [toast]);

  const updateAddressField = (field, value) => {
    setNewAddress((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  if (loadingInitial) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <LoadingSpinner label="Preparing your checkout session..." />
      </div>
    );
  }

  if (cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <Breadcrumbs
          items={[
            { label: 'Home', to: '/' },
            { label: 'Cart', to: '/cart' },
            { label: 'Checkout' },
          ]}
        />
        <div className="mt-6">
          <EmptyState
            icon={ShoppingBag}
            title="Your cart is empty"
            description="Add products to your cart before proceeding to checkout."
            action={
              <Link
                to="/products"
                className="inline-flex h-10 items-center rounded-xl bg-brand-500 px-5 text-sm font-semibold text-white hover:bg-brand-600"
              >
                Browse Catalog
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const validateNewAddress = () => {
    const errors = {};
    if (!newAddress.recipientName.trim()) errors.recipientName = 'Recipient name is required.';
    if (!newAddress.phone.trim()) errors.phone = 'Phone number is required.';
    if (!newAddress.streetLine1.trim()) errors.streetLine1 = 'Street address is required.';
    if (!newAddress.city.trim()) errors.city = 'City is required.';
    if (!newAddress.state.trim()) errors.state = 'State / province is required.';
    if (!newAddress.postalCode.trim()) errors.postalCode = 'Postal code is required.';
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();

    let finalAddressId = selectedAddressId;

    if (showNewAddressForm || !selectedAddressId) {
      if (!validateNewAddress()) {
        toast.error('Please review the highlighted shipping fields.');
        return;
      }

      try {
        const saved = await createAddress(newAddress);
        finalAddressId = saved.id;
      } catch (err) {
        toast.error(extractApiError(err, 'Could not save new shipping address.'));
        return;
      }
    }

    setPlacingOrder(true);
    try {
      const order = await createOrderRequest(
        {
          addressId: finalAddressId || undefined,
          paymentMethod: activePaymentMethod,
          couponCode: cart.coupon?.code || undefined,
          notes: notes.trim() || undefined,
        },
        idempotencyKey
      );

      await refreshCart();
      toast.success('Order placed successfully!');
      navigate(`/orders/${order.id}/confirmation`);
    } catch (err) {
      toast.error(extractApiError(err, 'Order placement failed.'));
      setPlacingOrder(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: 'Cart', to: '/cart' },
          { label: 'Checkout' },
        ]}
      />

      <div className="mt-4 border-b border-stone-200 pb-5">
        <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
          Checkout
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Review your shipping details, choose an active payment method, and place your order.
        </p>
      </div>

      <form
        onSubmit={handlePlaceOrder}
        noValidate
        className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8"
      >
        {/* Left Form */}
        <div className="space-y-6 lg:col-span-7">
          {/* Contact Information */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <User className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Customer Account
                </p>
                <p className="text-sm font-bold text-slate-900">
                  {user?.fullName}{' '}
                  <span className="font-normal text-slate-500">&middot; {user?.email}</span>
                </p>
              </div>
            </div>
            <Link to="/profile" className="text-xs font-semibold text-brand-600 hover:underline">
              Edit Profile
            </Link>
          </div>

          {/* 1. Shipping Address */}
          <div className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-500 text-xs font-bold text-white">
                  1
                </div>
                <h2 className="font-display text-lg font-bold text-slate-900">Shipping Address</h2>
              </div>
              {addresses.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowNewAddressForm((v) => !v);
                    setFieldErrors({});
                  }}
                  className="cursor-pointer text-xs font-semibold text-brand-600 hover:underline"
                >
                  {showNewAddressForm ? 'Select Saved Address' : '+ Use New Address'}
                </button>
              )}
            </div>

            {!showNewAddressForm && addresses.length > 0 ? (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {addresses.map((addr) => {
                  const isSelected = selectedAddressId === addr.id;
                  return (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => setSelectedAddressId(addr.id)}
                      aria-pressed={isSelected}
                      className={`cursor-pointer rounded-xl border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                        isSelected
                          ? 'border-brand-500 bg-brand-50/40 ring-2 ring-brand-500/20'
                          : 'border-stone-200 hover:border-stone-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
                          {addr.label}
                        </span>
                        {addr.isDefault && <Badge variant="brand">Default</Badge>}
                      </div>
                      <p className="mt-2 text-sm font-semibold text-slate-900">
                        {addr.recipientName}
                      </p>
                      <p className="text-xs text-slate-600">
                        {addr.streetLine1}
                        {addr.streetLine2 ? `, ${addr.streetLine2}` : ''}
                      </p>
                      <p className="text-xs text-slate-600">
                        {addr.city}, {addr.state} {addr.postalCode}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">{addr.phone}</p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Input
                  label="Recipient Name"
                  required
                  value={newAddress.recipientName}
                  error={fieldErrors.recipientName}
                  onChange={(e) => updateAddressField('recipientName', e.target.value)}
                />
                <Input
                  label="Phone Number"
                  type="tel"
                  required
                  value={newAddress.phone}
                  error={fieldErrors.phone}
                  onChange={(e) => updateAddressField('phone', e.target.value)}
                />
                <Input
                  label="Street Address"
                  required
                  className="sm:col-span-2"
                  placeholder="123 Market St"
                  value={newAddress.streetLine1}
                  error={fieldErrors.streetLine1}
                  onChange={(e) => updateAddressField('streetLine1', e.target.value)}
                />
                <Input
                  label="Apt / Suite / Unit (optional)"
                  className="sm:col-span-2"
                  value={newAddress.streetLine2}
                  onChange={(e) => updateAddressField('streetLine2', e.target.value)}
                />
                <Input
                  label="City"
                  required
                  value={newAddress.city}
                  error={fieldErrors.city}
                  onChange={(e) => updateAddressField('city', e.target.value)}
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <Input
                    label="State"
                    required
                    value={newAddress.state}
                    error={fieldErrors.state}
                    onChange={(e) => updateAddressField('state', e.target.value)}
                  />
                  <Input
                    label="Postal Code"
                    required
                    value={newAddress.postalCode}
                    error={fieldErrors.postalCode}
                    onChange={(e) => updateAddressField('postalCode', e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          {/* 2. Payment Method (Filtered by Store Settings) */}
          <div className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-500 text-xs font-bold text-white">
                2
              </div>
              <h2 className="font-display text-lg font-bold text-slate-900">Payment Option</h2>
            </div>

            <div className="mt-4 space-y-3">
              {settings.enableSimulatedCard && (
                <label
                  className={`flex cursor-pointer items-start gap-3.5 rounded-xl border p-4 transition-all ${
                    activePaymentMethod === 'simulated_card'
                      ? 'border-brand-500 bg-brand-50/40 ring-2 ring-brand-500/20'
                      : 'border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="simulated_card"
                    checked={activePaymentMethod === 'simulated_card'}
                    onChange={() => setPaymentMethod('simulated_card')}
                    className="mt-1 text-brand-600 focus:ring-brand-500"
                  />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CreditCard className="h-4 w-4 text-brand-600" aria-hidden="true" />
                      <span className="text-sm font-bold text-slate-900">
                        Simulated Demo Card (Test Mode)
                      </span>
                      <Badge variant="brand">Instant Confirmation</Badge>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Test-mode simulation — no real card is charged. Order advances immediately to{' '}
                      <strong>confirmed</strong>.
                    </p>
                    <div className="mt-2.5 rounded-lg border border-stone-200 bg-white px-3 py-2 font-mono text-xs text-slate-600">
                      Demo Card: 4242 &bull;&bull;&bull;&bull; &bull;&bull;&bull;&bull; 4242 | Exp: 12/28 | CVV: 789
                    </div>
                  </div>
                </label>
              )}

              {settings.enableCod && (
                <label
                  className={`flex cursor-pointer items-start gap-3.5 rounded-xl border p-4 transition-all ${
                    activePaymentMethod === 'cash_on_delivery'
                      ? 'border-brand-500 bg-brand-50/40 ring-2 ring-brand-500/20'
                      : 'border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="cash_on_delivery"
                    checked={activePaymentMethod === 'cash_on_delivery'}
                    onChange={() => setPaymentMethod('cash_on_delivery')}
                    className="mt-1 text-brand-600 focus:ring-brand-500"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Banknote className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                      <span className="text-sm font-bold text-slate-900">Cash on Delivery (COD)</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Pay in cash upon delivery. Order status starts as <strong>pending</strong>.
                    </p>
                  </div>
                </label>
              )}
            </div>
          </div>

          {/* 3. Delivery Notes */}
          <div className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
            <Textarea
              id="checkout-notes"
              label="Delivery Instructions (optional)"
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Gate code, drop-off spot, or building access notes..."
            />
          </div>
        </div>

        {/* Right Column: Order Review */}
        <div className="lg:col-span-5">
          <div className="sticky top-28 space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">Order Summary</h2>

            <div className="max-h-72 divide-y divide-stone-100 overflow-y-auto pr-1">
              {cart.items.map((item) => (
                <div key={item.itemId || item.productId} className="flex items-center gap-3 py-2.5">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
                    <SafeImage src={item.primaryImage} alt={item.name} iconSizeClass="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-slate-900">{item.name}</p>
                    {item.variantTitle && (
                      <p className="truncate text-[11px] font-medium text-brand-700">
                        {item.variantTitle}
                      </p>
                    )}
                    <p className="text-xs tabular-nums text-slate-500">
                      Qty: {item.quantity} &times; {formatMoney(item.price)}
                    </p>
                  </div>
                  <span className="font-display text-xs font-bold tabular-nums text-slate-900">
                    {formatMoney(item.lineTotal || item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2 border-t border-stone-200 pt-3 text-sm">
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
                <span>Shipping</span>
                <span className="tabular-nums">
                  {cart.shippingFee === 0 ? (
                    <strong className="font-semibold text-emerald-700">FREE</strong>
                  ) : (
                    formatMoney(cart.shippingFee)
                  )}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax ({taxPercentLabel})</span>
                <span className="font-semibold tabular-nums text-slate-900">
                  {formatMoney(cart.taxAmount)}
                </span>
              </div>
              <div className="flex justify-between border-t border-stone-200 pt-2.5 text-base">
                <span className="font-bold text-slate-900">Total Due</span>
                <span className="font-display text-xl font-extrabold tabular-nums text-slate-900">
                  {formatMoney(cart.totalAmount)}
                </span>
              </div>
            </div>

            <PromoCodeBox />

            <Button type="submit" size="lg" loading={placingOrder} className="w-full">
              Place Order &bull; {formatMoney(cart.totalAmount)}
            </Button>

            <div className="flex items-center justify-center gap-2 pt-1 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
              Live warehouse stock is locked atomically during order placement
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
