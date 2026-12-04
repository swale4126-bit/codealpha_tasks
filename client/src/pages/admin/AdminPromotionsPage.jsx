import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, RefreshCw, Tag, X } from 'lucide-react';
import {
  createAdminCoupon,
  getAdminCoupons,
  updateAdminCoupon,
} from '../../services/adminService.js';
import useSettings from '../../hooks/useSettings.js';
import useToast from '../../hooks/useToast.js';
import { extractApiError, formatDate } from '../../utils/formatters.js';
import Badge from '../../components/common/Badge.jsx';
import Button from '../../components/common/Button.jsx';
import { Input, Select } from '../../components/common/FormField.jsx';
import { EmptyState, ErrorState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';

const EMPTY_FORM = {
  code: '',
  description: '',
  discountType: 'percentage',
  discountValue: '10',
  minOrderAmount: '0',
  maxDiscountAmount: '',
  usageLimit: '',
  isActive: true,
};

export default function AdminPromotionsPage() {
  const { formatMoney } = useSettings();
  const toast = useToast();

  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await getAdminCoupons();
      setCoupons(list || []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load promo codes.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  const openCreateModal = () => {
    setEditingCoupon(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (coupon) => {
    setEditingCoupon(coupon);
    setForm({
      code: coupon.code,
      description: coupon.description || '',
      discountType: coupon.discountType,
      discountValue: String(coupon.discountValue ?? 0),
      minOrderAmount: String(coupon.minOrderAmount ?? 0),
      maxDiscountAmount:
        coupon.maxDiscountAmount !== null && coupon.maxDiscountAmount !== undefined
          ? String(coupon.maxDiscountAmount)
          : '',
      usageLimit:
        coupon.usageLimit !== null && coupon.usageLimit !== undefined
          ? String(coupon.usageLimit)
          : '',
      isActive: Boolean(coupon.isActive),
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        description: form.description.trim() || null,
        discountType: form.discountType,
        discountValue: form.discountType === 'free_shipping' ? 0 : Number(form.discountValue || 0),
        minOrderAmount: Number(form.minOrderAmount || 0),
        maxDiscountAmount:
          form.maxDiscountAmount !== '' ? Number(form.maxDiscountAmount) : null,
        usageLimit: form.usageLimit !== '' ? Number(form.usageLimit) : null,
        isActive: form.isActive,
      };

      if (editingCoupon) {
        const updated = await updateAdminCoupon(editingCoupon.id, payload);
        toast.success(`Promo code "${updated.code}" updated.`);
      } else {
        const created = await createAdminCoupon(payload);
        toast.success(`Promo code "${created.code}" created.`);
      }
      setModalOpen(false);
      await loadCoupons();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not save promo code.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (coupon) => {
    try {
      const updated = await updateAdminCoupon(coupon.id, { isActive: !coupon.isActive });
      setCoupons((prev) => prev.map((c) => (c.id === coupon.id ? updated : c)));
      toast.success(
        `Promo "${updated.code}" is now ${updated.isActive ? 'active' : 'paused'}.`
      );
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update coupon status.'));
    }
  };

  const formatBenefit = (coupon) => {
    if (coupon.discountType === 'percentage') return `${coupon.discountValue}% Off`;
    if (coupon.discountType === 'free_shipping') return 'Free Shipping';
    return `${formatMoney(coupon.discountValue)} Off`;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Promotions &amp; Coupons
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Configure storefront promo codes, discount rules, minimum order thresholds, and caps.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadCoupons}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
          <Button size="sm" onClick={openCreateModal}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New Promo Code
          </Button>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading promo codes..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadCoupons} />
      ) : coupons.length === 0 ? (
        <EmptyState
          icon={Tag}
          title="No promo codes yet"
          description="Create discount codes to reward customers during cart and checkout."
          action={
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-3.5 w-3.5" /> Create Promo Code
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 bg-stone-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Benefit</th>
                  <th className="px-4 py-3">Rules</th>
                  <th className="px-4 py-3">Redemptions</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-slate-700">
                {coupons.map((coupon) => (
                  <tr key={coupon.id} className="hover:bg-stone-50/60">
                    <td className="px-4 py-3">
                      <span className="rounded-lg bg-brand-50 px-2.5 py-1 font-mono text-xs font-bold text-brand-700">
                        {coupon.code}
                      </span>
                      {coupon.description && (
                        <p className="mt-1 text-[11px] text-slate-500">{coupon.description}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {formatBenefit(coupon)}
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-600">
                      <p>Min order: {formatMoney(coupon.minOrderAmount)}</p>
                      {coupon.maxDiscountAmount != null && (
                        <p>Max cap: {formatMoney(coupon.maxDiscountAmount)}</p>
                      )}
                      <p className="text-slate-400">Created {formatDate(coupon.createdAt)}</p>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                      {coupon.usageCount}
                      {coupon.usageLimit != null ? ` / ${coupon.usageLimit}` : ' / ∞'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={coupon.isActive ? 'success' : 'neutral'}>
                        {coupon.isActive ? 'Active' : 'Paused'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button size="sm" variant="ghost" onClick={() => openEditModal(coupon)}>
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleToggleActive(coupon)}
                        >
                          {coupon.isActive ? 'Pause' : 'Activate'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editingCoupon ? `Edit ${editingCoupon.code}` : 'Create Promo Code'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Promo Code"
                  required
                  value={form.code}
                  onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                  placeholder="SPRING15"
                  inputClassName="h-9 font-mono uppercase text-xs"
                />
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Discount Type</label>
                  <Select
                    value={form.discountType}
                    onChange={(e) => setForm((p) => ({ ...p, discountType: e.target.value }))}
                    selectClassName="h-9 text-xs"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed_amount">Fixed Amount ($)</option>
                    <option value="free_shipping">Free Shipping</option>
                  </Select>
                </div>
              </div>

              <Input
                label="Description (shown in cart)"
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="10% off orders over $50"
                inputClassName="h-9 text-xs"
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  disabled={form.discountType === 'free_shipping'}
                  label={
                    form.discountType === 'percentage' ? 'Discount (%)' : 'Discount Value'
                  }
                  value={form.discountValue}
                  onChange={(e) => setForm((p) => ({ ...p, discountValue: e.target.value }))}
                  inputClassName="h-9 text-xs"
                />
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  label="Minimum Order Subtotal"
                  value={form.minOrderAmount}
                  onChange={(e) => setForm((p) => ({ ...p, minOrderAmount: e.target.value }))}
                  inputClassName="h-9 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  label="Max Discount Cap (optional)"
                  value={form.maxDiscountAmount}
                  onChange={(e) => setForm((p) => ({ ...p, maxDiscountAmount: e.target.value }))}
                  placeholder="No cap"
                  inputClassName="h-9 text-xs"
                />
                <Input
                  type="number"
                  min={1}
                  label="Usage Limit (optional)"
                  value={form.usageLimit}
                  onChange={(e) => setForm((p) => ({ ...p, usageLimit: e.target.value }))}
                  placeholder="Unlimited"
                  inputClassName="h-9 text-xs"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="rounded border-stone-300 text-brand-600 focus:ring-brand-500"
                />
                <span className="font-semibold text-slate-700">Active and redeemable</span>
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={saving}>
                {editingCoupon ? 'Save Changes' : 'Create Promo Code'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
