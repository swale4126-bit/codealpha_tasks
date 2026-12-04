import { query } from '../config/db.js';

export const DEFAULT_STORE_SETTINGS = {
  storeKey: 'default',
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
  freeShippingThreshold: 100.0,
  orderNumberPrefix: 'KM',
  allowGuestCart: true,
  enableCod: true,
  enableSimulatedCard: true,
  lowStockDefaultThreshold: 5,
  announcementEnabled: true,
  announcementText:
    'Free standard shipping on orders over $100 · Demo Store: Cash on Delivery & Simulated Card Checkout',
  cancellationPolicy:
    'Orders can be cancelled directly from your Order Details page while in pending or confirmed status.',
  returnPolicy:
    'Eligible items may be returned within 30 days of delivery subject to inspection.',
};

function mapSettings(row) {
  if (!row) return { ...DEFAULT_STORE_SETTINGS };
  return {
    id: row.id,
    storeKey: row.store_key,
    storeName: row.store_name,
    storeTagline: row.store_tagline,
    storeDescription: row.store_description,
    supportEmail: row.support_email,
    supportPhone: row.support_phone,
    businessAddress: row.business_address || DEFAULT_STORE_SETTINGS.businessAddress,
    logoUrl: row.logo_url || null,
    currencyCode: row.currency_code,
    locale: row.locale,
    timezone: row.timezone,
    taxRate: Number(row.tax_rate),
    taxInclusive: Boolean(row.tax_inclusive),
    standardShippingFee: Number(row.standard_shipping_fee),
    freeShippingThreshold: Number(row.free_shipping_threshold),
    orderNumberPrefix: row.order_number_prefix,
    allowGuestCart: Boolean(row.allow_guest_cart),
    enableCod: Boolean(row.enable_cod),
    enableSimulatedCard: Boolean(row.enable_simulated_card),
    lowStockDefaultThreshold: Number(row.low_stock_default_threshold),
    announcementEnabled: Boolean(row.announcement_enabled),
    announcementText: row.announcement_text,
    cancellationPolicy: row.cancellation_policy,
    returnPolicy: row.return_policy,
    updatedBy: row.updated_by || null,
    updatedAt: row.updated_at,
  };
}

export async function getStoreSettings(storeKey = 'default', dbClient = null) {
  const exec = dbClient ? dbClient.query.bind(dbClient) : query;
  const res = await exec(`SELECT * FROM store_settings WHERE store_key = $1`, [storeKey]);

  if (res.rows[0]) {
    return mapSettings(res.rows[0]);
  }

  const inserted = await exec(
    `INSERT INTO store_settings (store_key)
     VALUES ($1)
     ON CONFLICT (store_key) DO UPDATE SET updated_at = NOW()
     RETURNING *`,
    [storeKey]
  );
  return mapSettings(inserted.rows[0]);
}

export async function getPublicStoreSettings(storeKey = 'default') {
  const full = await getStoreSettings(storeKey);
  return {
    storeName: full.storeName,
    storeTagline: full.storeTagline,
    storeDescription: full.storeDescription,
    supportEmail: full.supportEmail,
    supportPhone: full.supportPhone,
    businessAddress: full.businessAddress,
    logoUrl: full.logoUrl,
    currencyCode: full.currencyCode,
    locale: full.locale,
    timezone: full.timezone,
    taxRate: full.taxRate,
    taxInclusive: full.taxInclusive,
    standardShippingFee: full.standardShippingFee,
    freeShippingThreshold: full.freeShippingThreshold,
    allowGuestCart: full.allowGuestCart,
    enableCod: full.enableCod,
    enableSimulatedCard: full.enableSimulatedCard,
    announcementEnabled: full.announcementEnabled,
    announcementText: full.announcementText,
    cancellationPolicy: full.cancellationPolicy,
    returnPolicy: full.returnPolicy,
    updatedAt: full.updatedAt,
  };
}

export async function updateStoreSettings(payload, adminUserId, storeKey = 'default') {
  const current = await getStoreSettings(storeKey);

  const next = {
    storeName: payload.storeName ?? current.storeName,
    storeTagline: payload.storeTagline ?? current.storeTagline,
    storeDescription: payload.storeDescription ?? current.storeDescription,
    supportEmail: payload.supportEmail ?? current.supportEmail,
    supportPhone: payload.supportPhone ?? current.supportPhone,
    businessAddress: payload.businessAddress ?? current.businessAddress,
    logoUrl: payload.logoUrl !== undefined ? payload.logoUrl || null : current.logoUrl,
    currencyCode: (payload.currencyCode ?? current.currencyCode).toUpperCase(),
    locale: payload.locale ?? current.locale,
    timezone: payload.timezone ?? current.timezone,
    taxRate: payload.taxRate ?? current.taxRate,
    taxInclusive: payload.taxInclusive ?? current.taxInclusive,
    standardShippingFee: payload.standardShippingFee ?? current.standardShippingFee,
    freeShippingThreshold: payload.freeShippingThreshold ?? current.freeShippingThreshold,
    orderNumberPrefix: (payload.orderNumberPrefix ?? current.orderNumberPrefix).toUpperCase(),
    allowGuestCart: payload.allowGuestCart ?? current.allowGuestCart,
    enableCod: payload.enableCod ?? current.enableCod,
    enableSimulatedCard: payload.enableSimulatedCard ?? current.enableSimulatedCard,
    lowStockDefaultThreshold: payload.lowStockDefaultThreshold ?? current.lowStockDefaultThreshold,
    announcementEnabled: payload.announcementEnabled ?? current.announcementEnabled,
    announcementText: payload.announcementText ?? current.announcementText,
    cancellationPolicy: payload.cancellationPolicy ?? current.cancellationPolicy,
    returnPolicy: payload.returnPolicy ?? current.returnPolicy,
  };

  const res = await query(
    `UPDATE store_settings
     SET store_name                  = $1,
         store_tagline               = $2,
         store_description           = $3,
         support_email               = $4,
         support_phone               = $5,
         business_address            = $6,
         logo_url                    = $7,
         currency_code               = $8,
         locale                      = $9,
         timezone                    = $10,
         tax_rate                    = $11,
         tax_inclusive               = $12,
         standard_shipping_fee       = $13,
         free_shipping_threshold     = $14,
         order_number_prefix         = $15,
         allow_guest_cart            = $16,
         enable_cod                  = $17,
         enable_simulated_card       = $18,
         low_stock_default_threshold = $19,
         announcement_enabled        = $20,
         announcement_text           = $21,
         cancellation_policy         = $22,
         return_policy               = $23,
         updated_by                  = $24
     WHERE store_key = $25
     RETURNING *`,
    [
      next.storeName.trim(),
      next.storeTagline.trim(),
      next.storeDescription.trim(),
      next.supportEmail.trim().toLowerCase(),
      next.supportPhone.trim(),
      JSON.stringify(next.businessAddress),
      next.logoUrl,
      next.currencyCode,
      next.locale.trim(),
      next.timezone.trim(),
      next.taxRate,
      Boolean(next.taxInclusive),
      next.standardShippingFee,
      next.freeShippingThreshold,
      next.orderNumberPrefix,
      Boolean(next.allowGuestCart),
      Boolean(next.enableCod),
      Boolean(next.enableSimulatedCard),
      next.lowStockDefaultThreshold,
      Boolean(next.announcementEnabled),
      next.announcementText.trim(),
      next.cancellationPolicy.trim(),
      next.returnPolicy.trim(),
      adminUserId,
      storeKey,
    ]
  );

  return mapSettings(res.rows[0]);
}
