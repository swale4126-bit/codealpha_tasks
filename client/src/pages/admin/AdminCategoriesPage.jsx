import { useEffect, useState } from 'react';
import { CornerDownRight, Edit2, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import {
  createCategory,
  deleteCategory,
  getCategories,
  updateCategory,
} from '../../services/categoryService.js';
import useToast from '../../hooks/useToast.js';
import { extractApiError } from '../../utils/formatters.js';
import Badge from '../../components/common/Badge.jsx';
import Button from '../../components/common/Button.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { Input, Select, Textarea } from '../../components/common/FormField.jsx';
import SafeImage from '../../components/common/SafeImage.jsx';
import { EmptyState, ErrorState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';

const INITIAL_CATEGORY_FORM = {
  name: '',
  parentId: '',
  description: '',
  imageUrl: '',
};

export default function AdminCategoriesPage() {
  const toast = useToast();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [formData, setFormData] = useState(INITIAL_CATEGORY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const [deletingCategory, setDeletingCategory] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadCategories = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getCategories();
      setCategories(data);
    } catch (err) {
      setError(extractApiError(err, 'Failed to fetch categories.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  const handleOpenAdd = () => {
    setEditingCategory(null);
    setFormData(INITIAL_CATEGORY_FORM);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (c) => {
    setEditingCategory(c);
    setFormData({
      name: c.name,
      parentId: c.parentId ? String(c.parentId) : '',
      description: c.description || '',
      imageUrl: c.imageUrl || '',
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        parentId: formData.parentId ? Number(formData.parentId) : null,
        description: formData.description.trim() || null,
        imageUrl: formData.imageUrl.trim() || undefined,
      };

      if (editingCategory) {
        await updateCategory(editingCategory.id, payload);
        toast.success(`Category "${formData.name}" updated successfully.`);
      } else {
        await createCategory(payload);
        toast.success(`Category "${formData.name}" created successfully.`);
      }

      setIsModalOpen(false);
      loadCategories();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save category.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingCategory) return;
    setDeleting(true);
    try {
      await deleteCategory(deletingCategory.id);
      toast.success(`Category "${deletingCategory.name}" removed.`);
      setDeletingCategory(null);
      loadCategories();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to delete category.'));
    } finally {
      setDeleting(false);
    }
  };

  // Top-level parent options (excluding self when editing)
  const parentOptions = categories.filter(
    (c) => !c.parentId && (!editingCategory || c.id !== editingCategory.id)
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Store Departments &amp; Categories
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Organize your product catalog into top-level departments and nested subcategories.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={loadCategories}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
          <Button size="sm" onClick={handleOpenAdd}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Category
          </Button>
        </div>
      </div>

      {/* Categories Grid */}
      {loading ? (
        <LoadingSpinner label="Loading product categories..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadCategories} />
      ) : categories.length === 0 ? (
        <EmptyState
          title="No categories created yet"
          description="Create your first storefront category to organize products."
          action={
            <Button size="sm" onClick={handleOpenAdd}>
              Add First Category
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((c) => (
            <div
              key={c.id}
              className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-xs transition-shadow hover:shadow-md ${
                c.parentId ? 'border-brand-200/80' : 'border-stone-200'
              }`}
            >
              <div className="relative aspect-video w-full overflow-hidden bg-stone-100">
                <SafeImage src={c.imageUrl} alt={c.name} iconSizeClass="h-10 w-10" />
                <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                  {c.parentName ? (
                    <Badge variant="brand">Subcategory of {c.parentName}</Badge>
                  ) : (
                    <Badge variant="neutral">Department</Badge>
                  )}
                </div>
                <div className="absolute top-3 right-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold tabular-nums text-slate-700 shadow-xs">
                  {c.productCount || 0} products
                </div>
              </div>

              <div className="flex flex-1 flex-col p-4 sm:p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 font-display text-base font-bold text-slate-900">
                    {c.parentId && (
                      <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-brand-500" aria-hidden="true" />
                    )}
                    {c.name}
                  </h3>
                  <span className="font-mono text-[10px] text-slate-400">/{c.slug}</span>
                </div>
                {c.description && (
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
                    {c.description}
                  </p>
                )}

                <div className="mt-auto flex items-center justify-end gap-1 border-t border-stone-100 pt-3">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(c)}
                    className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-stone-100 hover:text-slate-900"
                    title="Edit Category"
                    aria-label={`Edit ${c.name}`}
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingCategory(c)}
                    className="cursor-pointer rounded-lg p-1.5 text-red-500 hover:bg-red-50 hover:text-red-700"
                    title="Delete Category"
                    aria-label={`Delete ${c.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Category Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingCategory ? 'Edit Category' : 'Create Category'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-4">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {editingCategory ? 'Edit Category' : 'Create New Category'}
              </h3>
              <button
                type="button"
                aria-label="Close category modal"
                onClick={() => setIsModalOpen(false)}
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-stone-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <Input
                label="Category Name"
                required
                minLength={2}
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Mechanical Keyboards"
                hint="URL slug is generated automatically from the category name."
              />

              <Select
                label="Parent Department (Optional)"
                value={formData.parentId}
                onChange={(e) => setFormData({ ...formData, parentId: e.target.value })}
              >
                <option value="">None — Top-Level Department</option>
                {parentOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>

              <div className="flex items-end gap-3">
                <Input
                  label="Cover Image URL (http/https)"
                  type="url"
                  className="flex-1"
                  value={formData.imageUrl}
                  onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                  placeholder="https://images.unsplash.com/..."
                />
                <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-stone-200 bg-stone-100">
                  <SafeImage
                    src={formData.imageUrl}
                    alt={formData.name || 'Preview'}
                    iconSizeClass="h-4 w-4"
                  />
                </div>
              </div>

              <Textarea
                label="Description"
                rows={3}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Department focus and shopping recommendations..."
              />

              <div className="flex justify-end gap-2.5 border-t border-stone-200 pt-4">
                <Button variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" loading={submitting}>
                  {editingCategory ? 'Save Changes' : 'Create Category'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingCategory)}
        title={`Delete Category "${deletingCategory?.name}"?`}
        description={
          deletingCategory?.productCount > 0
            ? `This category currently has ${deletingCategory.productCount} active product(s). The backend safeguard will reject deletion until those products are reassigned or removed.`
            : 'This department will be permanently removed from navigation and storefront filters.'
        }
        confirmLabel="Confirm Delete"
        loading={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeletingCategory(null)}
      />
    </div>
  );
}
