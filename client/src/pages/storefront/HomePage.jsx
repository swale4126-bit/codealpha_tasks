import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { getCategories } from '../../services/categoryService.js';
import { getProducts } from '../../services/productService.js';
import useSettings from '../../hooks/useSettings.js';
import { extractApiError } from '../../utils/formatters.js';
import SafeImage from '../../components/common/SafeImage.jsx';
import ProductCard from '../../components/products/ProductCard.jsx';
import ProductSkeleton from '../../components/products/ProductSkeleton.jsx';
import { ErrorState } from '../../components/common/StateBlocks.jsx';

const HERO_SPOTLIGHT_DEFAULTS = [
  {
    id: 1,
    slug: 'korasound-anc-wireless-headphones',
    name: 'KoraSound ANC Wireless Headphones',
    categoryName: 'Electronics & Audio',
    price: 189.99,
    primaryImage:
      'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80',
  },
  {
    id: 3,
    slug: 'tactilepro-75-mechanical-keyboard',
    name: 'TactilePro 75% Mechanical Keyboard',
    categoryName: 'Workspace & Tech',
    price: 145.0,
    primaryImage:
      'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=80',
  },
];

export default function HomePage() {
  const { settings, formatMoney, taxPercentLabel } = useSettings();
  const [categories, setCategories] = useState([]);
  const [featuredProducts, setFeaturedProducts] = useState([]);
  const [newestProducts, setNewestProducts] = useState([]);
  const [topRatedProducts, setTopRatedProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchHomeData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [catList, featuredRes, newestRes, topRatedRes] = await Promise.all([
        getCategories(),
        getProducts({ featured: true, limit: 6 }),
        getProducts({ sort: 'newest', limit: 4 }),
        getProducts({ sort: 'rating_desc', limit: 4 }),
      ]);
      setCategories(catList);
      setFeaturedProducts(featuredRes.products);
      setNewestProducts(newestRes.products);
      setTopRatedProducts(topRatedRes.products);
    } catch (err) {
      setError(extractApiError(err, 'Could not load storefront data.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHomeData();
  }, []);

  const heroSpotlight =
    featuredProducts.length >= 2
      ? featuredProducts.slice(0, 2).map((p) => ({
          id: p.id,
          slug: p.slug,
          name: p.name,
          categoryName: p.category?.name || 'Featured',
          price: p.price,
          primaryImage: p.primaryImage,
        }))
      : HERO_SPOTLIGHT_DEFAULTS;

  return (
    <div>
      {/* Hero Section */}
      <section className="border-b border-stone-200 bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:py-12">
          {/* Left Copy & CTAs */}
          <div className="lg:col-span-6">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Curated Everyday Essentials
            </span>

            <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-[2.75rem] lg:leading-[1.12]">
              {settings.storeTagline}
            </h1>

            <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-600">
              {settings.storeDescription}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to="/products"
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-500 px-6 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
              >
                Explore Catalog
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/products?featured=true"
                className="inline-flex h-11 items-center rounded-xl border border-stone-300 bg-white px-5 text-sm font-semibold text-slate-800 transition-colors hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
              >
                Featured Picks
              </Link>
            </div>

            {/* Compact Catalog & Store Policy Highlights */}
            <dl className="mt-7 grid max-w-lg grid-cols-3 gap-4 border-t border-stone-200 pt-5">
              <div>
                <dt className="text-xs font-medium text-slate-500">Departments</dt>
                <dd className="mt-0.5 font-display text-base font-bold tabular-nums text-slate-900">
                  {categories.length || 6} Curated
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Free Shipping</dt>
                <dd className="mt-0.5 font-display text-base font-bold tabular-nums text-slate-900">
                  {Number(settings.freeShippingThreshold) > 0
                    ? `${formatMoney(settings.freeShippingThreshold)}+`
                    : Number(settings.standardShippingFee) === 0
                      ? 'Always Free'
                      : formatMoney(settings.standardShippingFee)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Availability</dt>
                <dd className="mt-0.5 font-display text-base font-bold text-slate-900">
                  Live Stock
                </dd>
              </div>
            </dl>
          </div>

          {/* Right Product Spotlight Cards (Aligned, No Stagger Void) */}
          <div className="lg:col-span-6">
            <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
              {heroSpotlight.map((item) => (
                <Link
                  key={item.id}
                  to={`/products/${item.slug}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs transition-all hover:border-stone-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <div className="aspect-square w-full overflow-hidden bg-stone-100">
                    <SafeImage
                      src={item.primaryImage}
                      alt={item.name}
                      loading="eager"
                      iconSizeClass="h-10 w-10"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-3 sm:p-3.5">
                    <div>
                      <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-brand-600">
                        {item.categoryName}
                      </p>
                      <h2 className="mt-0.5 line-clamp-1 text-sm font-bold text-slate-900 group-hover:text-brand-600">
                        {item.name}
                      </h2>
                    </div>
                    <p className="mt-1.5 font-display text-sm font-bold tabular-nums text-slate-900">
                      {formatMoney(item.price)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Shopping Benefits */}
      <section className="border-b border-stone-200 bg-stone-50" aria-label="Shopping benefits">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 py-6 sm:px-6 md:grid-cols-3 lg:px-8">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Truck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {Number(settings.freeShippingThreshold) > 0
                  ? `Free Shipping Over ${formatMoney(settings.freeShippingThreshold)}`
                  : 'Transparent Shipping'}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                {Number(settings.freeShippingThreshold) > 0
                  ? `${formatMoney(settings.standardShippingFee)} flat-rate shipping under ${formatMoney(settings.freeShippingThreshold)}, automatically waived above threshold.`
                  : `${formatMoney(settings.standardShippingFee)} standard shipping with live order tracking.`}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Flexible Checkout Modes</h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                Enabled payment options:{' '}
                {[
                  settings.enableCod && 'Cash on Delivery',
                  settings.enableSimulatedCard && 'Simulated Demo Card',
                ]
                  .filter(Boolean)
                  .join(' & ')}
                —no real card charges are processed.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <MessageSquareText className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Customer Ratings &amp; Reviews</h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                Read 1–5 star ratings and community feedback from signed-in shoppers across departments.
              </p>
            </div>
          </div>
        </div>
      </section>

      {error ? (
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <ErrorState message={error} onRetry={fetchHomeData} />
        </div>
      ) : (
        <>
          {/* Shop by Department */}
          <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                  Shop by Department
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Explore all {categories.length || 6} curated collections.
                </p>
              </div>
              <Link
                to="/products"
                className="text-sm font-semibold text-brand-600 hover:text-brand-700"
              >
                View all &rarr;
              </Link>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {loading
                ? Array.from({ length: 6 }, (_, i) => (
                    <div
                      key={i}
                      className="h-28 animate-pulse rounded-2xl border border-stone-200 bg-white"
                    />
                  ))
                : categories.map((cat) => (
                    <Link
                      key={cat.id}
                      to={`/products?category=${cat.slug}`}
                      className="group flex items-center gap-4 overflow-hidden rounded-2xl border border-stone-200 bg-white p-3.5 transition-all hover:border-brand-500/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:p-4"
                    >
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-stone-100">
                        <SafeImage
                          src={cat.imageUrl}
                          alt={cat.name}
                          iconSizeClass="h-7 w-7"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-base font-bold text-slate-900 group-hover:text-brand-600">
                          {cat.name}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                          {cat.description}
                        </p>
                        <p className="mt-1.5 text-xs font-semibold tabular-nums text-brand-600">
                          {cat.productCount} {cat.productCount === 1 ? 'item' : 'items'}
                        </p>
                      </div>
                    </Link>
                  ))}
            </div>
          </section>

          {/* Featured Products */}
          <section className="mx-auto max-w-7xl px-4 pb-10 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                  Featured Products
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Handpicked flagship hardware and everyday gear from our active catalog.
                </p>
              </div>
              <Link
                to="/products?featured=true"
                className="text-sm font-semibold text-brand-600 hover:text-brand-700"
              >
                View featured &rarr;
              </Link>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {loading
                ? Array.from({ length: 6 }, (_, i) => <ProductSkeleton key={i} />)
                : featuredProducts.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
            </div>
          </section>

          {/* Storefront Shipping Callout */}
          <section className="mx-auto max-w-7xl px-4 pb-10 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 rounded-2xl bg-brand-700 px-6 py-6 text-white sm:flex-row sm:items-center sm:px-8">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-100">
                  Store Pricing &amp; Shipping Policy
                </p>
                <h2 className="mt-1 font-display text-xl font-bold sm:text-2xl">
                  {Number(settings.freeShippingThreshold) > 0
                    ? `Orders over ${formatMoney(settings.freeShippingThreshold)} ship free with live tracking.`
                    : `Shop curated essentials with live order status tracking.`}
                </h2>
                <p className="mt-1 text-sm text-brand-50/90">
                  Your cart calculates shipping ({formatMoney(settings.standardShippingFee)} standard) and {taxPercentLabel} estimated tax automatically before checkout.
                </p>
              </div>
              <Link
                to="/products?inStock=true"
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-700"
              >
                Shop In-Stock
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </section>

          {/* New Arrivals */}
          <section className="mx-auto max-w-7xl px-4 pb-10 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                  New Arrivals
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Latest additions ready for immediate dispatch.
                </p>
              </div>
              <Link
                to="/products?sort=newest"
                className="text-sm font-semibold text-brand-600 hover:text-brand-700"
              >
                Explore newest &rarr;
              </Link>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {loading
                ? Array.from({ length: 4 }, (_, i) => <ProductSkeleton key={i} />)
                : newestProducts.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
            </div>
          </section>

          {/* Top Rated by Shoppers */}
          <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                  Top Rated by Shoppers
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Products with the highest customer review ratings across all categories.
                </p>
              </div>
              <Link
                to="/products?sort=rating_desc"
                className="text-sm font-semibold text-brand-600 hover:text-brand-700"
              >
                Browse top rated &rarr;
              </Link>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {loading
                ? Array.from({ length: 4 }, (_, i) => <ProductSkeleton key={i} />)
                : topRatedProducts.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
