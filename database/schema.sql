-- ============================================================================
-- KoraMarket — PostgreSQL 16 Normalized Database Schema (3NF)
-- Phase 3: Database Design & Implementation
-- ============================================================================
-- Entities (11 tables):
--   1. users            2. addresses         3. categories
--   4. products         5. product_images    6. carts
--   7. cart_items       8. orders            9. order_items
--  10. payments        11. reviews
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- Shared Trigger Function: automatically refresh updated_at on row updates
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 1. USERS — Customer and Administrator accounts
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id                            SERIAL PRIMARY KEY,
    full_name                     VARCHAR(120) NOT NULL,
    email                         VARCHAR(255) NOT NULL UNIQUE,
    password_hash                 VARCHAR(255) NOT NULL,
    phone                         VARCHAR(30),
    role                          VARCHAR(20)  NOT NULL DEFAULT 'customer',
    permissions                   JSONB        NOT NULL DEFAULT '[]'::jsonb,
    is_active                     BOOLEAN      NOT NULL DEFAULT TRUE,
    email_verified                BOOLEAN      NOT NULL DEFAULT FALSE,
    verification_token_hash       VARCHAR(128),
    verification_token_expires_at TIMESTAMPTZ,
    verified_at                   TIMESTAMPTZ,
    reset_token_hash              VARCHAR(128),
    reset_token_expires_at        TIMESTAMPTZ,
    last_login_at                 TIMESTAMPTZ,
    admin_notes                   TEXT,
    created_at                    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at                    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_users_role CHECK (role IN ('customer', 'staff', 'manager', 'admin')),
    CONSTRAINT chk_users_email_lowercase CHECK (email = LOWER(email))
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);

-- ----------------------------------------------------------------------------
-- 2. ADDRESSES — Reusable customer shipping addresses (1:N with users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS addresses (
    id              SERIAL PRIMARY KEY,
    user_id         INTEGER      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label           VARCHAR(50)  DEFAULT 'Home',
    recipient_name  VARCHAR(120) NOT NULL,
    phone           VARCHAR(30)  NOT NULL,
    street_line1    VARCHAR(255) NOT NULL,
    street_line2    VARCHAR(255),
    city            VARCHAR(100) NOT NULL,
    state           VARCHAR(100) NOT NULL,
    postal_code     VARCHAR(30)  NOT NULL,
    country         VARCHAR(100) NOT NULL DEFAULT 'United States',
    is_default      BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Partial unique index: guarantees at most ONE default address per user
CREATE UNIQUE INDEX IF NOT EXISTS uq_addresses_one_default_per_user
    ON addresses (user_id)
    WHERE is_default = TRUE;

CREATE INDEX IF NOT EXISTS idx_addresses_user_id ON addresses (user_id);

-- ----------------------------------------------------------------------------
-- 3. CATEGORIES — Product catalog departments
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
    id              SERIAL PRIMARY KEY,
    parent_id       INTEGER      REFERENCES categories(id) ON DELETE SET NULL,
    name            VARCHAR(100) NOT NULL UNIQUE,
    slug            VARCHAR(120) NOT NULL UNIQUE,
    description     TEXT,
    image_url       TEXT,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_categories_not_self_parent CHECK (parent_id IS NULL OR parent_id <> id)
);

CREATE INDEX IF NOT EXISTS idx_categories_parent_id ON categories (parent_id);

-- ----------------------------------------------------------------------------
-- 4. PRODUCTS — Storefront catalog with inventory & soft-delete safeguards
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
    id                  SERIAL PRIMARY KEY,
    category_id         INTEGER        NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    name                VARCHAR(180)   NOT NULL,
    slug                VARCHAR(200)   NOT NULL UNIQUE,
    sku                 VARCHAR(64)    NOT NULL UNIQUE,
    barcode             VARCHAR(64),
    brand               VARCHAR(120),
    short_description   VARCHAR(300),
    description         TEXT           NOT NULL,
    price               NUMERIC(10, 2) NOT NULL,
    compare_at_price    NUMERIC(10, 2),
    cost_price          NUMERIC(10, 2),
    stock_quantity      INTEGER        NOT NULL DEFAULT 0,
    low_stock_threshold INTEGER        NOT NULL DEFAULT 5,
    status              VARCHAR(20)    NOT NULL DEFAULT 'active',
    weight              NUMERIC(10, 3),
    weight_unit         VARCHAR(10)    NOT NULL DEFAULT 'kg',
    dimensions          JSONB,
    seo_title           VARCHAR(180),
    seo_description     VARCHAR(320),
    specifications      JSONB          NOT NULL DEFAULT '[]'::jsonb,
    variant_options     JSONB          NOT NULL DEFAULT '[]'::jsonb,
    has_variants        BOOLEAN        NOT NULL DEFAULT FALSE,
    is_featured         BOOLEAN        NOT NULL DEFAULT FALSE,
    is_active           BOOLEAN        NOT NULL DEFAULT TRUE,
    deleted_at          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_products_price_non_negative CHECK (price >= 0),
    CONSTRAINT chk_products_compare_price CHECK (compare_at_price IS NULL OR compare_at_price >= price),
    CONSTRAINT chk_products_cost_price CHECK (cost_price IS NULL OR cost_price >= 0),
    CONSTRAINT chk_products_stock_non_negative CHECK (stock_quantity >= 0),
    CONSTRAINT chk_products_low_stock_non_negative CHECK (low_stock_threshold >= 0),
    CONSTRAINT chk_products_status CHECK (status IN ('draft', 'active', 'archived')),
    CONSTRAINT chk_products_weight CHECK (weight IS NULL OR weight >= 0),
    CONSTRAINT chk_products_weight_unit CHECK (weight_unit IN ('kg', 'g', 'lb', 'oz'))
);

CREATE INDEX IF NOT EXISTS idx_products_category_id ON products (category_id);
CREATE INDEX IF NOT EXISTS idx_products_active_price ON products (is_active, price);
CREATE INDEX IF NOT EXISTS idx_products_created_at_desc ON products (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_featured ON products (is_featured) WHERE is_featured = TRUE AND is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_products_status ON products (status);
CREATE INDEX IF NOT EXISTS idx_products_brand ON products (brand) WHERE brand IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_products_barcode ON products (barcode) WHERE barcode IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 5. PRODUCT_IMAGES — Multi-image product galleries (1:N with products)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_images (
    id              SERIAL PRIMARY KEY,
    product_id      INTEGER      NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    image_url       TEXT         NOT NULL,
    alt_text        VARCHAR(200),
    is_primary      BOOLEAN      NOT NULL DEFAULT FALSE,
    sort_order      INTEGER      NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_product_images_sort_order CHECK (sort_order >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_product_images_one_primary
    ON product_images (product_id)
    WHERE is_primary = TRUE;

CREATE INDEX IF NOT EXISTS idx_product_images_product_id ON product_images (product_id, sort_order);

-- ----------------------------------------------------------------------------
-- 5B. PRODUCT_VARIANTS — Sellable SKU variations (size, color, storage, etc.)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_variants (
    id                  SERIAL PRIMARY KEY,
    product_id          INTEGER        NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    sku                 VARCHAR(64)    NOT NULL UNIQUE,
    barcode             VARCHAR(64),
    title               VARCHAR(180)   NOT NULL,
    option_values       JSONB          NOT NULL DEFAULT '{}'::jsonb,
    price               NUMERIC(10, 2) NOT NULL,
    compare_at_price    NUMERIC(10, 2),
    cost_price          NUMERIC(10, 2),
    stock_quantity      INTEGER        NOT NULL DEFAULT 0,
    low_stock_threshold INTEGER        NOT NULL DEFAULT 5,
    image_url           TEXT,
    is_active           BOOLEAN        NOT NULL DEFAULT TRUE,
    sort_order          INTEGER        NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_variant_price_non_negative CHECK (price >= 0),
    CONSTRAINT chk_variant_compare_price CHECK (compare_at_price IS NULL OR compare_at_price >= price),
    CONSTRAINT chk_variant_cost_price CHECK (cost_price IS NULL OR cost_price >= 0),
    CONSTRAINT chk_variant_stock_non_negative CHECK (stock_quantity >= 0),
    CONSTRAINT chk_variant_low_stock_non_negative CHECK (low_stock_threshold >= 0),
    CONSTRAINT chk_variant_sort_order CHECK (sort_order >= 0)
);

CREATE INDEX IF NOT EXISTS idx_product_variants_product_id ON product_variants (product_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_product_variants_sku ON product_variants (sku);

-- ----------------------------------------------------------------------------
-- 5C. COUPONS — Promotional discount codes
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS coupons (
    id                  SERIAL PRIMARY KEY,
    code                VARCHAR(40)    NOT NULL UNIQUE,
    description         VARCHAR(255),
    discount_type       VARCHAR(20)    NOT NULL,
    discount_value      NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    min_order_amount    NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    max_discount_amount NUMERIC(10, 2),
    usage_limit         INTEGER,
    usage_count         INTEGER        NOT NULL DEFAULT 0,
    starts_at           TIMESTAMPTZ,
    expires_at          TIMESTAMPTZ,
    is_active           BOOLEAN        NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_coupons_type CHECK (discount_type IN ('percentage', 'fixed_amount', 'free_shipping')),
    CONSTRAINT chk_coupons_value CHECK (discount_value >= 0),
    CONSTRAINT chk_coupons_min_order CHECK (min_order_amount >= 0),
    CONSTRAINT chk_coupons_max_disc CHECK (max_discount_amount IS NULL OR max_discount_amount >= 0),
    CONSTRAINT chk_coupons_usage_limit CHECK (usage_limit IS NULL OR usage_limit >= 1),
    CONSTRAINT chk_coupons_usage_count CHECK (usage_count >= 0)
);

CREATE INDEX IF NOT EXISTS idx_coupons_code_active ON coupons (code) WHERE is_active = TRUE;

-- ----------------------------------------------------------------------------
-- 6. CARTS — Persistent active cart container (1:1 with users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS carts (
    id              SERIAL PRIMARY KEY,
    user_id         INTEGER      NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    coupon_id       INTEGER      REFERENCES coupons(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 7. CART_ITEMS — Junction table resolving M:N between carts and products/variants
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cart_items (
    id              SERIAL PRIMARY KEY,
    cart_id         INTEGER      NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
    product_id      INTEGER      NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    variant_id      INTEGER      REFERENCES product_variants(id) ON DELETE CASCADE,
    quantity        INTEGER      NOT NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_cart_items_quantity_positive CHECK (quantity > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cart_items_cart_product_no_variant
    ON cart_items (cart_id, product_id)
    WHERE variant_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_cart_items_cart_product_variant
    ON cart_items (cart_id, product_id, variant_id)
    WHERE variant_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cart_items_cart_id ON cart_items (cart_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_product_id ON cart_items (product_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_variant_id ON cart_items (variant_id);

-- ----------------------------------------------------------------------------
-- 8. ORDERS — Immutable customer order headers with shipping address snapshot
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS orders (
    id                          SERIAL PRIMARY KEY,
    order_number                VARCHAR(40)    NOT NULL UNIQUE,
    user_id                     INTEGER        NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    idempotency_key             VARCHAR(120),
    coupon_id                   INTEGER        REFERENCES coupons(id) ON DELETE SET NULL,
    coupon_code                 VARCHAR(40),
    status                      VARCHAR(25)    NOT NULL DEFAULT 'pending',
    fulfillment_status          VARCHAR(30)    NOT NULL DEFAULT 'unfulfilled',
    return_status               VARCHAR(30)    NOT NULL DEFAULT 'none',
    subtotal                    NUMERIC(10, 2) NOT NULL,
    discount_amount             NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    shipping_fee                NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    tax_amount                  NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    total_amount                NUMERIC(10, 2) NOT NULL,
    shipping_address_snapshot   JSONB          NOT NULL,
    notes                       TEXT,
    created_at                  TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_orders_status CHECK (
        status IN ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled')
    ),
    CONSTRAINT chk_orders_fulfillment_status CHECK (
        fulfillment_status IN ('unfulfilled', 'partially_fulfilled', 'fulfilled', 'returned', 'cancelled')
    ),
    CONSTRAINT chk_orders_return_status CHECK (
        return_status IN ('none', 'requested', 'approved', 'received', 'refunded', 'rejected')
    ),
    CONSTRAINT chk_orders_amounts_non_negative CHECK (
        subtotal >= 0 AND discount_amount >= 0 AND shipping_fee >= 0 AND tax_amount >= 0 AND total_amount >= 0
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_user_idempotency
    ON orders (user_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_user_id_created ON orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders (status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 9. ORDER_ITEMS — Frozen order line items (ON DELETE RESTRICT protects history)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_items (
    id                       SERIAL PRIMARY KEY,
    order_id                 INTEGER        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id               INTEGER        NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    variant_id               INTEGER        REFERENCES product_variants(id) ON DELETE SET NULL,
    product_name_snapshot    VARCHAR(180)   NOT NULL,
    product_sku_snapshot     VARCHAR(64)    NOT NULL,
    variant_title_snapshot   VARCHAR(180),
    variant_options_snapshot JSONB,
    product_image_snapshot   TEXT,
    unit_price_snapshot      NUMERIC(10, 2) NOT NULL,
    quantity                 INTEGER        NOT NULL,
    line_total               NUMERIC(10, 2) NOT NULL,

    CONSTRAINT chk_order_items_price_non_negative CHECK (unit_price_snapshot >= 0),
    CONSTRAINT chk_order_items_quantity_positive CHECK (quantity > 0),
    CONSTRAINT chk_order_items_line_total_non_negative CHECK (line_total >= 0)
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON order_items (product_id);
CREATE INDEX IF NOT EXISTS idx_order_items_variant_id ON order_items (variant_id);

-- ----------------------------------------------------------------------------
-- 10. PAYMENTS & PAYMENT_ATTEMPTS — Financial collection, COD & refunds
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
    id              SERIAL PRIMARY KEY,
    order_id        INTEGER        NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
    payment_method  VARCHAR(30)    NOT NULL,
    payment_status  VARCHAR(30)    NOT NULL DEFAULT 'pending',
    amount          NUMERIC(10, 2) NOT NULL,
    refunded_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    transaction_ref VARCHAR(100)   UNIQUE,
    collected_by    INTEGER        REFERENCES users(id) ON DELETE SET NULL,
    collected_at    TIMESTAMPTZ,
    notes           TEXT,
    paid_at         TIMESTAMPTZ,
    created_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_payments_method CHECK (payment_method IN ('cash_on_delivery', 'simulated_card')),
    CONSTRAINT chk_payments_status CHECK (
        payment_status IN (
            'pending', 'authorized', 'paid', 'collected',
            'partially_refunded', 'refunded', 'failed', 'voided', 'simulated_paid'
        )
    ),
    CONSTRAINT chk_payments_amount_non_negative CHECK (amount >= 0 AND refunded_amount >= 0)
);

CREATE INDEX IF NOT EXISTS idx_payments_status ON payments (payment_status);

CREATE TABLE IF NOT EXISTS payment_attempts (
    id                 SERIAL PRIMARY KEY,
    order_id           INTEGER        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    payment_method     VARCHAR(30)    NOT NULL,
    attempt_number     INTEGER        NOT NULL DEFAULT 1,
    status             VARCHAR(30)    NOT NULL,
    amount             NUMERIC(10, 2) NOT NULL,
    provider_reference VARCHAR(120),
    actor_user_id      INTEGER        REFERENCES users(id) ON DELETE SET NULL,
    notes              TEXT,
    created_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_pa_attempt_pos CHECK (attempt_number >= 1),
    CONSTRAINT chk_pa_amount_non_neg CHECK (amount >= 0),
    CONSTRAINT chk_pa_status CHECK (
        status IN (
            'pending', 'authorized', 'paid', 'collected',
            'refunded', 'failed', 'voided', 'simulated_paid'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_payment_attempts_order ON payment_attempts (order_id, attempt_number DESC);

-- ----------------------------------------------------------------------------
-- 10B. SHIPMENTS & SHIPMENT_ITEMS — Dispatch & split-fulfillment tracking
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS shipments (
    id              SERIAL PRIMARY KEY,
    order_id        INTEGER      NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    shipment_number VARCHAR(40)  NOT NULL UNIQUE,
    carrier         VARCHAR(80),
    tracking_number VARCHAR(120),
    tracking_url    TEXT,
    location_id     INTEGER      REFERENCES inventory_locations(id) ON DELETE SET NULL,
    status          VARCHAR(30)  NOT NULL DEFAULT 'preparing',
    notes           TEXT,
    shipped_at      TIMESTAMPTZ,
    delivered_at    TIMESTAMPTZ,
    created_by      INTEGER      REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_shipments_status CHECK (
        status IN ('preparing', 'packed', 'shipped', 'in_transit', 'delivered', 'returned')
    )
);

CREATE INDEX IF NOT EXISTS idx_shipments_order ON shipments (order_id);

CREATE TABLE IF NOT EXISTS shipment_items (
    id            SERIAL PRIMARY KEY,
    shipment_id   INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
    order_item_id INTEGER NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
    quantity      INTEGER NOT NULL,

    CONSTRAINT chk_shipment_items_qty_pos CHECK (quantity > 0)
);

CREATE INDEX IF NOT EXISTS idx_shipment_items_shipment ON shipment_items (shipment_id);
CREATE INDEX IF NOT EXISTS idx_shipment_items_order_item ON shipment_items (order_item_id);

-- ----------------------------------------------------------------------------
-- 10C. RETURNS & RETURN_ITEMS — Customer RMA, inspection & refund workflow
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS returns (
    id                  SERIAL PRIMARY KEY,
    rma_number          VARCHAR(40)    NOT NULL UNIQUE,
    order_id            INTEGER        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    user_id             INTEGER        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status              VARCHAR(30)    NOT NULL DEFAULT 'requested',
    reason              VARCHAR(150)   NOT NULL,
    customer_notes      TEXT,
    admin_notes         TEXT,
    refund_amount       NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    restock_location_id INTEGER        REFERENCES inventory_locations(id) ON DELETE SET NULL,
    restock_condition   VARCHAR(20)    NOT NULL DEFAULT 'sellable',
    reviewed_by         INTEGER        REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at         TIMESTAMPTZ,
    refunded_at         TIMESTAMPTZ,
    created_at          TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_returns_status CHECK (
        status IN ('requested', 'approved', 'received', 'refunded', 'rejected')
    ),
    CONSTRAINT chk_returns_refund_non_neg CHECK (refund_amount >= 0),
    CONSTRAINT chk_returns_condition CHECK (restock_condition IN ('sellable', 'damaged'))
);

CREATE INDEX IF NOT EXISTS idx_returns_order ON returns (order_id);
CREATE INDEX IF NOT EXISTS idx_returns_user ON returns (user_id);
CREATE INDEX IF NOT EXISTS idx_returns_status ON returns (status);

CREATE TABLE IF NOT EXISTS return_items (
    id                 SERIAL PRIMARY KEY,
    return_id          INTEGER        NOT NULL REFERENCES returns(id) ON DELETE CASCADE,
    order_item_id      INTEGER        NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
    quantity           INTEGER        NOT NULL,
    unit_refund_amount NUMERIC(10, 2) NOT NULL,

    CONSTRAINT chk_return_items_qty_pos CHECK (quantity > 0),
    CONSTRAINT chk_return_items_unit_refund CHECK (unit_refund_amount >= 0)
);

CREATE INDEX IF NOT EXISTS idx_return_items_return ON return_items (return_id);
CREATE INDEX IF NOT EXISTS idx_return_items_order_item ON return_items (order_item_id);

-- ----------------------------------------------------------------------------
-- 11. REVIEWS — Customer ratings & reviews (M:N unique per user + product)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reviews (
    id              SERIAL PRIMARY KEY,
    user_id         INTEGER      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id      INTEGER      NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    rating          SMALLINT     NOT NULL,
    title           VARCHAR(150),
    comment         TEXT         NOT NULL,
    status          VARCHAR(20)  NOT NULL DEFAULT 'approved',
    admin_reply     TEXT,
    moderated_by    INTEGER      REFERENCES users(id) ON DELETE SET NULL,
    moderated_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_reviews_user_product UNIQUE (user_id, product_id),
    CONSTRAINT chk_reviews_rating_range CHECK (rating BETWEEN 1 AND 5),
    CONSTRAINT chk_reviews_status CHECK (status IN ('pending', 'approved', 'hidden', 'flagged'))
);

CREATE INDEX IF NOT EXISTS idx_reviews_product_id_created ON reviews (product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_user_id ON reviews (user_id);
CREATE INDEX IF NOT EXISTS idx_reviews_status ON reviews (status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 12. STORE_SETTINGS — Configurable business identity, tax, shipping & rules
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS store_settings (
    id                          SERIAL PRIMARY KEY,
    store_key                   VARCHAR(64)    NOT NULL UNIQUE DEFAULT 'default',
    store_name                  VARCHAR(120)   NOT NULL DEFAULT 'KoraMarket',
    store_tagline               VARCHAR(200)   NOT NULL DEFAULT 'Thoughtful design for work, home, and daily life.',
    store_description           TEXT           NOT NULL DEFAULT 'Thoughtfully curated electronics, ergonomic workspace tools, minimalist home goods, and everyday essentials—built with transparent pricing and dependable order tracking.',
    support_email               VARCHAR(255)   NOT NULL DEFAULT 'support@koramarket.com',
    support_phone               VARCHAR(40)    NOT NULL DEFAULT '+1-555-0100',
    business_address            JSONB          NOT NULL DEFAULT '{"street":"300 Congress Ave","city":"Austin","state":"TX","postalCode":"78701","country":"United States"}'::jsonb,
    logo_url                    TEXT,
    currency_code               VARCHAR(10)    NOT NULL DEFAULT 'USD',
    locale                      VARCHAR(20)    NOT NULL DEFAULT 'en-US',
    timezone                    VARCHAR(64)    NOT NULL DEFAULT 'America/Chicago',
    tax_rate                    NUMERIC(6, 4)  NOT NULL DEFAULT 0.0800,
    tax_inclusive               BOOLEAN        NOT NULL DEFAULT FALSE,
    standard_shipping_fee       NUMERIC(10, 2) NOT NULL DEFAULT 9.99,
    free_shipping_threshold     NUMERIC(10, 2) NOT NULL DEFAULT 100.00,
    order_number_prefix         VARCHAR(16)    NOT NULL DEFAULT 'KM',
    allow_guest_cart            BOOLEAN        NOT NULL DEFAULT TRUE,
    enable_cod                  BOOLEAN        NOT NULL DEFAULT TRUE,
    enable_simulated_card       BOOLEAN        NOT NULL DEFAULT TRUE,
    low_stock_default_threshold INTEGER        NOT NULL DEFAULT 5,
    announcement_enabled        BOOLEAN        NOT NULL DEFAULT TRUE,
    announcement_text           VARCHAR(255)   NOT NULL DEFAULT 'Free standard shipping on orders over $100 · Demo Store: Cash on Delivery & Simulated Card Checkout',
    cancellation_policy         TEXT           NOT NULL DEFAULT 'Orders can be cancelled directly from your Order Details page while in pending or confirmed status.',
    return_policy               TEXT           NOT NULL DEFAULT 'Eligible items may be returned within 30 days of delivery subject to inspection.',
    updated_by                  INTEGER        REFERENCES users(id) ON DELETE SET NULL,
    created_at                  TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_store_settings_tax_rate CHECK (tax_rate >= 0 AND tax_rate <= 0.50),
    CONSTRAINT chk_store_settings_shipping_fee CHECK (standard_shipping_fee >= 0),
    CONSTRAINT chk_store_settings_free_threshold CHECK (free_shipping_threshold >= 0),
    CONSTRAINT chk_store_settings_low_stock CHECK (low_stock_default_threshold >= 0),
    CONSTRAINT chk_store_settings_payment_method CHECK (enable_cod = TRUE OR enable_simulated_card = TRUE)
);

-- ----------------------------------------------------------------------------
-- 13. INVENTORY_LOCATIONS — Warehouses, retail stores & hubs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory_locations (
    id          SERIAL PRIMARY KEY,
    code        VARCHAR(32)  NOT NULL UNIQUE,
    name        VARCHAR(120) NOT NULL,
    type        VARCHAR(30)  NOT NULL DEFAULT 'warehouse',
    address     JSONB,
    is_default  BOOLEAN      NOT NULL DEFAULT FALSE,
    is_active   BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_inventory_locations_type CHECK (type IN ('warehouse', 'store', 'fulfillment_hub'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_locations_one_default
    ON inventory_locations (is_default)
    WHERE is_default = TRUE;

-- ----------------------------------------------------------------------------
-- 14. INVENTORY_LEVELS — Per-location on-hand, reserved & unavailable stock
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory_levels (
    id                   SERIAL PRIMARY KEY,
    location_id          INTEGER     NOT NULL REFERENCES inventory_locations(id) ON DELETE CASCADE,
    product_id           INTEGER     NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    variant_id           INTEGER     REFERENCES product_variants(id) ON DELETE CASCADE,
    on_hand_quantity     INTEGER     NOT NULL DEFAULT 0,
    reserved_quantity    INTEGER     NOT NULL DEFAULT 0,
    unavailable_quantity INTEGER     NOT NULL DEFAULT 0,
    reorder_point        INTEGER     NOT NULL DEFAULT 5,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_inv_level_on_hand_non_negative CHECK (on_hand_quantity >= 0),
    CONSTRAINT chk_inv_level_reserved_non_negative CHECK (reserved_quantity >= 0),
    CONSTRAINT chk_inv_level_unavailable_non_negative CHECK (unavailable_quantity >= 0),
    CONSTRAINT chk_inv_level_reorder_non_negative CHECK (reorder_point >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_levels_loc_prod_no_var
    ON inventory_levels (location_id, product_id)
    WHERE variant_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_levels_loc_prod_var
    ON inventory_levels (location_id, product_id, variant_id)
    WHERE variant_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_inventory_levels_product ON inventory_levels (product_id, variant_id);
CREATE INDEX IF NOT EXISTS idx_inventory_levels_location ON inventory_levels (location_id);

-- ----------------------------------------------------------------------------
-- 15. STOCK_RESERVATIONS — Order & expiring temporary stock holds
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stock_reservations (
    id          SERIAL PRIMARY KEY,
    location_id INTEGER     NOT NULL REFERENCES inventory_locations(id) ON DELETE RESTRICT,
    product_id  INTEGER     NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    variant_id  INTEGER     REFERENCES product_variants(id) ON DELETE CASCADE,
    order_id    INTEGER     REFERENCES orders(id) ON DELETE CASCADE,
    user_id     INTEGER     REFERENCES users(id) ON DELETE SET NULL,
    quantity    INTEGER     NOT NULL,
    status      VARCHAR(20) NOT NULL DEFAULT 'active',
    notes       TEXT,
    expires_at  TIMESTAMPTZ,
    released_at TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_stock_res_qty_positive CHECK (quantity > 0),
    CONSTRAINT chk_stock_res_status CHECK (status IN ('active', 'committed', 'released', 'expired'))
);

CREATE INDEX IF NOT EXISTS idx_stock_reservations_active_exp ON stock_reservations (status, expires_at);
CREATE INDEX IF NOT EXISTS idx_stock_reservations_order ON stock_reservations (order_id);

-- ----------------------------------------------------------------------------
-- 16. INVENTORY_MOVEMENTS — Immutable append-only audit ledger
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory_movements (
    id                    SERIAL PRIMARY KEY,
    location_id           INTEGER      NOT NULL REFERENCES inventory_locations(id) ON DELETE RESTRICT,
    product_id            INTEGER      REFERENCES products(id) ON DELETE SET NULL,
    variant_id            INTEGER      REFERENCES product_variants(id) ON DELETE SET NULL,
    product_name_snapshot VARCHAR(200) NOT NULL,
    sku_snapshot          VARCHAR(64)  NOT NULL,
    movement_type         VARCHAR(40)  NOT NULL,
    quantity_delta        INTEGER      NOT NULL,
    previous_on_hand      INTEGER      NOT NULL,
    resulting_on_hand     INTEGER      NOT NULL,
    reserved_delta        INTEGER      NOT NULL DEFAULT 0,
    unavailable_delta     INTEGER      NOT NULL DEFAULT 0,
    previous_available    INTEGER      NOT NULL DEFAULT 0,
    resulting_available   INTEGER      NOT NULL DEFAULT 0,
    reason                TEXT,
    reference_type        VARCHAR(40),
    reference_id          INTEGER,
    created_by            INTEGER      REFERENCES users(id) ON DELETE SET NULL,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_inv_mov_type CHECK (
        movement_type IN (
            'initial_seed', 'adjustment', 'receipt', 'transfer_in', 'transfer_out',
            'reservation', 'reservation_release', 'fulfillment_deduction',
            'return_restock', 'damage', 'damage_recovery', 'count_reconciliation'
        )
    ),
    CONSTRAINT chk_inv_mov_prev_non_negative CHECK (previous_on_hand >= 0),
    CONSTRAINT chk_inv_mov_res_non_negative CHECK (resulting_on_hand >= 0)
);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_prod_created ON inventory_movements (product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_loc_created ON inventory_movements (location_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_type_created ON inventory_movements (movement_type, created_at DESC);

CREATE OR REPLACE FUNCTION prevent_inventory_movement_mutation()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Inventory movement history is immutable and rows cannot be deleted.';
    END IF;
    IF (NEW.location_id IS DISTINCT FROM OLD.location_id)
       OR (NEW.movement_type IS DISTINCT FROM OLD.movement_type)
       OR (NEW.quantity_delta IS DISTINCT FROM OLD.quantity_delta)
       OR (NEW.previous_on_hand IS DISTINCT FROM OLD.previous_on_hand)
       OR (NEW.resulting_on_hand IS DISTINCT FROM OLD.resulting_on_hand)
       OR (NEW.reserved_delta IS DISTINCT FROM OLD.reserved_delta)
       OR (NEW.unavailable_delta IS DISTINCT FROM OLD.unavailable_delta)
       OR (NEW.previous_available IS DISTINCT FROM OLD.previous_available)
       OR (NEW.resulting_available IS DISTINCT FROM OLD.resulting_available)
       OR (NEW.reason IS DISTINCT FROM OLD.reason)
       OR (NEW.reference_type IS DISTINCT FROM OLD.reference_type)
       OR (NEW.reference_id IS DISTINCT FROM OLD.reference_id)
       OR (NEW.created_by IS DISTINCT FROM OLD.created_by)
       OR (NEW.created_at IS DISTINCT FROM OLD.created_at)
    THEN
        RAISE EXCEPTION 'Inventory movement history is immutable and audit values cannot be modified.';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_inventory_movements_immutable ON inventory_movements;
CREATE TRIGGER trg_inventory_movements_immutable
    BEFORE UPDATE OR DELETE ON inventory_movements
    FOR EACH ROW EXECUTE FUNCTION prevent_inventory_movement_mutation();

-- ----------------------------------------------------------------------------
-- 17. SUPPLIERS & PURCHASE ORDERS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS suppliers (
    id             SERIAL PRIMARY KEY,
    code           VARCHAR(40)  UNIQUE,
    name           VARCHAR(150) NOT NULL UNIQUE,
    contact_name   VARCHAR(120),
    email          VARCHAR(255),
    phone          VARCHAR(40),
    address        JSONB,
    payment_terms  VARCHAR(100),
    lead_time_days INTEGER      NOT NULL DEFAULT 7,
    notes          TEXT,
    is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_suppliers_lead_time CHECK (lead_time_days >= 0)
);

CREATE TABLE IF NOT EXISTS purchase_orders (
    id                     SERIAL PRIMARY KEY,
    po_number              VARCHAR(40)    NOT NULL UNIQUE,
    supplier_id            INTEGER        NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    location_id            INTEGER        NOT NULL REFERENCES inventory_locations(id) ON DELETE RESTRICT,
    status                 VARCHAR(30)    NOT NULL DEFAULT 'draft',
    supplier_reference     VARCHAR(100),
    expected_delivery_date DATE,
    subtotal_cost          NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    notes                  TEXT,
    ordered_at             TIMESTAMPTZ,
    received_at            TIMESTAMPTZ,
    created_by             INTEGER        REFERENCES users(id) ON DELETE SET NULL,
    created_at             TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_po_status CHECK (status IN ('draft', 'ordered', 'partially_received', 'received', 'cancelled')),
    CONSTRAINT chk_po_subtotal CHECK (subtotal_cost >= 0)
);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_supplier ON purchase_orders (supplier_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_location ON purchase_orders (location_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_status ON purchase_orders (status);

CREATE TABLE IF NOT EXISTS purchase_order_items (
    id                    SERIAL PRIMARY KEY,
    purchase_order_id     INTEGER        NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    product_id            INTEGER        NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    variant_id            INTEGER        REFERENCES product_variants(id) ON DELETE SET NULL,
    sku_snapshot          VARCHAR(64)    NOT NULL,
    product_name_snapshot VARCHAR(200)   NOT NULL,
    quantity_ordered      INTEGER        NOT NULL,
    quantity_received     INTEGER        NOT NULL DEFAULT 0,
    unit_cost             NUMERIC(10, 2) NOT NULL,
    line_cost             NUMERIC(12, 2) NOT NULL,
    created_at            TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_po_item_ordered_pos CHECK (quantity_ordered > 0),
    CONSTRAINT chk_po_item_received_bounds CHECK (quantity_received >= 0 AND quantity_received <= quantity_ordered),
    CONSTRAINT chk_po_item_cost_non_neg CHECK (unit_cost >= 0 AND line_cost >= 0)
);

CREATE INDEX IF NOT EXISTS idx_po_items_po_id ON purchase_order_items (purchase_order_id);
CREATE INDEX IF NOT EXISTS idx_po_items_product ON purchase_order_items (product_id, variant_id);

-- ----------------------------------------------------------------------------
-- 16. AUDIT_LOGS — Immutable operational & staff activity ledger
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    id            SERIAL PRIMARY KEY,
    actor_user_id INTEGER,
    actor_email   VARCHAR(255),
    actor_role    VARCHAR(30),
    action        VARCHAR(80)  NOT NULL,
    resource_type VARCHAR(50)  NOT NULL,
    resource_id   INTEGER,
    summary       TEXT         NOT NULL,
    metadata      JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_resource ON audit_logs (resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs (actor_user_id);

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Operational audit logs are append-only and cannot be modified or deleted.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

-- ----------------------------------------------------------------------------
-- Attach updated_at Triggers
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'users', 'addresses', 'categories', 'products', 'product_variants',
        'coupons', 'carts', 'cart_items', 'orders', 'payments', 'shipments', 'returns',
        'reviews', 'store_settings',
        'inventory_locations', 'inventory_levels', 'stock_reservations',
        'suppliers', 'purchase_orders', 'purchase_order_items'
    ]
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I;', tbl, tbl);
        EXECUTE format(
            'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at();',
            tbl, tbl
        );
    END LOOP;
END;
$$;

COMMIT;
