-- ============================================================================
-- Migration 001: Business Configuration Table (store_settings)
-- Phase 4 — Business Configuration & Future SaaS Tenant Boundary Prep
-- ============================================================================

BEGIN;

-- Reuse existing set_updated_at() trigger function (create safely if absent)
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS store_settings (
    id                          SERIAL PRIMARY KEY,
    store_key                   VARCHAR(64)    NOT NULL UNIQUE DEFAULT 'default',

    -- Business Identity & Contact
    store_name                  VARCHAR(120)   NOT NULL DEFAULT 'KoraMarket',
    store_tagline               VARCHAR(200)   NOT NULL DEFAULT 'Thoughtful design for work, home, and daily life.',
    store_description           TEXT           NOT NULL DEFAULT 'Thoughtfully curated electronics, ergonomic workspace tools, minimalist home goods, and everyday essentials—built with transparent pricing and dependable order tracking.',
    support_email               VARCHAR(255)   NOT NULL DEFAULT 'support@koramarket.com',
    support_phone               VARCHAR(40)    NOT NULL DEFAULT '+1-555-0100',
    business_address            JSONB          NOT NULL DEFAULT '{"street":"300 Congress Ave","city":"Austin","state":"TX","postalCode":"78701","country":"United States"}'::jsonb,
    logo_url                    TEXT,

    -- Localization
    currency_code               VARCHAR(10)    NOT NULL DEFAULT 'USD',
    locale                      VARCHAR(20)    NOT NULL DEFAULT 'en-US',
    timezone                    VARCHAR(64)    NOT NULL DEFAULT 'America/Chicago',

    -- Tax & Shipping Rules
    tax_rate                    NUMERIC(6, 4)  NOT NULL DEFAULT 0.0800,
    tax_inclusive               BOOLEAN        NOT NULL DEFAULT FALSE,
    standard_shipping_fee       NUMERIC(10, 2) NOT NULL DEFAULT 9.99,
    free_shipping_threshold     NUMERIC(10, 2) NOT NULL DEFAULT 100.00,

    -- Order & Checkout Rules
    order_number_prefix         VARCHAR(16)    NOT NULL DEFAULT 'KM',
    allow_guest_cart            BOOLEAN        NOT NULL DEFAULT TRUE,
    enable_cod                  BOOLEAN        NOT NULL DEFAULT TRUE,
    enable_simulated_card       BOOLEAN        NOT NULL DEFAULT TRUE,
    low_stock_default_threshold INTEGER        NOT NULL DEFAULT 5,

    -- Policies & Storefront Banner
    announcement_enabled        BOOLEAN        NOT NULL DEFAULT TRUE,
    announcement_text           VARCHAR(255)   NOT NULL DEFAULT 'Free standard shipping on orders over $100 · Demo Store: Cash on Delivery & Simulated Card Checkout',
    cancellation_policy         TEXT           NOT NULL DEFAULT 'Orders can be cancelled directly from your Order Details page while in pending or confirmed status.',
    return_policy               TEXT           NOT NULL DEFAULT 'Eligible items may be returned within 30 days of delivery subject to inspection.',

    -- Audit
    updated_by                  INTEGER        REFERENCES users(id) ON DELETE SET NULL,
    created_at                  TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_store_settings_tax_rate CHECK (tax_rate >= 0 AND tax_rate <= 0.50),
    CONSTRAINT chk_store_settings_shipping_fee CHECK (standard_shipping_fee >= 0),
    CONSTRAINT chk_store_settings_free_threshold CHECK (free_shipping_threshold >= 0),
    CONSTRAINT chk_store_settings_low_stock CHECK (low_stock_default_threshold >= 0),
    CONSTRAINT chk_store_settings_payment_method CHECK (enable_cod = TRUE OR enable_simulated_card = TRUE)
);

DROP TRIGGER IF EXISTS trg_store_settings_updated_at ON store_settings;
CREATE TRIGGER trg_store_settings_updated_at
    BEFORE UPDATE ON store_settings
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();

-- Seed the initial default store record idempotently
INSERT INTO store_settings (store_key)
VALUES ('default')
ON CONFLICT (store_key) DO NOTHING;

COMMIT;
