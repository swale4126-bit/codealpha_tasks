import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Check, Layers, Minus, Package, Plus, ShieldCheck, ShoppingBag, Truck } from 'lucide-react';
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
  const [selectedVariantId, setSelectedVariantId] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadProduct = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getProductByIdOrSlug(idOrSlug);
      const loadedProduct = data.product;
      setProduct(loadedProduct);
      setRelatedProducts(data.relatedProducts || []);

      const activeVariants = (loadedProduct.variants || []).filter((v) => v.isActive);
      const defaultVariant =
        activeVariants.find((v) => v.stockQuantity > 0) || activeVariants[0] || null;
      setSelectedVariantId(defaultVariant ? defaultVariant.id : null);

      setSelectedImage(
        defaultVariant?.imageUrl ||
          loadedProduct.images?.[0]?.imageUrl ||
          loadedProduct.primaryImage ||
          ''
      );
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

  useEffect(() => {
    if (!product) return undefined;
    const baseTitle = settings.storeName || 'KoraMarket';
    document.title = `${product.seoTitle || product.name} · ${baseTitle}`;
    return () => {
      document.title = baseTitle;
    };
  }, [product, settings.storeName]);

  const activeVariants = useMemo(
    () => (product?.variants || []).filter((v) => v.isActive),
    [product]
  );

  const selectedVariant = useMemo(
    () => activeVariants.find((v) => v.id === selectedVariantId) || null,
    [activeVariants, selectedVariantId]
  );

  const handleSelectVariant = (variant) => {
    if (!variant) return;
    setSelectedVariantId(variant.id);
    if (variant.imageUrl) {
      setSelectedImage(variant.imageUrl);
    }
    setQuantity((q) => {
      const maxStock = Math.max(1, variant.stockQuantity || 1);
      return Math.min(q, maxStock);
    });
  };

  const handleSelectOptionValue = (optionName, optionVal) => {
    const currentOptions = selectedVariant?.optionValues || {};
    const targetOptions = { ...currentOptions, [optionName]: optionVal };

    // Exact multi-axis match first, then closest match for that single axis
    const exactMatch = activeVariants.find((v) =>
      Object.entries(targetOptions).every(
        ([k, val]) => String(v.optionValues?.[k] || '') === String(val)
      )
    );
    const partialMatch =
      exactMatch ||
      activeVariants.find((v) => String(v.optionValues?.[optionName] || '') === String(optionVal));

    if (partialMatch) {
      handleSelectVariant(partialMatch);
    }
  };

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

  const effectivePrice = selectedVariant ? selectedVariant.price : product.price;
  const effectiveCompareAt = selectedVariant
    ? selectedVariant.compareAtPrice
    : product.compareAtPrice;
  const effectiveStock = selectedVariant ? selectedVariant.stockQuantity : product.stockQuantity;
  const effectiveLowThreshold = selectedVariant
    ? selectedVariant.lowStockThreshold
    : product.lowStockThreshold;
  const effectiveSku = selectedVariant ? selectedVariant.sku : product.sku;
  const effectiveBarcode = selectedVariant?.barcode || product.barcode;

  const discount = getDiscountPercent(effectivePrice, effectiveCompareAt);
  const outOfStock = effectiveStock <= 0;
  const lowStock = !outOfStock && effectiveStock <= effectiveLowThreshold;
  const hasFreeThreshold = Number(settings.freeShippingThreshold) > 0;

  const handleAddToCart = async () => {
    if (outOfStock || addingToCart) return;
    setAddingToCart(true);
    try {
      await addToCart(product, quantity, selectedVariant);
      openDrawer();
    } finally {
      setAddingToCart(false);
    }
  };

  const breadcrumbItems = [
    { label: 'Home', to: '/' },
    { label: 'Shop', to: '/products' },
    ...(product.category.parentName
      ? [
          {
            label: product.category.parentName,
            to: `/products?category=${product.category.parentSlug}`,
          },
        ]
      : []),
    { label: product.category.name, to: `/products?category=${product.category.slug}` },
    { label: product.name },
  ];

  const hasVariantAxes = product.variantOptions?.length > 0 && activeVariants.length > 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Breadcrumbs items={breadcrumbItems} />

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
            {product.brand && <Badge variant="neutral">{product.brand}</Badge>}
            <span className="font-mono text-xs text-slate-500">SKU: {effectiveSku}</span>
            {effectiveBarcode && (
              <span className="font-mono text-xs text-slate-400">UPC: {effectiveBarcode}</span>
            )}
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
              {formatMoney(effectivePrice)}
            </span>
            {effectiveCompareAt && effectiveCompareAt > effectivePrice && (
              <>
                <span className="text-lg text-slate-400 line-through">
                  {formatMoney(effectiveCompareAt)}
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
              <Badge variant="warning">Low Stock — Only {effectiveStock} left</Badge>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
                <Check className="h-4 w-4" aria-hidden="true" />
                In Stock ({effectiveStock} available)
              </span>
            )}
          </div>

          {/* Variant Option Selector */}
          {hasVariantAxes ? (
            <div className="mt-5 space-y-3.5 border-y border-stone-200 py-4">
              {product.variantOptions.map((opt) => (
                <div key={opt.name}>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    {opt.name}:{' '}
                    <span className="font-semibold normal-case text-slate-900">
                      {selectedVariant?.optionValues?.[opt.name] || ''}
                    </span>
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(opt.values || []).map((val) => {
                      const isChosen =
                        String(selectedVariant?.optionValues?.[opt.name] || '') === String(val);
                      const anyVariantAvailable = activeVariants.some(
                        (v) =>
                          String(v.optionValues?.[opt.name] || '') === String(val) &&
                          v.stockQuantity > 0
                      );
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => handleSelectOptionValue(opt.name, val)}
                          className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                            isChosen
                              ? 'border-brand-600 bg-brand-50 text-brand-800 ring-2 ring-brand-500/20'
                              : 'border-stone-200 bg-white text-slate-700 hover:border-stone-300'
                          } ${!anyVariantAvailable ? 'opacity-50' : ''}`}
                        >
                          {val}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : activeVariants.length > 0 ? (
            <div className="mt-5 space-y-2 border-y border-stone-200 py-4">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                <Layers className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
                Select Option
              </p>
              <div className="flex flex-wrap gap-2">
                {activeVariants.map((v) => {
                  const isChosen = selectedVariant?.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleSelectVariant(v)}
                      className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                        isChosen
                          ? 'border-brand-600 bg-brand-50 text-brand-800 ring-2 ring-brand-500/20'
                          : 'border-stone-200 bg-white text-slate-700 hover:border-stone-300'
                      } ${v.stockQuantity <= 0 ? 'opacity-50' : ''}`}
                    >
                      {v.title} · {formatMoney(v.price)}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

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
                disabled={outOfStock || quantity >= effectiveStock}
                onClick={() => setQuantity((q) => Math.min(effectiveStock, q + 1))}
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

          {/* Technical Specifications & Shipping Package Metadata */}
          {(product.specifications?.length > 0 || product.weight || product.dimensions) && (
            <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-4">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Package className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
                Specifications
              </h2>
              <dl className="mt-2.5 divide-y divide-stone-100 text-xs">
                {product.specifications?.map((spec, idx) => (
                  <div key={idx} className="flex justify-between gap-4 py-1.5">
                    <dt className="font-medium text-slate-500">{spec.name}</dt>
                    <dd className="text-right font-semibold text-slate-900">{spec.value}</dd>
                  </div>
                ))}
                {product.weight && (
                  <div className="flex justify-between gap-4 py-1.5">
                    <dt className="font-medium text-slate-500">Weight</dt>
                    <dd className="text-right font-semibold text-slate-900">
                      {product.weight} {product.weightUnit}
                    </dd>
                  </div>
                )}
                {product.dimensions &&
                  (product.dimensions.length ||
                    product.dimensions.width ||
                    product.dimensions.height) && (
                    <div className="flex justify-between gap-4 py-1.5">
                      <dt className="font-medium text-slate-500">Dimensions</dt>
                      <dd className="text-right font-semibold text-slate-900">
                        {[
                          product.dimensions.length,
                          product.dimensions.width,
                          product.dimensions.height,
                        ]
                          .filter(Boolean)
                          .join(' × ')}{' '}
                        {product.dimensions.unit || 'cm'}
                      </dd>
                    </div>
                  )}
              </dl>
            </div>
          )}

          {/* Product Details & Configurable Store Policy Summary */}
          <div className="mt-5 space-y-2.5 rounded-2xl border border-stone-200 bg-stone-50 p-4 text-xs text-slate-600">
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
