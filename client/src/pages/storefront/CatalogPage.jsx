import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import useDebounce from '../../hooks/useDebounce.js';
import useSettings from '../../hooks/useSettings.js';
import { getCategories } from '../../services/categoryService.js';
import { getCatalogBrands, getProducts } from '../../services/productService.js';
import { extractApiError } from '../../utils/formatters.js';
import Breadcrumbs from '../../components/common/Breadcrumbs.jsx';
import Button from '../../components/common/Button.jsx';
import { Input, Select } from '../../components/common/FormField.jsx';
import Pagination from '../../components/common/Pagination.jsx';
import ProductCard from '../../components/products/ProductCard.jsx';
import ProductSkeleton from '../../components/products/ProductSkeleton.jsx';
import { EmptyState, ErrorState } from '../../components/common/StateBlocks.jsx';

export default function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { settings } = useSettings();

  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 9, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const initialSearch = searchParams.get('search') || '';
  const [searchInput, setSearchInput] = useState(initialSearch);
  const debouncedSearch = useDebounce(searchInput, 350);

  const category = searchParams.get('category') || '';
  const brand = searchParams.get('brand') || '';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const minRating = searchParams.get('minRating') || '';
  const inStock = searchParams.get('inStock') === 'true';
  const featured = searchParams.get('featured') === 'true';
  const sort = searchParams.get('sort') || 'newest';
  const page = Math.max(Number(searchParams.get('page')) || 1, 1);

  useEffect(() => {
    setSearchInput(searchParams.get('search') || '');
  }, [searchParams]);

  const updateParam = useCallback(
    (updates, resetPage = true) => {
      const next = new URLSearchParams(searchParams);
      Object.entries(updates).forEach(([key, value]) => {
        if (value === '' || value === false || value === null || value === undefined) {
          next.delete(key);
        } else {
          next.set(key, String(value));
        }
      });
      if (resetPage) {
        next.delete('page');
      }
      setSearchParams(next);
    },
    [searchParams, setSearchParams]
  );

  // Sync debounced search input into URL query string
  useEffect(() => {
    const urlSearch = searchParams.get('search') || '';
    if (debouncedSearch !== urlSearch) {
      updateParam({ search: debouncedSearch });
    }
  }, [debouncedSearch, searchParams, updateParam]);

  useEffect(() => {
    getCategories()
      .then(setCategories)
      .catch(() => {});
    getCatalogBrands()
      .then(setBrands)
      .catch(() => {});
  }, []);

  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getProducts({
        search: searchParams.get('search') || undefined,
        category: category || undefined,
        brand: brand || undefined,
        minPrice: minPrice || undefined,
        maxPrice: maxPrice || undefined,
        minRating: minRating || undefined,
        inStock: inStock ? 'true' : undefined,
        featured: featured ? 'true' : undefined,
        sort,
        page,
        limit: 9,
      });
      setProducts(result.products);
      setMeta(result.meta);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load catalog products.'));
    } finally {
      setLoading(false);
    }
  }, [searchParams, category, brand, minPrice, maxPrice, minRating, inStock, featured, sort, page]);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  const activeCategoryObj = categories.find((c) => c.slug === category);
  const urlSearch = searchParams.get('search') || '';
  const hasActiveFilters = Boolean(
    urlSearch || category || brand || minPrice || maxPrice || minRating || inStock || featured
  );

  const clearAllFilters = () => {
    setSearchInput('');
    setSearchParams({});
  };

  const pageTitle = activeCategoryObj
    ? activeCategoryObj.name
    : featured
      ? 'Featured Products'
      : 'Shop Catalog';

  const activeChips = [
    urlSearch
      ? {
          key: 'search',
          label: `Search: "${urlSearch}"`,
          onClear: () => {
            setSearchInput('');
            updateParam({ search: '' });
          },
        }
      : null,
    category
      ? {
          key: 'category',
          label: `Dept: ${activeCategoryObj?.name || category}`,
          onClear: () => updateParam({ category: '' }),
        }
      : null,
    brand
      ? {
          key: 'brand',
          label: `Brand: ${brand}`,
          onClear: () => updateParam({ brand: '' }),
        }
      : null,
    minPrice
      ? {
          key: 'minPrice',
          label: `Min: ${minPrice}`,
          onClear: () => updateParam({ minPrice: '' }),
        }
      : null,
    maxPrice
      ? {
          key: 'maxPrice',
          label: `Max: ${maxPrice}`,
          onClear: () => updateParam({ maxPrice: '' }),
        }
      : null,
    minRating
      ? {
          key: 'minRating',
          label: `${minRating}+ Stars`,
          onClear: () => updateParam({ minRating: '' }),
        }
      : null,
    inStock
      ? {
          key: 'inStock',
          label: 'In Stock Only',
          onClear: () => updateParam({ inStock: false }),
        }
      : null,
    featured
      ? {
          key: 'featured',
          label: 'Featured Only',
          onClear: () => updateParam({ featured: false }),
        }
      : null,
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          activeCategoryObj
            ? { label: 'Shop', to: '/products' }
            : { label: featured ? 'Featured' : 'Shop' },
          ...(activeCategoryObj ? [{ label: activeCategoryObj.name }] : []),
        ]}
      />

      {/* Header Row */}
      <div className="mt-4 flex flex-col gap-4 border-b border-stone-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            {pageTitle}
          </h1>
          <p className="mt-1 text-sm tabular-nums text-slate-600">
            {loading
              ? 'Loading products...'
              : `Showing ${products.length} of ${meta.total} available ${meta.total === 1 ? 'product' : 'products'}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            {mobileFiltersOpen ? 'Hide Filters' : 'Filters'}
            {activeChips.length > 0 && (
              <span className="rounded-full bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold text-brand-700">
                {activeChips.length}
              </span>
            )}
          </Button>

          <div className="flex items-center gap-2">
            <label htmlFor="catalog-sort" className="text-xs font-semibold text-slate-600">
              Sort by
            </label>
            <Select
              id="catalog-sort"
              value={sort}
              onChange={(e) => updateParam({ sort: e.target.value })}
              selectClassName="h-9 text-xs font-medium"
            >
              <option value="newest">Newest Arrivals</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating_desc">Highest Rated</option>
            </Select>
          </div>
        </div>
      </div>

      {/* Active Filter Chips */}
      {activeChips.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onClear}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-100"
            >
              <span>{chip.label}</span>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ))}
          <button
            type="button"
            onClick={clearAllFilters}
            className="cursor-pointer px-2 py-1 text-xs font-semibold text-slate-500 hover:text-slate-900"
          >
            Clear all
          </button>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Sidebar Filters */}
        <aside
          className={`space-y-5 lg:col-span-3 ${mobileFiltersOpen ? 'block' : 'hidden lg:block'}`}
        >
          <div className="space-y-5 rounded-2xl border border-stone-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Filter Products</h2>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="cursor-pointer text-xs font-semibold text-brand-600 hover:underline"
                >
                  Clear all
                </button>
              )}
            </div>

            {/* Search */}
            <Input
              id="filter-search"
              label="Keyword, SKU or Brand"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search catalog..."
              leftIcon={<Search className="h-4 w-4" />}
              rightElement={
                searchInput ? (
                  <button
                    type="button"
                    onClick={() => setSearchInput('')}
                    aria-label="Clear search"
                    className="cursor-pointer rounded p-0.5 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null
              }
            />

            {/* Categories */}
            <div>
              <p className="text-xs font-semibold text-slate-700">Department</p>
              <div className="mt-2 space-y-1">
                <button
                  type="button"
                  onClick={() => updateParam({ category: '' })}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors ${
                    !category
                      ? 'bg-brand-50 font-semibold text-brand-700'
                      : 'text-slate-600 hover:bg-stone-100'
                  }`}
                >
                  <span>All Departments</span>
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => updateParam({ category: cat.slug })}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-lg py-1.5 pr-2.5 text-left text-sm transition-colors ${
                      cat.parentId ? 'pl-5' : 'pl-2.5'
                    } ${
                      category === cat.slug
                        ? 'bg-brand-50 font-semibold text-brand-700'
                        : 'text-slate-600 hover:bg-stone-100'
                    }`}
                  >
                    <span className="truncate">
                      {cat.parentId ? `— ${cat.name}` : cat.name}
                    </span>
                    <span className="text-xs tabular-nums text-slate-400">{cat.productCount}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Brand Filter */}
            {brands.length > 0 && (
              <Select
                id="filter-brand"
                label="Brand"
                value={brand}
                onChange={(e) => updateParam({ brand: e.target.value })}
              >
                <option value="">All Brands</option>
                {brands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </Select>
            )}

            {/* Price Range */}
            <div>
              <p className="text-xs font-semibold text-slate-700">
                Price Range ({settings.currencyCode})
              </p>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <Input
                  type="number"
                  min={0}
                  placeholder="Min"
                  aria-label="Minimum price"
                  value={minPrice}
                  onChange={(e) => updateParam({ minPrice: e.target.value })}
                />
                <Input
                  type="number"
                  min={0}
                  placeholder="Max"
                  aria-label="Maximum price"
                  value={maxPrice}
                  onChange={(e) => updateParam({ maxPrice: e.target.value })}
                />
              </div>
            </div>

            {/* Minimum Rating */}
            <Select
              id="filter-rating"
              label="Minimum Rating"
              value={minRating}
              onChange={(e) => updateParam({ minRating: e.target.value })}
            >
              <option value="">Any rating</option>
              <option value="4">4+ stars</option>
              <option value="4.5">4.5+ stars</option>
            </Select>

            {/* Toggles */}
            <div className="space-y-2.5 border-t border-stone-100 pt-4">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={inStock}
                  onChange={(e) => updateParam({ inStock: e.target.checked })}
                  className="h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
                />
                In stock only
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => updateParam({ featured: e.target.checked })}
                  className="h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
                />
                Featured picks only
              </label>
            </div>
          </div>
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-9">
          {error ? (
            <ErrorState message={error} onRetry={fetchCatalog} />
          ) : loading ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <ProductSkeleton key={i} />
              ))}
            </div>
          ) : products.length === 0 ? (
            <EmptyState
              title="No products match your filters"
              description="Try widening your price range, clearing the keyword search, or exploring another department."
              action={
                <Button variant="outline" onClick={clearAllFilters}>
                  Reset Filters
                </Button>
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              <Pagination
                page={meta.page}
                totalPages={meta.totalPages}
                total={meta.total}
                itemLabel="products"
                onPageChange={(nextPage) => updateParam({ page: nextPage }, false)}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
