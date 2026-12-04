import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Boxes, Edit2, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { createProduct, deleteProduct, updateProduct } from '../../services/productService.js';
import { getCategories } from '../../services/categoryService.js';
import { getAdminProducts, updateAdminProductInventory } from '../../services/adminService.js';
import useToast from '../../hooks/useToast.js';
import useDebounce from '../../hooks/useDebounce.js';
import useSettings from '../../hooks/useSettings.js';
import { extractApiError } from '../../utils/formatters.js';
import Badge from '../../components/common/Badge.jsx';
import Button from '../../components/common/Button.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { Input, Select, Textarea } from '../../components/common/FormField.jsx';
import Pagination from '../../components/common/Pagination.jsx';
import SafeImage from '../../components/common/SafeImage.jsx';
import { EmptyState, ErrorState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';

const INITIAL_FORM = {
  name: '',
  categoryId: '',
  sku: '',
  price: '',
  compareAtPrice: '',
  stockQuantity: '20',
  lowStockThreshold: '5',
  shortDescription: '',
  description: '',
  primaryImage: '',
  isFeatured: false,
  isActive: true,
};

export default function AdminProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const { formatMoney } = useSettings();

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 350);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [lowStockOnly, setLowStockOnly] = useState(searchParams.get('lowStock') === 'true');
  const [page, setPage] = useState(1);

  // Modal states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);

  // Delete modal
  const [deletingProduct, setDeletingProduct] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Quick Restock state
  const [restockProduct, setRestockProduct] = useState(null);
  const [restockQuantity, setRestockQuantity] = useState('');
  const [restocking, setRestocking] = useState(false);

  useEffect(() => {
    getCategories()
      .then(setCategories)
      .catch(() => {});
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminProducts({
        search: debouncedSearch || undefined,
        category: selectedCategory || undefined,
        status: statusFilter,
        lowStock: lowStockOnly ? 'true' : undefined,
        page,
        limit: 12,
      });
      setProducts(res.products);
      setMeta(res.meta);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load products.'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, selectedCategory, statusFilter, lowStockOnly, page]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setFormData({
      ...INITIAL_FORM,
      categoryId: categories[0]?.id ? String(categories[0].id) : '',
    });
    setIsFormOpen(true);
  };

  const handleOpenEdit = (p) => {
    setEditingProduct(p);
    setFormData({
      name: p.name,
      categoryId: String(p.category.id),
      sku: p.sku,
      price: String(p.price),
      compareAtPrice: p.compareAtPrice ? String(p.compareAtPrice) : '',
      stockQuantity: String(p.stockQuantity),
      lowStockThreshold: String(p.lowStockThreshold),
      shortDescription: p.shortDescription || '',
      description: p.description || '',
      primaryImage: p.primaryImage || '',
      isFeatured: Boolean(p.isFeatured),
      isActive: Boolean(p.isActive),
    });
    setIsFormOpen(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        categoryId: Number(formData.categoryId),
        sku: formData.sku.trim(),
        price: parseFloat(formData.price),
        compareAtPrice: formData.compareAtPrice ? parseFloat(formData.compareAtPrice) : null,
        stockQuantity: parseInt(formData.stockQuantity, 10),
        lowStockThreshold: parseInt(formData.lowStockThreshold, 10) || 5,
        shortDescription: formData.shortDescription.trim() || null,
        description: formData.description.trim(),
        isFeatured: formData.isFeatured,
        isActive: formData.isActive,
      };

      const trimmedImage = formData.primaryImage.trim();
      const imageChanged = !editingProduct || trimmedImage !== (editingProduct.primaryImage || '');
      if (imageChanged && trimmedImage) {
        payload.images = [
          {
            imageUrl: trimmedImage,
            altText: formData.name.trim(),
            isPrimary: true,
          },
        ];
      }

      if (editingProduct) {
        await updateProduct(editingProduct.id, payload);
        toast.success(`Product "${formData.name}" updated successfully.`);
      } else {
        await createProduct(payload);
        toast.success(`Product "${formData.name}" published to catalog.`);
      }

      setIsFormOpen(false);
      loadProducts();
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

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Product Management
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Manage active &amp; archived products, pricing, SKUs, and warehouse inventory.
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input
          type="search"
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setPage(1);
          }}
          placeholder="Search by name or SKU..."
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
              {c.name} ({c.productCount || 0})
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
          <option value="all">All Statuses (Active &amp; Archived)</option>
          <option value="active">Active Only</option>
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
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-slate-700">
                {products.map((p) => {
                  const outOfStock = p.stockQuantity <= 0;
                  const lowStock = !outOfStock && p.stockQuantity <= p.lowStockThreshold;

                  return (
                    <tr key={p.id} className="transition-colors hover:bg-stone-50/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
                            <SafeImage src={p.primaryImage} alt={p.name} iconSizeClass="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-bold text-slate-900">{p.name}</p>
                            <span className="font-mono text-[11px] text-slate-400">
                              SKU: {p.sku}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800">{p.category.name}</td>
                      <td className="px-4 py-3 tabular-nums">
                        <span className="font-display font-bold text-slate-900">
                          {formatMoney(p.price)}
                        </span>
                        {p.compareAtPrice && p.compareAtPrice > p.price && (
                          <span className="block text-[11px] text-slate-400 line-through">
                            {formatMoney(p.compareAtPrice)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        <button
                          type="button"
                          onClick={() => {
                            setRestockProduct(p);
                            setRestockQuantity(String(p.stockQuantity));
                          }}
                          className="group inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-1.5 py-1 hover:bg-stone-100"
                          title="Adjust stock quantity"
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
                          {p.isActive && !p.deletedAt ? (
                            <Badge variant="success">Active</Badge>
                          ) : (
                            <Badge variant="neutral">Archived</Badge>
                          )}
                          {p.isFeatured && <Badge variant="brand">Featured</Badge>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(p)}
                            className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-stone-100 hover:text-slate-900"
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

      {/* Product Add / Edit Modal */}
      {isFormOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingProduct ? 'Edit Product' : 'Add Product'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-4">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {editingProduct ? 'Edit Product Details' : 'Add New Product to Store'}
              </h3>
              <button
                type="button"
                aria-label="Close product form"
                onClick={() => setIsFormOpen(false)}
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-stone-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Input
                  label="Product Name"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Ergonomic Office Chair"
                />
                <Input
                  label="SKU Code"
                  required
                  value={formData.sku}
                  onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                  placeholder="KM-TEC-003"
                  inputClassName="font-mono uppercase"
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <Select
                  label="Category"
                  required
                  value={formData.categoryId}
                  onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <Input
                  label="Price ($)"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={formData.price}
                  onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                  placeholder="129.99"
                />
                <Input
                  label="Compare at Price ($)"
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.compareAtPrice}
                  onChange={(e) => setFormData({ ...formData, compareAtPrice: e.target.value })}
                  placeholder="Optional list price"
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Input
                  label="Stock Quantity"
                  type="number"
                  min="0"
                  required
                  value={formData.stockQuantity}
                  onChange={(e) => setFormData({ ...formData, stockQuantity: e.target.value })}
                />
                <Input
                  label="Low Stock Alert Threshold"
                  type="number"
                  min="0"
                  value={formData.lowStockThreshold}
                  onChange={(e) => setFormData({ ...formData, lowStockThreshold: e.target.value })}
                />
              </div>

              <div className="flex items-end gap-3">
                <Input
                  label="Primary Image URL (http/https)"
                  type="url"
                  className="flex-1"
                  value={formData.primaryImage}
                  onChange={(e) => setFormData({ ...formData, primaryImage: e.target.value })}
                  placeholder="https://images.unsplash.com/..."
                />
                <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-stone-200 bg-stone-100">
                  <SafeImage
                    src={formData.primaryImage}
                    alt={formData.name || 'Preview'}
                    iconSizeClass="h-4 w-4"
                  />
                </div>
              </div>

              <Input
                label="Short Summary"
                value={formData.shortDescription}
                onChange={(e) => setFormData({ ...formData, shortDescription: e.target.value })}
                placeholder="One-sentence summary shown on product cards"
              />

              <Textarea
                label="Full Description (min 10 chars)"
                required
                minLength={10}
                rows={3}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Detailed specifications, features, and materials..."
              />

              <div className="flex flex-wrap items-center gap-6 pt-1 text-xs">
                <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={formData.isFeatured}
                    onChange={(e) => setFormData({ ...formData, isFeatured: e.target.checked })}
                    className="h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
                  />
                  Featured Pick on Homepage
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={formData.isActive}
                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                    className="h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
                  />
                  Active in Customer Catalog
                </label>
              </div>

              <div className="flex justify-end gap-2.5 border-t border-stone-200 pt-4">
                <Button variant="outline" size="sm" onClick={() => setIsFormOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" loading={submitting}>
                  {editingProduct ? 'Save Changes' : 'Publish Product'}
                </Button>
              </div>
            </form>
          </div>
        </div>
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
