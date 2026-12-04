import { useState } from 'react';
import { Tag, X } from 'lucide-react';
import useCart from '../../hooks/useCart.js';
import Button from '../common/Button.jsx';

export default function PromoCodeBox() {
  const { cart, applyCoupon, removeCoupon } = useCart();
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleApply = async (e) => {
    e.preventDefault();
    const cleaned = code.trim();
    if (!cleaned) return;
    setSubmitting(true);
    try {
      const ok = await applyCoupon(cleaned);
      if (ok) setCode('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async () => {
    setSubmitting(true);
    try {
      await removeCoupon();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-2 border-t border-stone-100 pt-3">
      {cart.coupon ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <Tag className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate font-mono text-xs font-bold text-emerald-900">
                {cart.coupon.code}
              </p>
              {cart.coupon.description && (
                <p className="truncate text-[11px] text-emerald-700">{cart.coupon.description}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={handleRemove}
            aria-label="Remove promo code"
            className="cursor-pointer rounded-md p-1 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-900 disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleApply(e);
              }
            }}
            placeholder="Promo code (e.g. WELCOME10)"
            aria-label="Promo code"
            className="h-9 min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3 font-mono text-xs uppercase text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={submitting}
            disabled={!code.trim()}
            onClick={handleApply}
          >
            Apply
          </Button>
        </div>
      )}

      {cart.couponMessage && (
        <p className="text-[11px] font-medium text-amber-700">{cart.couponMessage}</p>
      )}
    </div>
  );
}
