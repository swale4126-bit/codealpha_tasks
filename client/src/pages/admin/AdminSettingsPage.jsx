import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CreditCard,
  Globe,
  Megaphone,
  RefreshCw,
  Save,
  Sliders,
} from 'lucide-react';
import {
  getAdminSettingsRequest,
  updateAdminSettingsRequest,
} from '../../services/settingsService.js';
import useSettings from '../../hooks/useSettings.js';
import useToast from '../../hooks/useToast.js';
import { extractApiError } from '../../utils/formatters.js';
import Button from '../../components/common/Button.jsx';
import { Input, Select, Textarea } from '../../components/common/FormField.jsx';
import SafeImage from '../../components/common/SafeImage.jsx';
import { ErrorState, LoadingSpinner } from '../../components/common/StateBlocks.jsx';

export default function AdminSettingsPage() {
  const { refreshSettings } = useSettings();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    storeName: '',
    storeTagline: '',
    storeDescription: '',
    supportEmail: '',
    supportPhone: '',
    logoUrl: '',
    street: '',
    city: '',
    state: '',
    postalCode: '',
    country: '',
    currencyCode: 'USD',
    locale: 'en-US',
    timezone: 'America/Chicago',
    taxPercent: '8',
    taxInclusive: false,
    standardShippingFee: '9.99',
    freeShippingThreshold: '100',
    orderNumberPrefix: 'KM',
    lowStockDefaultThreshold: '5',
    allowGuestCart: true,
    enableCod: true,
    enableSimulatedCard: true,
    announcementEnabled: true,
    announcementText: '',
    cancellationPolicy: '',
    returnPolicy: '',
  });

  const loadAdminSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAdminSettingsRequest();
      setForm({
        storeName: data.storeName || '',
        storeTagline: data.storeTagline || '',
        storeDescription: data.storeDescription || '',
        supportEmail: data.supportEmail || '',
        supportPhone: data.supportPhone || '',
        logoUrl: data.logoUrl || '',
        street: data.businessAddress?.street || '',
        city: data.businessAddress?.city || '',
        state: data.businessAddress?.state || '',
        postalCode: data.businessAddress?.postalCode || '',
        country: data.businessAddress?.country || '',
        currencyCode: data.currencyCode || 'USD',
        locale: data.locale || 'en-US',
        timezone: data.timezone || 'America/Chicago',
        taxPercent: String(Number(((data.taxRate || 0) * 100).toFixed(2))),
        taxInclusive: Boolean(data.taxInclusive),
        standardShippingFee: String(data.standardShippingFee ?? 9.99),
        freeShippingThreshold: String(data.freeShippingThreshold ?? 100),
        orderNumberPrefix: data.orderNumberPrefix || 'KM',
        lowStockDefaultThreshold: String(data.lowStockDefaultThreshold ?? 5),
        allowGuestCart: Boolean(data.allowGuestCart),
        enableCod: Boolean(data.enableCod),
        enableSimulatedCard: Boolean(data.enableSimulatedCard),
        announcementEnabled: Boolean(data.announcementEnabled),
        announcementText: data.announcementText || '',
        cancellationPolicy: data.cancellationPolicy || '',
        returnPolicy: data.returnPolicy || '',
      });
    } catch (err) {
      setError(extractApiError(err, 'Failed to load business configuration.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminSettings();
  }, [loadAdminSettings]);

  const handlePaymentToggle = (field, checked) => {
    const nextCod = field === 'enableCod' ? checked : form.enableCod;
    const nextCard = field === 'enableSimulatedCard' ? checked : form.enableSimulatedCard;
    if (!nextCod && !nextCard) {
      toast.error('At least one checkout payment method must stay enabled.');
      return;
    }
    setForm((prev) => ({ ...prev, [field]: checked }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        storeName: form.storeName.trim(),
        storeTagline: form.storeTagline.trim(),
        storeDescription: form.storeDescription.trim(),
        supportEmail: form.supportEmail.trim(),
        supportPhone: form.supportPhone.trim(),
        logoUrl: form.logoUrl.trim() || null,
        businessAddress: {
          street: form.street.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          postalCode: form.postalCode.trim(),
          country: form.country.trim(),
        },
        currencyCode: form.currencyCode.trim().toUpperCase(),
        locale: form.locale.trim(),
        timezone: form.timezone.trim(),
        taxRate: Number((parseFloat(form.taxPercent || '0') / 100).toFixed(4)),
        taxInclusive: form.taxInclusive,
        standardShippingFee: parseFloat(form.standardShippingFee || '0'),
        freeShippingThreshold: parseFloat(form.freeShippingThreshold || '0'),
        orderNumberPrefix: form.orderNumberPrefix.trim().toUpperCase(),
        lowStockDefaultThreshold: parseInt(form.lowStockDefaultThreshold || '5', 10),
        allowGuestCart: form.allowGuestCart,
        enableCod: form.enableCod,
        enableSimulatedCard: form.enableSimulatedCard,
        announcementEnabled: form.announcementEnabled,
        announcementText: form.announcementText.trim(),
        cancellationPolicy: form.cancellationPolicy.trim(),
        returnPolicy: form.returnPolicy.trim(),
      };

      await updateAdminSettingsRequest(payload);
      await refreshSettings();
      toast.success('Store configuration saved and applied across the storefront.');
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save configuration.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading store settings..." />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={loadAdminSettings} />;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Business Configuration
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Configure store identity, tax rules, shipping rates, payment options, and storefront policies without editing code.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={loadAdminSettings}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Reload
          </Button>
          <Button type="submit" size="sm" loading={saving}>
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Save Settings
          </Button>
        </div>
      </div>

      {/* 1. Business Profile & Contact */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-2.5 border-b border-stone-100 pb-3.5">
          <Building2 className="h-4 w-4 text-brand-600" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-slate-900">
            Business Identity &amp; Contact
          </h2>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Store Name"
            required
            value={form.storeName}
            onChange={(e) => setForm({ ...form, storeName: e.target.value })}
          />
          <Input
            label="Hero Tagline"
            required
            value={form.storeTagline}
            onChange={(e) => setForm({ ...form, storeTagline: e.target.value })}
          />
          <Input
            label="Support Email"
            type="email"
            required
            value={form.supportEmail}
            onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
          />
          <Input
            label="Support Phone"
            required
            value={form.supportPhone}
            onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
          />
          <div className="flex items-end gap-3 sm:col-span-2">
            <Input
              label="Logo URL (optional http/https)"
              type="url"
              className="flex-1"
              value={form.logoUrl}
              onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
              placeholder="Leave blank to use default KoraMarket monogram"
            />
            {form.logoUrl && (
              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-stone-200 bg-stone-50">
                <SafeImage src={form.logoUrl} alt={form.storeName} iconSizeClass="h-4 w-4" />
              </div>
            )}
          </div>
          <Textarea
            label="Store Description"
            required
            rows={2}
            className="sm:col-span-2"
            value={form.storeDescription}
            onChange={(e) => setForm({ ...form, storeDescription: e.target.value })}
          />

          <Input
            label="Business Street Address"
            value={form.street}
            onChange={(e) => setForm({ ...form, street: e.target.value })}
          />
          <div className="grid grid-cols-3 gap-2.5">
            <Input
              label="City"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
            />
            <Input
              label="State"
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
            />
            <Input
              label="Postal"
              value={form.postalCode}
              onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
            />
          </div>
        </div>
      </section>

      {/* 2. Localization + Pricing, Shipping & Tax */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-5">
          <div className="flex items-center gap-2.5 border-b border-stone-100 pb-3.5">
            <Globe className="h-4 w-4 text-brand-600" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Currency &amp; Locale
            </h2>
          </div>

          <div className="mt-4 space-y-4">
            <Select
              label="Currency"
              value={form.currencyCode}
              onChange={(e) => setForm({ ...form, currencyCode: e.target.value })}
            >
              <option value="USD">USD — US Dollar ($)</option>
              <option value="EUR">EUR — Euro (€)</option>
              <option value="GBP">GBP — British Pound (£)</option>
              <option value="CAD">CAD — Canadian Dollar (C$)</option>
              <option value="KES">KES — Kenyan Shilling</option>
              <option value="NGN">NGN — Nigerian Naira</option>
            </Select>
            <Input
              label="Formatting Locale"
              value={form.locale}
              onChange={(e) => setForm({ ...form, locale: e.target.value })}
              placeholder="en-US"
            />
            <Input
              label="Store Timezone"
              value={form.timezone}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              placeholder="America/Chicago"
            />
          </div>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-7">
          <div className="flex items-center gap-2.5 border-b border-stone-100 pb-3.5">
            <Sliders className="h-4 w-4 text-brand-600" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Pricing, Tax &amp; Shipping Rules
            </h2>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Tax Rate (%)"
              type="number"
              step="0.01"
              min="0"
              max="50"
              required
              value={form.taxPercent}
              onChange={(e) => setForm({ ...form, taxPercent: e.target.value })}
              hint="e.g. 8 for 8% sales tax"
            />
            <Input
              label="Standard Shipping Fee"
              type="number"
              step="0.01"
              min="0"
              required
              value={form.standardShippingFee}
              onChange={(e) => setForm({ ...form, standardShippingFee: e.target.value })}
            />
            <Input
              label="Free Shipping Threshold"
              type="number"
              step="0.01"
              min="0"
              required
              value={form.freeShippingThreshold}
              onChange={(e) => setForm({ ...form, freeShippingThreshold: e.target.value })}
              hint="Set 0 to disable free-shipping waiver"
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Order Prefix"
                required
                maxLength={12}
                value={form.orderNumberPrefix}
                onChange={(e) => setForm({ ...form, orderNumberPrefix: e.target.value })}
                inputClassName="font-mono uppercase"
              />
              <Input
                label="Default Low-Stock"
                type="number"
                min="0"
                required
                value={form.lowStockDefaultThreshold}
                onChange={(e) => setForm({ ...form, lowStockDefaultThreshold: e.target.value })}
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-xs font-medium text-slate-700 sm:col-span-2">
              <input
                type="checkbox"
                checked={form.taxInclusive}
                onChange={(e) => setForm({ ...form, taxInclusive: e.target.checked })}
                className="h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
              />
              Product prices already include tax (extract tax portion on receipts without adding extra at checkout)
            </label>
          </div>
        </section>
      </div>

      {/* 3. Checkout Payment Options & Policies */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-5">
          <div className="flex items-center gap-2.5 border-b border-stone-100 pb-3.5">
            <CreditCard className="h-4 w-4 text-brand-600" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Checkout &amp; Payment Options
            </h2>
          </div>

          <div className="mt-4 space-y-3.5 text-xs">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-stone-200 p-3 hover:bg-stone-50">
              <input
                type="checkbox"
                checked={form.enableSimulatedCard}
                onChange={(e) => handlePaymentToggle('enableSimulatedCard', e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
              />
              <div>
                <span className="font-bold text-slate-900">Simulated Demo Card (Test Mode)</span>
                <p className="mt-0.5 text-slate-500">
                  Instant test checkout advancing orders directly to confirmed status.
                </p>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-stone-200 p-3 hover:bg-stone-50">
              <input
                type="checkbox"
                checked={form.enableCod}
                onChange={(e) => handlePaymentToggle('enableCod', e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
              />
              <div>
                <span className="font-bold text-slate-900">Cash on Delivery (COD)</span>
                <p className="mt-0.5 text-slate-500">
                  Allows shoppers to place orders payable in cash upon delivery.
                </p>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-stone-200 p-3 hover:bg-stone-50">
              <input
                type="checkbox"
                checked={form.allowGuestCart}
                onChange={(e) => setForm({ ...form, allowGuestCart: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
              />
              <div>
                <span className="font-bold text-slate-900">Allow Guest Cart in Browser</span>
                <p className="mt-0.5 text-slate-500">
                  Visitors can build a local cart before signing in to merge and check out.
                </p>
              </div>
            </label>
          </div>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-7">
          <div className="flex items-center gap-2.5 border-b border-stone-100 pb-3.5">
            <Megaphone className="h-4 w-4 text-brand-600" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Announcement Bar &amp; Store Policies
            </h2>
          </div>

          <div className="mt-4 space-y-4">
            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={form.announcementEnabled}
                onChange={(e) => setForm({ ...form, announcementEnabled: e.target.checked })}
                className="h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
              />
              Display top storefront announcement bar
            </label>

            <Input
              label="Announcement Text"
              maxLength={255}
              value={form.announcementText}
              onChange={(e) => setForm({ ...form, announcementText: e.target.value })}
            />

            <Textarea
              label="Order Cancellation Policy"
              rows={2}
              value={form.cancellationPolicy}
              onChange={(e) => setForm({ ...form, cancellationPolicy: e.target.value })}
            />

            <Textarea
              label="Return Policy Summary"
              rows={2}
              value={form.returnPolicy}
              onChange={(e) => setForm({ ...form, returnPolicy: e.target.value })}
            />
          </div>
        </section>
      </div>

      <div className="flex justify-end">
        <Button type="submit" loading={saving}>
          <Save className="h-4 w-4" aria-hidden="true" />
          Save Business Settings
        </Button>
      </div>
    </form>
  );
}
