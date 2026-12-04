-- ============================================================================
-- Migration 002: Catalog Enhancements (Subcategories, Rich Metadata, Variants)
-- Safe & idempotent for existing databases
-- ============================================================================

BEGIN;

-- 1. Hierarchical categories (parent/subcategory support)
ALTER TABLE categories
    ADD COLUMN IF NOT EXISTS parent_id INTEGER REFERENCES categories(id) ON DELETE SET NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_categories_not_self_parent'
    ) THEN
        ALTER TABLE categories
            ADD CONSTRAINT chk_categories_not_self_parent
            CHECK (parent_id IS NULL OR parent_id <> id);
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_categories_parent_id ON categories (parent_id);

-- 2. Rich product catalog fields & draft/active/archived status
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS barcode VARCHAR(64),
    ADD COLUMN IF NOT EXISTS brand VARCHAR(120),
    ADD COLUMN IF NOT EXISTS cost_price NUMERIC(10, 2),
    ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'active',
    ADD COLUMN IF NOT EXISTS weight NUMERIC(10, 3),
    ADD COLUMN IF NOT EXISTS weight_unit VARCHAR(10) NOT NULL DEFAULT 'kg',
    ADD COLUMN IF NOT EXISTS dimensions JSONB,
    ADD COLUMN IF NOT EXISTS seo_title VARCHAR(180),
    ADD COLUMN IF NOT EXISTS seo_description VARCHAR(320),
    ADD COLUMN IF NOT EXISTS specifications JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS variant_options JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS has_variants BOOLEAN NOT NULL DEFAULT FALSE;

-- Sync initial status with legacy is_active / deleted_at flags
UPDATE products
SET status = CASE
    WHEN is_active = FALSE OR deleted_at IS NOT NULL THEN 'archived'
    ELSE 'active'
END
WHERE status = 'active' AND (is_active = FALSE OR deleted_at IS NOT NULL);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_cost_price') THEN
        ALTER TABLE products ADD CONSTRAINT chk_products_cost_price CHECK (cost_price IS NULL OR cost_price >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_status') THEN
        ALTER TABLE products ADD CONSTRAINT chk_products_status CHECK (status IN ('draft', 'active', 'archived'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_weight') THEN
        ALTER TABLE products ADD CONSTRAINT chk_products_weight CHECK (weight IS NULL OR weight >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_weight_unit') THEN
        ALTER TABLE products ADD CONSTRAINT chk_products_weight_unit CHECK (weight_unit IN ('kg', 'g', 'lb', 'oz'));
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_products_status ON products (status);
CREATE INDEX IF NOT EXISTS idx_products_brand ON products (brand) WHERE brand IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_products_barcode ON products (barcode) WHERE barcode IS NOT NULL;

-- 3. Product Variants table (per-option SKU, barcode, pricing, cost & stock)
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

DROP TRIGGER IF EXISTS trg_product_variants_updated_at ON product_variants;
CREATE TRIGGER trg_product_variants_updated_at
    BEFORE UPDATE ON product_variants
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 4. Cart & Order Items variant tracking
ALTER TABLE cart_items DROP CONSTRAINT IF EXISTS uq_cart_items_cart_product;
ALTER TABLE cart_items
    ADD COLUMN IF NOT EXISTS variant_id INTEGER REFERENCES product_variants(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_cart_items_cart_product_no_variant
    ON cart_items (cart_id, product_id)
    WHERE variant_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_cart_items_cart_product_variant
    ON cart_items (cart_id, product_id, variant_id)
    WHERE variant_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cart_items_variant_id ON cart_items (variant_id);

ALTER TABLE order_items
    ADD COLUMN IF NOT EXISTS variant_id INTEGER REFERENCES product_variants(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS variant_title_snapshot VARCHAR(180),
    ADD COLUMN IF NOT EXISTS variant_options_snapshot JSONB;

CREATE INDEX IF NOT EXISTS idx_order_items_variant_id ON order_items (variant_id);

-- 5. Backfill realistic brands & showcase variants on existing seeded demo catalog
UPDATE products
SET brand = CASE sku
    WHEN 'KM-AUD-001' THEN 'KoraSound'
    WHEN 'KM-AUD-002' THEN 'KoraSound'
    WHEN 'KM-TEC-001' THEN 'TactilePro'
    WHEN 'KM-TEC-002' THEN 'ErgoLift'
    WHEN 'KM-HOM-001' THEN 'Solis Studio'
    WHEN 'KM-HOM-002' THEN 'Terra Craft'
    WHEN 'KM-KIT-001' THEN 'KoraHome'
    WHEN 'KM-KIT-002' THEN 'KoraHome'
    WHEN 'KM-FSH-001' THEN 'Nomad Carry'
    WHEN 'KM-FSH-002' THEN 'Aether Time'
    WHEN 'KM-FIT-001' THEN 'FlowGround'
    WHEN 'KM-FIT-002' THEN 'HydroCore'
    ELSE brand
END
WHERE brand IS NULL AND sku LIKE 'KM-%';

-- Showcase configurable variants on seeded TactilePro Keyboard (KM-TEC-001) & Nomad Backpack (KM-FAS-001)
-- without altering total product count or base products tested by integration suites
DO $$
DECLARE
    keyboard_id INTEGER;
    backpack_id INTEGER;
BEGIN
    SELECT id INTO keyboard_id FROM products WHERE sku = 'KM-TEC-001';
    IF keyboard_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM product_variants WHERE product_id = keyboard_id
    ) THEN
        INSERT INTO product_variants (
            product_id, sku, barcode, title, option_values, price, compare_at_price,
            cost_price, stock_quantity, low_stock_threshold, is_active, sort_order
        ) VALUES
        (
            keyboard_id, 'KM-TEC-001-BRN', '890100100301',
            'Slate Gray / Tactile Brown',
            '{"Finish":"Slate Gray","Switches":"Tactile Brown"}'::jsonb,
            145.00, 169.00, 82.00, 11, 4, TRUE, 0
        ),
        (
            keyboard_id, 'KM-TEC-001-RED', '890100100302',
            'Slate Gray / Linear Red',
            '{"Finish":"Slate Gray","Switches":"Linear Red"}'::jsonb,
            145.00, 169.00, 82.00, 8, 4, TRUE, 1
        );

        UPDATE products
        SET has_variants = TRUE,
            cost_price = 82.00,
            stock_quantity = 19,
            variant_options = '[{"name":"Finish","values":["Slate Gray"]},{"name":"Switches","values":["Tactile Brown","Linear Red"]}]'::jsonb
        WHERE id = keyboard_id;
    END IF;

    SELECT id INTO backpack_id FROM products WHERE sku = 'KM-FAS-001';
    IF backpack_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM product_variants WHERE product_id = backpack_id
    ) THEN
        INSERT INTO product_variants (
            product_id, sku, barcode, title, option_values, price, compare_at_price,
            cost_price, stock_quantity, low_stock_threshold, is_active, sort_order
        ) VALUES
        (
            backpack_id, 'KM-FAS-001-BLK', '890100100901',
            'Obsidian Black / 22L',
            '{"Color":"Obsidian Black","Capacity":"22L"}'::jsonb,
            134.00, 155.00, 74.00, 10, 3, TRUE, 0
        ),
        (
            backpack_id, 'KM-FAS-001-OLV', '890100100902',
            'Moss Olive / 22L',
            '{"Color":"Moss Olive","Capacity":"22L"}'::jsonb,
            134.00, 155.00, 74.00, 6, 3, TRUE, 1
        );

        UPDATE products
        SET has_variants = TRUE,
            cost_price = 74.00,
            stock_quantity = 16,
            variant_options = '[{"name":"Color","values":["Obsidian Black","Moss Olive"]},{"name":"Capacity","values":["22L"]}]'::jsonb
        WHERE id = backpack_id;
    END IF;
END;
$$;

COMMIT;
