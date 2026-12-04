import { Link } from 'react-router-dom';
import { ShieldCheck, ShoppingBag } from 'lucide-react';
import useSettings from '../../hooks/useSettings.js';

export default function Footer() {
  const { settings, formatMoney, taxPercentLabel } = useSettings();
  const hasFreeThreshold = Number(settings.freeShippingThreshold) > 0;

  return (
    <footer className="border-t border-stone-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-12">
          <div className="sm:col-span-2 lg:col-span-5">
            <Link to="/" className="inline-flex items-center gap-2.5">
              {settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={settings.storeName}
                  className="h-9 w-9 rounded-xl object-cover"
                />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white">
                  <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                </div>
              )}
              <span className="font-display text-xl font-bold tracking-tight text-slate-900">
                {settings.storeName}
              </span>
            </Link>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600">
              {settings.storeDescription}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              {settings.supportEmail} &middot; {settings.supportPhone}
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-slate-600">
              <ShieldCheck className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
              <span>
                {[
                  settings.enableCod && 'Cash on Delivery',
                  settings.enableSimulatedCard && 'Simulated Test Card',
                ]
                  .filter(Boolean)
                  .join(' & ')}
              </span>
            </div>
          </div>

          <div className="lg:col-span-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Departments</h3>
            <ul className="mt-3 grid grid-cols-1 gap-2 text-sm text-slate-600">
              <li>
                <Link to="/products" className="hover:text-brand-600">
                  All Products
                </Link>
              </li>
              <li>
                <Link to="/products?category=electronics-audio" className="hover:text-brand-600">
                  Electronics &amp; Audio
                </Link>
              </li>
              <li>
                <Link to="/products?category=workspace-tech" className="hover:text-brand-600">
                  Workspace &amp; Tech
                </Link>
              </li>
              <li>
                <Link to="/products?category=home-living" className="hover:text-brand-600">
                  Home &amp; Living
                </Link>
              </li>
              <li>
                <Link to="/products?category=kitchen-coffee" className="hover:text-brand-600">
                  Kitchen &amp; Coffee
                </Link>
              </li>
              <li>
                <Link to="/products?category=fashion-accessories" className="hover:text-brand-600">
                  Fashion &amp; Accessories
                </Link>
              </li>
              <li>
                <Link to="/products?category=fitness-wellness" className="hover:text-brand-600">
                  Fitness &amp; Wellness
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Account</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <Link to="/profile" className="hover:text-brand-600">
                  Profile &amp; Addresses
                </Link>
              </li>
              <li>
                <Link to="/orders" className="hover:text-brand-600">
                  Order History
                </Link>
              </li>
              <li>
                <Link to="/cart" className="hover:text-brand-600">
                  Shopping Cart
                </Link>
              </li>
              <li>
                <Link to="/checkout" className="hover:text-brand-600">
                  Checkout
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-brand-600">
                  Sign In
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Store Rules
            </h3>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
              {hasFreeThreshold && (
                <li>Free Shipping: {formatMoney(settings.freeShippingThreshold)}+</li>
              )}
              <li>
                Standard Shipping:{' '}
                {Number(settings.standardShippingFee) === 0
                  ? 'Free'
                  : formatMoney(settings.standardShippingFee)}
              </li>
              <li>Configured Tax: {taxPercentLabel}</li>
              <li>Currency: {settings.currencyCode}</li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-stone-200 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>
            &copy; {new Date().getFullYear()} {settings.storeName}. Full-Stack Retail Storefront.
          </p>
          <p>React 19 &middot; Express 5 &middot; PostgreSQL 16</p>
        </div>
      </div>
    </footer>
  );
}
