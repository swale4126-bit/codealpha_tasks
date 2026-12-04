import { useCallback, useEffect, useMemo, useState } from 'react';
import { StoreSettingsContext } from './contexts.js';
import { getPublicSettingsRequest } from '../services/settingsService.js';
import { formatCurrency } from '../utils/formatters.js';

const DEFAULT_PUBLIC_SETTINGS = {
  storeName: 'KoraMarket',
  storeTagline: 'Thoughtful design for work, home, and daily life.',
  storeDescription:
    'Thoughtfully curated electronics, ergonomic workspace tools, minimalist home goods, and everyday essentials—built with transparent pricing and dependable order tracking.',
  supportEmail: 'support@koramarket.com',
  supportPhone: '+1-555-0100',
  businessAddress: {
    street: '300 Congress Ave',
    city: 'Austin',
    state: 'TX',
    postalCode: '78701',
    country: 'United States',
  },
  logoUrl: null,
  currencyCode: 'USD',
  locale: 'en-US',
  timezone: 'America/Chicago',
  taxRate: 0.08,
  taxInclusive: false,
  standardShippingFee: 9.99,
  freeShippingThreshold: 100,
  allowGuestCart: true,
  enableCod: true,
  enableSimulatedCard: true,
  announcementEnabled: true,
  announcementText:
    'Free standard shipping on orders over $100 · Demo Store: Cash on Delivery & Simulated Card Checkout',
  cancellationPolicy:
    'Orders can be cancelled directly from your Order Details page while in pending or confirmed status.',
  returnPolicy:
    'Eligible items may be returned within 30 days of delivery subject to inspection.',
};

export function StoreSettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_PUBLIC_SETTINGS);
  const [loading, setLoading] = useState(true);

  const refreshSettings = useCallback(async () => {
    try {
      const live = await getPublicSettingsRequest();
      setSettings((prev) => ({ ...prev, ...live }));
      return live;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  const formatMoney = useCallback(
    (amount) => formatCurrency(amount, settings.currencyCode, settings.locale),
    [settings.currencyCode, settings.locale]
  );

  const taxPercentLabel = useMemo(() => {
    const pct = Number(((settings.taxRate || 0) * 100).toFixed(2));
    return `${pct}%${settings.taxInclusive ? ' incl.' : ''}`;
  }, [settings.taxRate, settings.taxInclusive]);

  const value = useMemo(
    () => ({
      settings,
      loading,
      refreshSettings,
      formatMoney,
      taxPercentLabel,
    }),
    [settings, loading, refreshSettings, formatMoney, taxPercentLabel]
  );

  return (
    <StoreSettingsContext.Provider value={value}>{children}</StoreSettingsContext.Provider>
  );
}
