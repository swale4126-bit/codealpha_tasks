import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Check, Minus, Plus, ShieldCheck, ShoppingBag, Truck } from 'lucide-react';
import { getProductByIdOrSlug } from '../../services/productService.js';
import useCart from '../../hooks/useCart.js';
import useSettings from '../../hooks/useSettings.js';
import { extractApiError, getDiscountPercent } from '../../utils/formatters.js';
import Badge from '../../components/common/Badge.jsx';
import Breadcrumbs from '../../components/common/Breadcrumbs.jsx';
import Button from '../../components/common/Button.jsx';
import SafeImage from '../../components/common/SafeImage.jsx';
import StarRating from '../../components/common/StarRating.jsx';
import { ErrorState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';
import ProductCard from '../../components/products/ProductCard.jsx';
import ReviewSection from '../../components/products/ReviewSection.jsx';

export default function ProductDetailPage() {
  const { idOrSlug } = useParams();
  const { addToCart, openDrawer } = useCart();
  const { settings, formatMoney } = useSettings();
  const [addingToCart, setAddingToCart] = useState(false);

  const [product, setProduct] = useState(null);
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [selectedImage, setSelectedImage] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadProduct = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getProductByIdOrSlug(idOrSlug);
      setProduct(data.product);
      setRelatedProducts(data.relatedProducts || []);
      setSelectedImage(data.product.images?.[0]?.imageUrl || data.product.primaryImage || '');
      setQuantity(1);
    } catch (err) {
      setError(extractApiError(err, 'Product not found.'));
    } finally {
      setLoading(false);
    }
  }, [idOrSlug]);

  useEffect(() => {
    loadProduct();
  }, [loadProduct]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <LoadingSpinner label="Loading product details..." />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
        <ErrorState title="Product unavailable" message={error} onRetry={loadProduct} />
      </div>
    );
  }

  const discount = getDiscountPercent(product.price, product.compareAtPrice);
  const outOfStock = product.stockQuantity <= 0;
  const lowStock = !outOfStock && product.stockQuantity <= product.lowStockThreshold;
  const hasFreeThreshold = Number(settings.freeShippingThreshold) > 0;

  const handleAddToCart = async () => {
    if (outOfStock || addingToCart) return;
    setAddingToCart(true);
    try {
      await addToCart(product, quantity);
      openDrawer();
    } finally {
      setAddingToCart(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: 'Shop', to: '/products' },
          { label: product.category.name, to: `/products?category=${product.category.slug}` },
          { label: product.name },
        ]}
      />

      {/* Main Split Section */}
      <div className="mt-5 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Image Gallery */}
        <div className="space-y-3 lg:col-span-6">
          <div className="aspect-[4/3] overflow-hidden rounded-2xl border border-stone-200 bg-white">
            <SafeImage
              src={selectedImage}
              alt={product.name}
              loading="eager"
              iconSizeClass="h-14 w-14"
              className="h-full w-full object-cover"
            />
          </div>

          {product.images?.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {product.images.map((img) => {
                const isSelected = img.imageUrl === selectedImage;
                return (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setSelectedImage(img.imageUrl)}
                    className={`h-20 w-24 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                      isSelected
                        ? 'border-brand-500 ring-2 ring-brand-500/20'
                        : 'border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    <SafeImage
                      src={img.imageUrl}
                      alt={img.altText || product.name}
                      iconSizeClass="h-5 w-5"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Product Info */}
        <div className="lg:col-span-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="brand">{product.category.name}</Badge>
            <span className="font-mono text-xs text-slate-500">SKU: {product.sku}</span>
          </div>

          <h1 className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            {product.name}
          </h1>

          <div className="mt-2.5 flex items-center gap-3">
            <StarRating
              rating={product.averageRating}
              size="md"
              showValue={product.reviewCount > 0}
              count={product.reviewCount}
            />
          </div>

          <div className="mt-4 flex flex-wrap items-baseline gap-3 tabular-nums">
            <span className="font-display text-3xl font-extrabold text-slate-900">
              {formatMoney(product.price)}
            </span>
            {product.compareAtPrice && product.compareAtPrice > product.price && (
              <>
                <span className="text-lg text-slate-400 line-through">
                  {formatMoney(product.compareAtPrice)}
                </span>
                <Badge variant="success">Save {discount}%</Badge>
              </>
            )}
          </div>

          {/* Stock Indicator */}
          <div className="mt-3">
            {outOfStock ? (
              <Badge variant="danger">Currently Out of Stock</Badge>
            ) : lowStock ? (
              <Badge variant="warning">Low Stock — Only {product.stockQuantity} left</Badge>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
                <Check className="h-4 w-4" aria-hidden="true" />
                In Stock ({product.stockQuantity} available)
              </span>
            )}
          </div>

          <p className="mt-4 text-sm leading-relaxed text-slate-600">{product.description}</p>

          {/* Quantity + Add to Cart */}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div className="inline-flex h-11 items-center rounded-xl border border-stone-300 bg-white">
              <button
                type="button"
                disabled={outOfStock || quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="flex h-full w-10 cursor-pointer items-center justify-center rounded-l-xl text-slate-600 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-10 text-center text-sm font-bold tabular-nums text-slate-900">
                {quantity}
              </span>
              <button
                type="button"
                disabled={outOfStock || quantity >= product.stockQuantity}
                onClick={() => setQuantity((q) => Math.min(product.stockQuantity, q + 1))}
                aria-label="Increase quantity"
                className="flex h-full w-10 cursor-pointer items-center justify-center rounded-r-xl text-slate-600 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <Button
              size="lg"
              disabled={outOfStock}
              loading={addingToCart}
              onClick={handleAddToCart}
              className="h-11 flex-1 sm:min-w-52 sm:flex-none"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              {outOfStock ? 'Out of Stock' : 'Add to Cart'}
            </Button>
          </div>

          {/* Product Details & Configurable Store Policy Summary */}
          <div className="mt-6 space-y-2.5 rounded-2xl border border-stone-200 bg-stone-50 p-4 text-xs text-slate-600">
            <div className="flex items-start gap-2.5">
              <Truck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
              <span>
                {hasFreeThreshold
                  ? `Free standard shipping over ${formatMoney(settings.freeShippingThreshold)} (${formatMoney(settings.standardShippingFee)} flat rate below threshold).`
                  : `Standard shipping rate: ${formatMoney(settings.standardShippingFee)}.`}
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
              <span>{settings.cancellationPolicy}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Reviews */}
      <ReviewSection productId={product.id} onReviewChanged={loadProduct} />

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-10 border-t border-stone-200 pt-8 pb-4">
          <h2 className="font-display text-2xl font-bold text-slate-900">
            More in {product.category.name}
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {relatedProducts.map((rel) => (
              <ProductCard key={rel.id} product={rel} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
