import { Link } from 'react-router-dom';
import { Minus, Plus, Trash2 } from 'lucide-react';
import useSettings from '../../hooks/useSettings.js';
import SafeImage from '../common/SafeImage.jsx';

export default function CartItemRow({ item, onUpdateQuantity, onRemove, compact = false }) {
  const { formatMoney } = useSettings();

  return (
    <div
      className={`flex items-center gap-3.5 ${
        compact ? 'py-3' : 'border-b border-stone-200 py-4 last:border-b-0'
      }`}
    >
      <Link
        to={`/products/${item.slug}`}
        className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-stone-200 bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        <SafeImage src={item.primaryImage} alt={item.name} iconSizeClass="h-6 w-6" />
      </Link>

      <div className="min-w-0 flex-1">
        <Link
          to={`/products/${item.slug}`}
          className="line-clamp-1 text-sm font-bold text-slate-900 hover:text-brand-600"
        >
          {item.name}
        </Link>
        {item.variantTitle && (
          <p className="mt-0.5 text-xs font-medium text-brand-700">{item.variantTitle}</p>
        )}
        <p className="mt-0.5 text-xs tabular-nums text-slate-500">
          {formatMoney(item.price)} each
        </p>

        <div className="mt-2 flex items-center gap-3">
          <div className="inline-flex h-8 items-center rounded-lg border border-stone-200 bg-white">
            <button
              type="button"
              disabled={item.quantity <= 1}
              onClick={() => onUpdateQuantity(item, item.quantity - 1)}
              aria-label="Decrease quantity"
              className="flex h-full w-7 cursor-pointer items-center justify-center rounded-l-lg text-slate-600 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="w-7 text-center text-xs font-bold tabular-nums text-slate-900">
              {item.quantity}
            </span>
            <button
              type="button"
              disabled={item.stockQuantity && item.quantity >= item.stockQuantity}
              onClick={() => onUpdateQuantity(item, item.quantity + 1)}
              aria-label="Increase quantity"
              className="flex h-full w-7 cursor-pointer items-center justify-center rounded-r-lg text-slate-600 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onRemove(item)}
            aria-label={`Remove ${item.name} from cart`}
            className="cursor-pointer rounded-lg p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="text-right">
        <span className="font-display text-sm font-bold tabular-nums text-slate-900">
          {formatMoney(item.lineTotal || item.price * item.quantity)}
        </span>
      </div>
    </div>
  );
}
