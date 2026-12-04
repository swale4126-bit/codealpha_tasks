import { Link } from 'react-router-dom';
import { ArrowLeft, ShoppingBag } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center justify-center px-4 py-14 text-center sm:py-16">
      <p className="font-display text-6xl font-extrabold text-brand-500">404</p>
      <h1 className="mt-3 font-display text-2xl font-bold text-slate-900">Page not found</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-500">
        The page you are looking for may have moved or does not exist.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          to="/"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-semibold text-white hover:bg-brand-600"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Home
        </Link>
        <Link
          to="/products"
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-stone-300 bg-white px-5 text-sm font-semibold text-slate-800 hover:bg-stone-50"
        >
          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          Browse Catalog
        </Link>
      </div>
    </div>
  );
}
