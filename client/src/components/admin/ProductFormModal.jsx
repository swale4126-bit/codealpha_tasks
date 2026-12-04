import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Layers,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { uploadProductImageFile } from '../../services/adminService.js';
import useSettings from '../../hooks/useSettings.js';
import useToast from '../../hooks/useToast.js';
import { extractApiError } from '../../utils/formatters.js';
import Badge from '../common/Badge.jsx';
import Button from '../common/Button.jsx';
import { Input, Select, Textarea } from '../common/FormField.jsx';
import SafeImage from '../common/SafeImage.jsx';

const TABS = [
  { id: 'general', label: 'General Info' },
  { id: 'pricing', label: 'Pricing & Shipping' },
  { id: 'media', label: 'Images & Media' },
  { id: 'variants', label: 'Variants' },
  { id: 'seo', label: 'Specs & SEO' },
];

function buildInitialState(product, categories, defaultLowStockThreshold) {
  if (!product) {
    return {
      name: '',
      categoryId: categories[0]?.id ? String(categories[0].id) : '',
      sku: '',
      barcode: '',
      brand: '',
      status: 'active',
      price: '',
      compareAtPrice: '',
      costPrice: '',
      stockQuantity: '20',
      lowStockThreshold: String(defaultLowStockThreshold ?? 5),
      weight: '',
      weightUnit: 'kg',
      dimensions: { length: '', width: '', height: '', unit: 'cm' },
      shortDescription: '',
      description: '',
      seoTitle: '',
      seoDescription: '',
      isFeatured: false,
      images: [],
      specifications: [],
      variantOptions: [],
      variants: [],
    };
  }

  const normalizedImages =
    Array.isArray(product.images) && product.images.length > 0
      ? product.images.map((img) => ({
          imageUrl: img.imageUrl || '',
          altText: img.altText || '',
          isPrimary: Boolean(img.isPrimary),
        }))
      : product.primaryImage
        ? [{ imageUrl: product.primaryImage, altText: product.name, isPrimary: true }]
        : [];

  return {
    name: product.name || '',
    categoryId: product.category?.id ? String(product.category.id) : '',
    sku: product.sku || '',
    barcode: product.barcode || '',
    brand: product.brand || '',
    status: product.status || (product.isActive ? 'active' : 'archived'),
    price: product.price !== undefined && product.price !== null ? String(product.price) : '',
    compareAtPrice: product.compareAtPrice ? String(product.compareAtPrice) : '',
    costPrice:
      product.costPrice !== undefined && product.costPrice !== null
        ? String(product.costPrice)
        : '',
    stockQuantity:
      product.stockQuantity !== undefined ? String(product.stockQuantity) : '0',
    lowStockThreshold:
      product.lowStockThreshold !== undefined
        ? String(product.lowStockThreshold)
        : String(defaultLowStockThreshold ?? 5),
    weight: product.weight !== undefined && product.weight !== null ? String(product.weight) : '',
    weightUnit: product.weightUnit || 'kg',
    dimensions: {
      length: product.dimensions?.length ?? '',
      width: product.dimensions?.width ?? '',
      height: product.dimensions?.height ?? '',
      unit: product.dimensions?.unit || 'cm',
    },
    shortDescription: product.shortDescription || '',
    description: product.description || '',
    seoTitle: product.seoTitle || '',
    seoDescription: product.seoDescription || '',
    isFeatured: Boolean(product.isFeatured),
    images: normalizedImages,
    specifications: Array.isArray(product.specifications)
      ? product.specifications.map((s) => ({ name: s.name || '', value: s.value || '' }))
      : [],
    variantOptions: Array.isArray(product.variantOptions)
      ? product.variantOptions.map((o) => ({
          name: o.name || '',
          valuesText: Array.isArray(o.values) ? o.values.join(', ') : '',
        }))
      : [],
    variants: Array.isArray(product.variants)
      ? product.variants.map((v) => ({
          id: v.id || null,
          sku: v.sku || '',
          barcode: v.barcode || '',
          title: v.title || '',
          optionValues: v.optionValues || {},
          price: v.price !== undefined && v.price !== null ? String(v.price) : '',
          compareAtPrice: v.compareAtPrice ? String(v.compareAtPrice) : '',
          costPrice:
            v.costPrice !== undefined && v.costPrice !== null ? String(v.costPrice) : '',
          stockQuantity:
            v.stockQuantity !== undefined && v.stockQuantity !== null
              ? String(v.stockQuantity)
              : '0',
          lowStockThreshold:
            v.lowStockThreshold !== undefined && v.lowStockThreshold !== null
              ? String(v.lowStockThreshold)
              : '5',
          imageUrl: v.imageUrl || '',
          isActive: v.isActive !== undefined ? Boolean(v.isActive) : true,
        }))
      : [],
  };
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function buildCartesianCombinations(axes) {
  const cleanAxes = axes
    .map((a) => ({
      name: a.name.trim(),
      values: a.valuesText
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean),
    }))
    .filter((a) => a.name && a.values.length > 0);

  if (cleanAxes.length === 0) return [];

  return cleanAxes.reduce(
    (acc, axis) => {
      const next = [];
      for (const combo of acc) {
        for (const val of axis.values) {
          next.push({ ...combo, [axis.name]: val });
        }
      }
      return next;
    },
    [{}]
  );
}

export default function ProductFormModal({
  editingProduct,
  categories,
  submitting,
  onClose,
  onSubmit,
}) {
  const toast = useToast();
  const { settings, formatMoney } = useSettings();
  const [activeTab, setActiveTab] = useState('general');
  const [formData, setFormData] = useState(() =>
    buildInitialState(editingProduct, categories, settings.lowStockDefaultThreshold)
  );
  const [newImageUrl, setNewImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  const hasVariants = formData.variants.length > 0;
  const activeVariantsTotalStock = useMemo(
    () =>
      formData.variants
        .filter((v) => v.isActive)
        .reduce((sum, v) => sum + (parseInt(v.stockQuantity, 10) || 0), 0),
    [formData.variants]
  );

  const parsedPrice = parseFloat(formData.price);
  const parsedCost = parseFloat(formData.costPrice);
  const marginInfo = useMemo(() => {
    if (Number.isNaN(parsedPrice) || parsedPrice <= 0 || Number.isNaN(parsedCost) || parsedCost < 0) {
      return null;
    }
    const profit = parsedPrice - parsedCost;
    const pct = (profit / parsedPrice) * 100;
    return { profit, pct: pct.toFixed(1) };
  }, [parsedPrice, parsedCost]);

  const handleImageFilesSelected = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploadingImage(true);
    try {
      const uploaded = [];
      for (const file of files) {
        const dataUrl = await readFileAsBase64(file);
        const res = await uploadProductImageFile({
          fileName: file.name,
          mimeType: file.type,
          dataBase64: dataUrl,
        });
        uploaded.push({
          imageUrl: res.imageUrl,
          altText: formData.name.trim() || file.name,
          isPrimary: false,
        });
      }

      setFormData((prev) => {
        const combined = [...prev.images, ...uploaded];
        if (!combined.some((i) => i.isPrimary) && combined.length > 0) {
          combined[0] = { ...combined[0], isPrimary: true };
        }
        return { ...prev, images: combined };
      });
      toast.success(`Uploaded ${uploaded.length} image(s).`);
    } catch (err) {
      toast.error(extractApiError(err, 'Image upload failed.'));
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleAddImageUrl = () => {
    const trimmed = newImageUrl.trim();
    if (!trimmed) return;
    if (!/^https?:\/\/.+/i.test(trimmed) && !trimmed.startsWith('/uploads/')) {
      toast.error('Please enter a valid http/https image URL.');
      return;
    }
    setFormData((prev) => {
      const next = [
        ...prev.images,
        {
          imageUrl: trimmed,
          altText: prev.name.trim() || '',
          isPrimary: prev.images.length === 0,
        },
      ];
      return { ...prev, images: next };
    });
    setNewImageUrl('');
  };

  const moveImage = (idx, delta) => {
    const target = idx + delta;
    if (target < 0 || target >= formData.images.length) return;
    setFormData((prev) => {
      const copy = [...prev.images];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return { ...prev, images: copy };
    });
  };

  const setPrimaryImage = (idx) => {
    setFormData((prev) => ({
      ...prev,
      images: prev.images.map((img, i) => ({ ...img, isPrimary: i === idx })),
    }));
  };

  const removeImage = (idx) => {
    setFormData((prev) => {
      const next = prev.images.filter((_, i) => i !== idx);
      if (next.length > 0 && !next.some((i) => i.isPrimary)) {
        next[0] = { ...next[0], isPrimary: true };
      }
      return { ...prev, images: next };
    });
  };

  const handleGenerateVariantMatrix = () => {
    const combos = buildCartesianCombinations(formData.variantOptions);
    if (combos.length === 0) {
      toast.error('Add at least one option name and comma-separated values first.');
      return;
    }

    const baseSku = (formData.sku || 'KM-ITEM').trim().toUpperCase();
    const basePrice = formData.price || '0';
    const baseCompare = formData.compareAtPrice || '';
    const baseCost = formData.costPrice || '';

    setFormData((prev) => {
      const existingByTitle = new Map(prev.variants.map((v) => [v.title.toLowerCase(), v]));
      const nextVariants = combos.map((optionValues, idx) => {
        const title = Object.values(optionValues).join(' / ');
        const existing = existingByTitle.get(title.toLowerCase());
        if (existing) {
          return { ...existing, optionValues };
        }
        const suffix = Object.values(optionValues)
          .map((val) => val.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase())
          .filter(Boolean)
          .join('-');
        return {
          id: null,
          sku: `${baseSku}-${suffix || idx + 1}`,
          barcode: '',
          title,
          optionValues,
          price: basePrice,
          compareAtPrice: baseCompare,
          costPrice: baseCost,
          stockQuantity: prev.stockQuantity || '10',
          lowStockThreshold: prev.lowStockThreshold || '5',
          imageUrl: prev.images[0]?.imageUrl || '',
          isActive: true,
        };
      });

      return { ...prev, variants: nextVariants };
    });
    toast.success(`Generated ${combos.length} variant combination(s).`);
  };

  const handleAddManualVariant = () => {
    const baseSku = (formData.sku || 'KM-ITEM').trim().toUpperCase();
    const nextIdx = formData.variants.length + 1;
    setFormData((prev) => ({
      ...prev,
      variants: [
        ...prev.variants,
        {
          id: null,
          sku: `${baseSku}-V${nextIdx}`,
          barcode: '',
          title: `Option ${nextIdx}`,
          optionValues: { Option: `Option ${nextIdx}` },
          price: prev.price || '0',
          compareAtPrice: prev.compareAtPrice || '',
          costPrice: prev.costPrice || '',
          stockQuantity: '10',
          lowStockThreshold: prev.lowStockThreshold || '5',
          imageUrl: '',
          isActive: true,
        },
      ],
    }));
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();

    if (!formData.name.trim() || formData.name.trim().length < 2) {
      setActiveTab('general');
      toast.error('Product name must be at least 2 characters.');
      return;
    }
    if (!formData.sku.trim() || formData.sku.trim().length < 2) {
      setActiveTab('general');
      toast.error('SKU code must be at least 2 characters.');
      return;
    }
    if (!formData.categoryId) {
      setActiveTab('general');
      toast.error('Please select a category.');
      return;
    }
    if (!formData.description.trim() || formData.description.trim().length < 10) {
      setActiveTab('general');
      toast.error('Full description must be at least 10 characters.');
      return;
    }

    const numPrice = parseFloat(formData.price);
    if (Number.isNaN(numPrice) || numPrice < 0) {
      setActiveTab('pricing');
      toast.error('Please enter a valid price (0 or greater).');
      return;
    }
    const numCompare = formData.compareAtPrice ? parseFloat(formData.compareAtPrice) : null;
    if (numCompare !== null && numCompare < numPrice) {
      setActiveTab('pricing');
      toast.error('Compare-at price must be greater than or equal to selling price.');
      return;
    }

    for (const v of formData.variants) {
      if (!v.sku.trim() || !v.title.trim()) {
        setActiveTab('variants');
        toast.error('Every variant must have a title and unique SKU.');
        return;
      }
      const vPrice = parseFloat(v.price);
      if (Number.isNaN(vPrice) || vPrice < 0) {
        setActiveTab('variants');
        toast.error(`Variant "${v.title}" needs a valid price.`);
        return;
      }
    }

    const cleanDimensions =
      formData.dimensions.length || formData.dimensions.width || formData.dimensions.height
        ? {
            length: formData.dimensions.length ? Number(formData.dimensions.length) : null,
            width: formData.dimensions.width ? Number(formData.dimensions.width) : null,
            height: formData.dimensions.height ? Number(formData.dimensions.height) : null,
            unit: formData.dimensions.unit || 'cm',
          }
        : null;

    const cleanSpecs = formData.specifications
      .map((s) => ({ name: s.name.trim(), value: s.value.trim() }))
      .filter((s) => s.name && s.value);

    const cleanOptions = formData.variantOptions
      .map((o) => ({
        name: o.name.trim(),
        values: o.valuesText
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean),
      }))
      .filter((o) => o.name && o.values.length > 0);

    const cleanVariants = formData.variants.map((v) => ({
      ...(v.id ? { id: v.id } : {}),
      sku: v.sku.trim().toUpperCase(),
      barcode: v.barcode.trim() || null,
      title: v.title.trim(),
      optionValues: v.optionValues || {},
      price: parseFloat(v.price),
      compareAtPrice: v.compareAtPrice ? parseFloat(v.compareAtPrice) : null,
      costPrice: v.costPrice ? parseFloat(v.costPrice) : null,
      stockQuantity: Math.max(0, parseInt(v.stockQuantity, 10) || 0),
      lowStockThreshold: Math.max(0, parseInt(v.lowStockThreshold, 10) || 5),
      imageUrl: v.imageUrl.trim() || null,
      isActive: Boolean(v.isActive),
    }));

    const payload = {
      name: formData.name.trim(),
      categoryId: Number(formData.categoryId),
      sku: formData.sku.trim().toUpperCase(),
      barcode: formData.barcode.trim() || null,
      brand: formData.brand.trim() || null,
      status: formData.status,
      price: numPrice,
      compareAtPrice: numCompare,
      costPrice: formData.costPrice ? parseFloat(formData.costPrice) : null,
      stockQuantity: Math.max(0, parseInt(formData.stockQuantity, 10) || 0),
      lowStockThreshold: Math.max(0, parseInt(formData.lowStockThreshold, 10) || 5),
      weight: formData.weight ? parseFloat(formData.weight) : null,
      weightUnit: formData.weightUnit,
      dimensions: cleanDimensions,
      shortDescription: formData.shortDescription.trim() || null,
      description: formData.description.trim(),
      seoTitle: formData.seoTitle.trim() || null,
      seoDescription: formData.seoDescription.trim() || null,
      specifications: cleanSpecs,
      variantOptions: cleanOptions,
      variants: cleanVariants,
      images: formData.images.map((img, i) => ({
        imageUrl: img.imageUrl.trim(),
        altText: img.altText?.trim() || formData.name.trim(),
        isPrimary: i === 0 ? formData.images.every((x) => !x.isPrimary) || img.isPrimary : img.isPrimary,
      })),
      isFeatured: formData.isFeatured,
      isActive: formData.status === 'active',
    };

    onSubmit(payload);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingProduct ? 'Edit Product' : 'Add Product'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4 sm:px-6">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              {editingProduct ? `Edit Product — ${editingProduct.name}` : 'Add New Catalog Product'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Configure catalog metadata, cost &amp; margin, multi-image gallery, variants, and SEO.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close product form"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-stone-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="flex gap-1 overflow-x-auto border-b border-stone-200 bg-stone-50/75 px-5 pt-2 sm:px-6">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`cursor-pointer whitespace-nowrap rounded-t-xl border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                activeTab === tab.id
                  ? 'border-brand-600 bg-white text-brand-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
              {tab.id === 'media' && formData.images.length > 0 && (
                <span className="ml-1.5 rounded-full bg-stone-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                  {formData.images.length}
                </span>
              )}
              {tab.id === 'variants' && formData.variants.length > 0 && (
                <span className="ml-1.5 rounded-full bg-brand-100 px-1.5 py-0.5 text-[10px] font-bold text-brand-700">
                  {formData.variants.length}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Body */}
        <form onSubmit={handleFormSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
            {activeTab === 'general' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <Input
                    label="Product Name *"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Ergonomic Office Chair"
                  />
                  <Input
                    label="Brand"
                    value={formData.brand}
                    onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                    placeholder="e.g. KoraSound, TactilePro"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-4">
                  <Select
                    label="Category *"
                    value={formData.categoryId}
                    onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                    className="sm:col-span-2"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.parentName ? `${c.parentName} -> ${c.name}` : c.name}
                      </option>
                    ))}
                  </Select>
                  <Input
                    label="SKU Code *"
                    value={formData.sku}
                    onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                    placeholder="KM-TEC-003"
                    inputClassName="font-mono uppercase"
                  />
                  <Input
                    label="Barcode (UPC/EAN)"
                    value={formData.barcode}
                    onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
                    placeholder="Optional barcode"
                    inputClassName="font-mono"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <Select
                    label="Catalog Status"
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  >
                    <option value="active">Active (Visible in Storefront)</option>
                    <option value="draft">Draft (Hidden Work-in-Progress)</option>
                    <option value="archived">Archived (Retired / Hidden)</option>
                  </Select>

                  <div className="flex items-end pb-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={formData.isFeatured}
                        onChange={(e) => setFormData({ ...formData, isFeatured: e.target.checked })}
                        className="h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
                      />
                      Featured Pick on Homepage
                    </label>
                  </div>
                </div>

                <Input
                  label="Short Summary"
                  value={formData.shortDescription}
                  onChange={(e) => setFormData({ ...formData, shortDescription: e.target.value })}
                  placeholder="One-sentence summary shown on product cards"
                />

                <Textarea
                  label="Full Description * (min 10 chars)"
                  rows={4}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Detailed specifications, features, and materials..."
                />
              </div>
            )}

            {activeTab === 'pricing' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <Input
                    label="Selling Price *"
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                    placeholder="129.99"
                  />
                  <Input
                    label="Regular / Compare-at Price"
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.compareAtPrice}
                    onChange={(e) => setFormData({ ...formData, compareAtPrice: e.target.value })}
                    placeholder="Optional higher list price"
                  />
                  <Input
                    label="Cost Price (Staff Only)"
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.costPrice}
                    onChange={(e) => setFormData({ ...formData, costPrice: e.target.value })}
                    placeholder="Wholesale unit cost"
                  />
                </div>

                {marginInfo && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900">
                    <span className="font-semibold">Unit Gross Profit Margin:</span>
                    <span className="font-mono font-bold">
                      {formatMoney(marginInfo.profit)} ({marginInfo.pct}%)
                    </span>
                  </div>
                )}

                {hasVariants && (
                  <div className="rounded-xl border border-brand-200 bg-brand-50/70 px-4 py-3 text-xs text-brand-900">
                    This product uses <strong>{formData.variants.length}</strong> sellable variants.
                    Parent inventory automatically totals active variant stock (
                    <strong>{activeVariantsTotalStock} units</strong>). Edit per-variant quantities on
                    the <strong>Variants</strong> tab.
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <Input
                    label="Base Stock Quantity"
                    type="number"
                    min="0"
                    disabled={hasVariants}
                    value={hasVariants ? String(activeVariantsTotalStock) : formData.stockQuantity}
                    onChange={(e) => setFormData({ ...formData, stockQuantity: e.target.value })}
                  />
                  <Input
                    label="Low Stock Alert Threshold"
                    type="number"
                    min="0"
                    value={formData.lowStockThreshold}
                    onChange={(e) =>
                      setFormData({ ...formData, lowStockThreshold: e.target.value })
                    }
                  />
                </div>

                <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Shipping Weight &amp; Dimensions
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-6">
                    <Input
                      label="Weight"
                      type="number"
                      step="0.001"
                      min="0"
                      value={formData.weight}
                      onChange={(e) => setFormData({ ...formData, weight: e.target.value })}
                    />
                    <Select
                      label="Unit"
                      value={formData.weightUnit}
                      onChange={(e) => setFormData({ ...formData, weightUnit: e.target.value })}
                    >
                      <option value="kg">kg</option>
                      <option value="g">g</option>
                      <option value="lb">lb</option>
                      <option value="oz">oz</option>
                    </Select>
                    <Input
                      label="Length"
                      type="number"
                      step="0.1"
                      min="0"
                      value={formData.dimensions.length}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          dimensions: { ...formData.dimensions, length: e.target.value },
                        })
                      }
                    />
                    <Input
                      label="Width"
                      type="number"
                      step="0.1"
                      min="0"
                      value={formData.dimensions.width}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          dimensions: { ...formData.dimensions, width: e.target.value },
                        })
                      }
                    />
                    <Input
                      label="Height"
                      type="number"
                      step="0.1"
                      min="0"
                      value={formData.dimensions.height}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          dimensions: { ...formData.dimensions, height: e.target.value },
                        })
                      }
                    />
                    <Select
                      label="Dim Unit"
                      value={formData.dimensions.unit}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          dimensions: { ...formData.dimensions, unit: e.target.value },
                        })
                      }
                    >
                      <option value="cm">cm</option>
                      <option value="in">in</option>
                    </Select>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'media' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-stone-300 bg-stone-50 p-4 text-center transition-colors hover:border-brand-400 hover:bg-brand-50/40">
                    <Upload className="h-5 w-5 text-brand-600" aria-hidden="true" />
                    <span className="mt-1.5 text-xs font-semibold text-slate-800">
                      {uploadingImage ? 'Uploading...' : 'Upload Product Image(s)'}
                    </span>
                    <span className="mt-0.5 text-[11px] text-slate-500">
                      PNG, JPEG, or WebP up to 2 MB each
                    </span>
                    <input
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleImageFilesSelected}
                      disabled={uploadingImage}
                      className="hidden"
                    />
                  </label>

                  <div className="flex flex-col justify-between rounded-xl border border-stone-200 bg-stone-50/60 p-4">
                    <span className="text-xs font-semibold text-slate-700">
                      Or add hosted image URL
                    </span>
                    <div className="mt-2 flex gap-2">
                      <Input
                        value={newImageUrl}
                        onChange={(e) => setNewImageUrl(e.target.value)}
                        placeholder="https://images.unsplash.com/..."
                        className="flex-1"
                        inputClassName="h-9 text-xs"
                      />
                      <Button type="button" size="sm" variant="outline" onClick={handleAddImageUrl}>
                        <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add
                      </Button>
                    </div>
                  </div>
                </div>

                {formData.images.length === 0 ? (
                  <p className="rounded-xl border border-stone-200 py-8 text-center text-xs text-slate-500">
                    No gallery images added yet. Upload files or paste a URL above.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {formData.images.map((img, idx) => (
                      <div
                        key={`${img.imageUrl}-${idx}`}
                        className="flex flex-wrap items-center gap-3 rounded-xl border border-stone-200 bg-white p-3"
                      >
                        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
                          <SafeImage src={img.imageUrl} alt={img.altText || `Image ${idx + 1}`} />
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-mono text-[11px] text-slate-600">
                              {img.imageUrl}
                            </span>
                            {img.isPrimary && <Badge variant="brand">Primary</Badge>}
                          </div>
                          <Input
                            value={img.altText}
                            onChange={(e) => {
                              const next = [...formData.images];
                              next[idx] = { ...next[idx], altText: e.target.value };
                              setFormData({ ...formData, images: next });
                            }}
                            placeholder="Alt text description"
                            inputClassName="h-8 text-xs"
                          />
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPrimaryImage(idx)}
                            title="Set as primary image"
                            className={`cursor-pointer rounded-lg p-1.5 text-xs ${
                              img.isPrimary
                                ? 'bg-brand-50 text-brand-600'
                                : 'text-slate-400 hover:bg-stone-100 hover:text-slate-700'
                            }`}
                          >
                            <Star className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveImage(idx, -1)}
                            title="Move up"
                            className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-stone-100 disabled:opacity-30"
                          >
                            <ArrowUp className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === formData.images.length - 1}
                            onClick={() => moveImage(idx, 1)}
                            title="Move down"
                            className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-stone-100 disabled:opacity-30"
                          >
                            <ArrowDown className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeImage(idx)}
                            title="Remove image"
                            className="cursor-pointer rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'variants' && (
              <div className="space-y-4">
                {/* Option Axis Builder */}
                <div className="rounded-xl border border-stone-200 bg-stone-50/75 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                        <Layers className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
                        Variant Option Axes
                      </h4>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Define options like Color, Size, or Storage Capacity with comma-separated values.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            variantOptions: [
                              ...prev.variantOptions,
                              { name: '', valuesText: '' },
                            ],
                          }))
                        }
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add Option
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleGenerateVariantMatrix}
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        Generate Matrix
                      </Button>
                    </div>
                  </div>

                  {formData.variantOptions.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {formData.variantOptions.map((opt, idx) => (
                        <div key={idx} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                          <Input
                            value={opt.name}
                            onChange={(e) => {
                              const next = [...formData.variantOptions];
                              next[idx] = { ...next[idx], name: e.target.value };
                              setFormData({ ...formData, variantOptions: next });
                            }}
                            placeholder="Option (e.g. Color)"
                            className="w-full sm:w-40"
                            inputClassName="h-8 text-xs"
                          />
                          <Input
                            value={opt.valuesText}
                            onChange={(e) => {
                              const next = [...formData.variantOptions];
                              next[idx] = { ...next[idx], valuesText: e.target.value };
                              setFormData({ ...formData, variantOptions: next });
                            }}
                            placeholder="Values separated by commas (e.g. Black, Silver)"
                            className="flex-1"
                            inputClassName="h-8 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setFormData({
                                ...formData,
                                variantOptions: formData.variantOptions.filter((_, i) => i !== idx),
                              })
                            }
                            className="cursor-pointer rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                            title="Remove option axis"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Variant SKUs List */}
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Sellable Variant SKUs ({formData.variants.length})
                  </h4>
                  <Button type="button" size="sm" variant="outline" onClick={handleAddManualVariant}>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Manual Variant
                  </Button>
                </div>

                {formData.variants.length === 0 ? (
                  <p className="rounded-xl border border-stone-200 py-6 text-center text-xs text-slate-500">
                    No variants configured — product will sell as a single base SKU.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {formData.variants.map((v, idx) => (
                      <div
                        key={v.id || idx}
                        className="rounded-xl border border-stone-200 bg-white p-3.5 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-900">
                              Variant #{idx + 1}
                            </span>
                            {Object.entries(v.optionValues || {}).map(([k, val]) => (
                              <Badge key={k} variant="neutral">
                                {k}: {val}
                              </Badge>
                            ))}
                          </div>
                          <div className="flex items-center gap-3">
                            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-700">
                              <input
                                type="checkbox"
                                checked={v.isActive}
                                onChange={(e) => {
                                  const next = [...formData.variants];
                                  next[idx] = { ...next[idx], isActive: e.target.checked };
                                  setFormData({ ...formData, variants: next });
                                }}
                                className="h-3.5 w-3.5 rounded border-stone-300 text-brand-600"
                              />
                              Active
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setFormData({
                                  ...formData,
                                  variants: formData.variants.filter((_, i) => i !== idx),
                                })
                              }
                              className="cursor-pointer rounded-lg p-1 text-red-500 hover:bg-red-50"
                              title="Delete variant"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                          <Input
                            label="Title *"
                            value={v.title}
                            onChange={(e) => {
                              const next = [...formData.variants];
                              next[idx] = { ...next[idx], title: e.target.value };
                              setFormData({ ...formData, variants: next });
                            }}
                            inputClassName="h-8 text-xs"
                          />
                          <Input
                            label="SKU *"
                            value={v.sku}
                            onChange={(e) => {
                              const next = [...formData.variants];
                              next[idx] = { ...next[idx], sku: e.target.value };
                              setFormData({ ...formData, variants: next });
                            }}
                            inputClassName="h-8 font-mono text-xs uppercase"
                          />
                          <Input
                            label="Barcode"
                            value={v.barcode}
                            onChange={(e) => {
                              const next = [...formData.variants];
                              next[idx] = { ...next[idx], barcode: e.target.value };
                              setFormData({ ...formData, variants: next });
                            }}
                            inputClassName="h-8 font-mono text-xs"
                          />
                          <Input
                            label="Stock Qty *"
                            type="number"
                            min="0"
                            value={v.stockQuantity}
                            onChange={(e) => {
                              const next = [...formData.variants];
                              next[idx] = { ...next[idx], stockQuantity: e.target.value };
                              setFormData({ ...formData, variants: next });
                            }}
                            inputClassName="h-8 text-xs"
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                          <Input
                            label="Price *"
                            type="number"
                            step="0.01"
                            min="0"
                            value={v.price}
                            onChange={(e) => {
                              const next = [...formData.variants];
                              next[idx] = { ...next[idx], price: e.target.value };
                              setFormData({ ...formData, variants: next });
                            }}
                            inputClassName="h-8 text-xs"
                          />
                          <Input
                            label="Compare Price"
                            type="number"
                            step="0.01"
                            min="0"
                            value={v.compareAtPrice}
                            onChange={(e) => {
                              const next = [...formData.variants];
                              next[idx] = { ...next[idx], compareAtPrice: e.target.value };
                              setFormData({ ...formData, variants: next });
                            }}
                            inputClassName="h-8 text-xs"
                          />
                          <Input
                            label="Cost Price"
                            type="number"
                            step="0.01"
                            min="0"
                            value={v.costPrice}
                            onChange={(e) => {
                              const next = [...formData.variants];
                              next[idx] = { ...next[idx], costPrice: e.target.value };
                              setFormData({ ...formData, variants: next });
                            }}
                            inputClassName="h-8 text-xs"
                          />
                          <Input
                            label="Variant Image URL"
                            value={v.imageUrl}
                            onChange={(e) => {
                              const next = [...formData.variants];
                              next[idx] = { ...next[idx], imageUrl: e.target.value };
                              setFormData({ ...formData, variants: next });
                            }}
                            placeholder="Optional specific image"
                            inputClassName="h-8 text-xs"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'seo' && (
              <div className="space-y-5">
                <div className="rounded-xl border border-stone-200 bg-stone-50/75 p-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Technical &amp; Material Specifications
                    </h4>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setFormData((prev) => ({
                          ...prev,
                          specifications: [...prev.specifications, { name: '', value: '' }],
                        }))
                      }
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add Attribute
                    </Button>
                  </div>

                  {formData.specifications.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-500">
                      Add structured attributes (e.g. Material, Warranty, Dimensions, Care).
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {formData.specifications.map((spec, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <Input
                            value={spec.name}
                            onChange={(e) => {
                              const next = [...formData.specifications];
                              next[idx] = { ...next[idx], name: e.target.value };
                              setFormData({ ...formData, specifications: next });
                            }}
                            placeholder="Attribute (e.g. Material)"
                            className="w-1/3"
                            inputClassName="h-8 text-xs"
                          />
                          <Input
                            value={spec.value}
                            onChange={(e) => {
                              const next = [...formData.specifications];
                              next[idx] = { ...next[idx], value: e.target.value };
                              setFormData({ ...formData, specifications: next });
                            }}
                            placeholder="Value (e.g. CNC 6063 Aluminum)"
                            className="flex-1"
                            inputClassName="h-8 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setFormData({
                                ...formData,
                                specifications: formData.specifications.filter((_, i) => i !== idx),
                              })
                            }
                            className="cursor-pointer rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <Input
                    label={`SEO Title (${formData.seoTitle.length}/180)`}
                    maxLength={180}
                    value={formData.seoTitle}
                    onChange={(e) => setFormData({ ...formData, seoTitle: e.target.value })}
                    placeholder={formData.name || 'Custom browser/search title'}
                  />
                  <Textarea
                    label={`SEO Meta Description (${formData.seoDescription.length}/320)`}
                    maxLength={320}
                    rows={3}
                    value={formData.seoDescription}
                    onChange={(e) => setFormData({ ...formData, seoDescription: e.target.value })}
                    placeholder={formData.shortDescription || 'Compelling summary for search results...'}
                  />

                  <div className="rounded-xl border border-stone-200 bg-white p-3.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Search Snippet Preview
                    </p>
                    <p className="mt-1 truncate text-sm font-semibold text-blue-700">
                      {formData.seoTitle || formData.name || 'Product Title'} · {settings.storeName}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                      {formData.seoDescription ||
                        formData.shortDescription ||
                        'Product description will appear here.'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-2.5 border-t border-stone-200 bg-stone-50/75 px-5 py-3.5 sm:px-6">
            <div className="text-xs text-slate-500">
              Status:{' '}
              <span className="font-semibold capitalize text-slate-800">{formData.status}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Button variant="outline" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={submitting}>
                {editingProduct ? 'Save Changes' : 'Create Product'}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
