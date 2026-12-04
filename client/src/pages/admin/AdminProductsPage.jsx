import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Boxes, Edit2, Layers, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import {
  createProduct,
  deleteProduct,
  getCatalogBrands,
  updateProduct,
} from '../../services/productService.js';
import { getCategories } from '../../services/categoryService.js';
import {
  bulkAssignProductCategory,
  bulkUpdateProductStatus,
  getAdminProductDetail,
  getAdminProducts,
  updateAdminProductInventory,
} from '../../services/adminService.js';
import useToast from '../../hooks/useToast.js';
import useDebounce from '../../hooks/useDebounce.js';
import useSettings from '../../hooks/useSettings.js';
import { extractApiError } from '../../utils/formatters.js';
import Badge from '../../components/common/Badge.jsx';
import Button from '../../components/common/Button.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { Input, Select } from '../../components/common/FormField.jsx';
import Pagination from '../../components/common/Pagination.jsx';
import SafeImage from '../../components/common/SafeImage.jsx';
import { EmptyState, ErrorState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';
import ProductFormModal from '../../components/admin/ProductFormModal.jsx';

export default function AdminProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const { formatMoney } = useSettings();

  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 350);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [lowStockOnly, setLowStockOnly] = useState(searchParams.get('lowStock') === 'true');
  const [page, setPage] = useState(1);

  // Bulk selection state
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkCategoryId, setBulkCategoryId] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  // Modal states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [loadingEditId, setLoadingEditId] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Delete modal
  const [deletingProduct, setDeletingProduct] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Quick Restock state
  const [restockProduct, setRestockProduct] = useState(null);
  const [restockQuantity, setRestockQuantity] = useState('');
  const [restocking, setRestocking] = useState(false);

  const loadTaxonomy = useCallback(() => {
    getCategories()
      .then((cats) => {
        setCategories(cats);
        if (cats[0]?.id) {
          setBulkCategoryId((prev) => prev || String(cats[0].id));
        }
      })
      .catch(() => {});
    getCatalogBrands()
      .then(setBrands)
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadTaxonomy();
  }, [loadTaxonomy]);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminProducts({
        search: debouncedSearch || undefined,
        category: selectedCategory || undefined,
        brand: selectedBrand || undefined,
        status: statusFilter,
        lowStock: lowStockOnly ? 'true' : undefined,
        page,
        limit: 12,
      });
      setProducts(res.products);
      setMeta(res.meta);
      setSelectedIds([]);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load products.'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, selectedCategory, selectedBrand, statusFilter, lowStockOnly, page]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = async (p) => {
    setLoadingEditId(p.id);
    try {
      const fullProduct = await getAdminProductDetail(p.id);
      setEditingProduct(fullProduct);
      setIsFormOpen(true);
    } catch (err) {
      toast.error(extractApiError(err, 'Could not load full product details.'));
    } finally {
      setLoadingEditId(null);
    }
  };

  const handleSaveProduct = async (payload) => {
    setSubmitting(true);
    try {
      if (editingProduct) {
        await updateProduct(editingProduct.id, payload);
        toast.success(`Product "${payload.name}" updated successfully.`);
      } else {
        await createProduct(payload);
        toast.success(
          payload.status === 'draft'
            ? `Draft "${payload.name}" saved.`
            : `Product "${payload.name}" published to catalog.`
        );
      }

      setIsFormOpen(false);
      loadProducts();
      loadTaxonomy();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save product.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingProduct) return;
    setDeleting(true);
    try {
      const res = await deleteProduct(deletingProduct.id);
      toast.success(res.message || `Product "${deletingProduct.name}" removed.`);
      setDeletingProduct(null);
      loadProducts();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to delete product.'));
    } finally {
      setDeleting(false);
    }
  };

  const handleQuickRestockSubmit = async (e) => {
    e.preventDefault();
    if (!restockProduct) return;
    const qty = parseInt(restockQuantity, 10);
    if (Number.isNaN(qty) || qty < 0) {
      toast.error('Please enter a valid stock quantity (0 or greater).');
      return;
    }
    setRestocking(true);
    try {
      await updateAdminProductInventory(restockProduct.id, { stockQuantity: qty });
      toast.success(`Updated stock for "${restockProduct.name}" to ${qty} units.`);
      setRestockProduct(null);
      loadProducts();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update stock.'));
    } finally {
      setRestocking(false);
    }
  };

  const toggleLowStock = (checked) => {
    setLowStockOnly(checked);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (checked) next.set('lowStock', 'true');
    else next.delete('lowStock');
    setSearchParams(next);
  };

  const toggleRowSelection = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allOnPageSelected =
    products.length > 0 && products.every((p) => selectedIds.includes(p.id));

  const toggleSelectAll = () => {
    if (allOnPageSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(products.map((p) => p.id));
    }
  };

  const handleBulkStatus = async (targetStatus) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await bulkUpdateProductStatus(selectedIds, targetStatus);
      toast.success(res.message);
      loadProducts();
    } catch (err) {
      toast.error(extractApiError(err, 'Bulk status update failed.'));
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkCategory = async () => {
    if (selectedIds.length === 0 || !bulkCategoryId) return;
    setBulkBusy(true);
    try {
      const res = await bulkAssignProductCategory(selectedIds, Number(bulkCategoryId));
      toast.success(res.message);
      loadProducts();
      loadTaxonomy();
    } catch (err) {
      toast.error(extractApiError(err, 'Bulk category assignment failed.'));
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Product &amp; Catalog Management
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Manage active, draft &amp; archived products, multi-variant SKUs, images, cost &amp; stock.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={loadProducts}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
          <Button size="sm" onClick={handleOpenAdd}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Product
          </Button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Input
          type="search"
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setPage(1);
          }}
          placeholder="Search name, SKU, barcode, brand..."
          aria-label="Search products"
          leftIcon={<Search className="h-4 w-4" />}
          inputClassName="h-9 text-xs shadow-xs"
        />

        <Select
          value={selectedCategory}
          aria-label="Filter by category"
          onChange={(e) => {
            setSelectedCategory(e.target.value);
            setPage(1);
          }}
          selectClassName="h-9 text-xs font-medium shadow-xs"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.parentName ? `${c.parentName} -> ${c.name}` : c.name} ({c.productCount || 0})
            </option>
          ))}
        </Select>

        <Select
          value={selectedBrand}
          aria-label="Filter by brand"
          onChange={(e) => {
            setSelectedBrand(e.target.value);
            setPage(1);
          }}
          selectClassName="h-9 text-xs font-medium shadow-xs"
        >
          <option value="">All Brands</option>
          {brands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </Select>

        <Select
          value={statusFilter}
          aria-label="Filter by product status"
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          selectClassName="h-9 text-xs font-medium shadow-xs"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active Only</option>
          <option value="draft">Drafts Only</option>
          <option value="archived">Archived Only</option>
        </Select>

        <label className="flex h-9 cursor-pointer items-center gap-2.5 rounded-xl border border-stone-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-xs">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => toggleLowStock(e.target.checked)}
            className="h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
          />
          Low-stock alerts only
        </label>
      </div>

      {/* Contextual Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-50/75 px-4 py-3 text-xs">
          <span className="font-bold text-brand-900">
            {selectedIds.length} product(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={bulkBusy}
              onClick={() => handleBulkStatus('active')}
            >
              Set Active
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={bulkBusy}
              onClick={() => handleBulkStatus('draft')}
            >
              Move to Draft
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={bulkBusy}
              onClick={() => handleBulkStatus('archived')}
            >
              Archive
            </Button>

            <div className="flex items-center gap-1.5 border-l border-brand-200 pl-2">
              <Select
                value={bulkCategoryId}
                onChange={(e) => setBulkCategoryId(e.target.value)}
                aria-label="Bulk target category"
                selectClassName="h-8 text-xs"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.parentName ? `${c.parentName} -> ${c.name}` : c.name}
                  </option>
                ))}
              </Select>
              <Button size="sm" disabled={bulkBusy || !bulkCategoryId} onClick={handleBulkCategory}>
                Assign Category
              </Button>
            </div>

            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="cursor-pointer px-2 font-semibold text-slate-600 hover:text-slate-900"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Products Table */}
      {loading ? (
        <LoadingSpinner label="Loading catalog inventory..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadProducts} />
      ) : products.length === 0 ? (
        <EmptyState
          title="No products match your criteria"
          description="Try clearing search filters or create a new catalog item."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchTerm('');
                setSelectedCategory('');
                setSelectedBrand('');
                setStatusFilter('all');
                toggleLowStock(false);
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-stone-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all products on page"
                      checked={allOnPageSelected}
                      onChange={toggleSelectAll}
                      className="h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
                    />
                  </th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Price / Cost</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-slate-700">
                {products.map((p) => {
                  const outOfStock = p.stockQuantity <= 0;
                  const lowStock = !outOfStock && p.stockQuantity <= p.lowStockThreshold;
                  const statusBadge =
                    p.status === 'active'
                      ? { variant: 'success', label: 'Active' }
                      : p.status === 'draft'
                        ? { variant: 'warning', label: 'Draft' }
                        : { variant: 'neutral', label: 'Archived' };

                  return (
                    <tr key={p.id} className="transition-colors hover:bg-stone-50/60">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${p.name}`}
                          checked={selectedIds.includes(p.id)}
                          onChange={() => toggleRowSelection(p.id)}
                          className="h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
                            <SafeImage src={p.primaryImage} alt={p.name} iconSizeClass="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate font-bold text-slate-900">{p.name}</p>
                              {p.hasVariants && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-700">
                                  <Layers className="h-3 w-3" aria-hidden="true" />
                                  {p.variantCount || 'Multi'} variants
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400">
                              <span>SKU: {p.sku}</span>
                              {p.brand && <span className="font-sans text-slate-500">· {p.brand}</span>}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800">
                        {p.category.parentName ? (
                          <div>
                            <span className="block text-[10px] font-normal text-slate-400">
                              {p.category.parentName}
                            </span>
                            {p.category.name}
                          </div>
                        ) : (
                          p.category.name
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        <span className="font-display font-bold text-slate-900">
                          {p.hasVariants ? `From ${formatMoney(p.price)}` : formatMoney(p.price)}
                        </span>
                        {p.compareAtPrice && p.compareAtPrice > p.price && (
                          <span className="block text-[11px] text-slate-400 line-through">
                            {formatMoney(p.compareAtPrice)}
                          </span>
                        )}
                        {p.costPrice !== undefined && p.costPrice !== null && (
                          <span className="block text-[10px] text-slate-500">
                            Cost: {formatMoney(p.costPrice)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        <button
                          type="button"
                          onClick={() => {
                            if (p.hasVariants) {
                              handleOpenEdit(p);
                            } else {
                              setRestockProduct(p);
                              setRestockQuantity(String(p.stockQuantity));
                            }
                          }}
                          className="group inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-1.5 py-1 hover:bg-stone-100"
                          title={
                            p.hasVariants
                              ? 'Open product modal to adjust per-variant stock'
                              : 'Adjust stock quantity'
                          }
                        >
                          {outOfStock ? (
                            <Badge variant="danger">0 Out of Stock</Badge>
                          ) : lowStock ? (
                            <Badge variant="warning">{p.stockQuantity} Low Stock</Badge>
                          ) : (
                            <span className="font-semibold text-slate-800">
                              {p.stockQuantity} units
                            </span>
                          )}
                          <Boxes className="h-3.5 w-3.5 text-slate-400 group-hover:text-brand-600" />
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                          {p.isFeatured && <Badge variant="brand">Featured</Badge>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            disabled={loadingEditId === p.id}
                            onClick={() => handleOpenEdit(p)}
                            className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-stone-100 hover:text-slate-900 disabled:opacity-40"
                            title="Edit Product"
                            aria-label={`Edit ${p.name}`}
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingProduct(p)}
                            className="cursor-pointer rounded-lg p-1.5 text-red-500 hover:bg-red-50 hover:text-red-700"
                            title="Delete or Archive Product"
                            aria-label={`Delete or archive ${p.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 pb-4">
            <Pagination
              page={meta.page}
              totalPages={meta.totalPages}
              total={meta.total}
              itemLabel="products"
              onPageChange={setPage}
              className="mt-0"
            />
          </div>
        </div>
      )}

      {isFormOpen && (
        <ProductFormModal
          key={editingProduct?.id || 'new'}
          editingProduct={editingProduct}
          categories={categories}
          submitting={submitting}
          onClose={() => setIsFormOpen(false)}
          onSubmit={handleSaveProduct}
        />
      )}

      <ConfirmDialog
        open={Boolean(deletingProduct)}
        title={`Remove "${deletingProduct?.name}"?`}
        description="Safeguard policy: if this product appears in historical orders, it will be safely archived (deactivated) to preserve order snapshots; otherwise it will be permanently deleted."
        confirmLabel="Confirm Removal"
        cancelLabel="Keep Product"
        loading={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeletingProduct(null)}
      />

      {/* Quick Restock Modal */}
      {restockProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Update stock quantity"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-5 shadow-xl sm:p-6">
            <h3 className="font-display text-base font-bold text-slate-900">
              Update Stock Quantity
            </h3>
            <p className="mt-1 text-xs text-slate-500">{restockProduct.name}</p>
            <form onSubmit={handleQuickRestockSubmit} className="mt-4 space-y-4">
              <Input
                label="New Units Count"
                type="number"
                min="0"
                required
                value={restockQuantity}
                onChange={(e) => setRestockQuantity(e.target.value)}
              />
              <div className="flex justify-end gap-2.5">
                <Button variant="outline" size="sm" onClick={() => setRestockProduct(null)}>
                  Cancel
                </Button>
                <Button size="sm" type="submit" loading={restocking}>
                  Save Stock
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
