import { Link, Outlet } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import useSettings from '../hooks/useSettings.js';

export default function AuthLayout() {
  const { settings } = useSettings();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-stone-50 px-4 py-8 sm:py-10">
      <Link
        to="/"
        className="mb-6 flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        {settings.logoUrl ? (
          <img
            src={settings.logoUrl}
            alt={settings.storeName}
            className="h-10 w-10 rounded-xl object-cover"
          />
        ) : (
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500 text-white shadow-xs">
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
        <span className="font-display text-2xl font-bold tracking-tight text-slate-900">
          {settings.storeName}
        </span>
      </Link>
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-7">
        <Outlet />
      </div>
      <p className="mt-5 text-xs text-slate-500">
        <Link to="/" className="font-medium text-brand-600 hover:underline">
          &larr; Return to {settings.storeName} Storefront
        </Link>
      </p>
    </div>
  );
}
