import { Link } from 'react-router-dom';
import { Layers, ShoppingBag } from 'lucide-react';
import Badge from '../common/Badge.jsx';
import SafeImage from '../common/SafeImage.jsx';
import StarRating from '../common/StarRating.jsx';
import { getDiscountPercent } from '../../utils/formatters.js';
import useCart from '../../hooks/useCart.js';
import useSettings from '../../hooks/useSettings.js';

export default function ProductCard({ product, onQuickAdd }) {
  const { addToCart } = useCart();
  const { formatMoney } = useSettings();
  const discount = getDiscountPercent(product.price, product.compareAtPrice);
  const outOfStock = product.stockQuantity <= 0;
  const lowStock = !outOfStock && product.stockQuantity <= product.lowStockThreshold;
  const hasVariants = Boolean(product.hasVariants && product.variantCount > 0);

  const handleAdd = (e) => {
    e.preventDefault();
    if (outOfStock || hasVariants) return;
    if (onQuickAdd) {
      onQuickAdd(product);
    } else {
      addToCart(product, 1);
    }
  };

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white transition-all hover:border-stone-300 hover:shadow-md">
      <Link
        to={`/products/${product.slug}`}
        className="relative block aspect-[4/3] overflow-hidden bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500"
      >
        <SafeImage
          src={product.primaryImage}
          alt={product.name}
          iconSizeClass="h-10 w-10"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />

        {(discount > 0 || outOfStock || lowStock) && (
          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
            {discount > 0 && <Badge variant="brand">Save {discount}%</Badge>}
            {outOfStock && <Badge variant="danger">Out of Stock</Badge>}
            {lowStock && <Badge variant="warning">Only {product.stockQuantity} left</Badge>}
          </div>
        )}

        {hasVariants && !outOfStock && (
          <div className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-xs">
            <Layers className="h-3 w-3 text-brand-600" aria-hidden="true" />
            {product.variantCount} options
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2">
          <Link
            to={`/products?category=${product.category.slug}`}
            className="w-fit truncate text-xs font-semibold uppercase tracking-wider text-brand-600 hover:underline"
          >
            {product.category.name}
          </Link>
          {product.brand && (
            <span className="truncate text-[11px] font-medium text-slate-400">
              {product.brand}
            </span>
          )}
        </div>

        <Link to={`/products/${product.slug}`} className="mt-1.5">
          <h3 className="line-clamp-2 min-h-[2.625rem] text-base font-bold leading-snug text-slate-900 group-hover:text-brand-600">
            {product.name}
          </h3>
        </Link>

        {product.shortDescription && (
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
            {product.shortDescription}
          </p>
        )}

        <div className="mt-2.5">
          <StarRating
            rating={product.averageRating}
            showValue={product.reviewCount > 0}
            count={product.reviewCount}
          />
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-stone-100 pt-3.5">
          <div className="flex flex-wrap items-baseline gap-1.5 tabular-nums">
            <span className="font-display text-lg font-bold text-slate-900">
              {hasVariants ? `From ${formatMoney(product.price)}` : formatMoney(product.price)}
            </span>
            {product.compareAtPrice && product.compareAtPrice > product.price && (
              <span className="text-xs text-slate-400 line-through">
                {formatMoney(product.compareAtPrice)}
              </span>
            )}
          </div>

          {hasVariants && !outOfStock ? (
            <Link
              to={`/products/${product.slug}`}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
            >
              Options
            </Link>
          ) : (
            <button
              type="button"
              disabled={outOfStock}
              onClick={handleAdd}
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-brand-500 px-3 text-xs font-semibold text-white transition-colors hover:bg-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-slate-500"
            >
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              {outOfStock ? 'Sold Out' : 'Add'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
