-- ============================================================================
-- Migration 004: Coupons, Idempotent Checkout, Payment Attempts, Shipments & Returns
-- Safe & idempotent for existing databases
-- ============================================================================

BEGIN;

-- 1. Coupons / Promo Codes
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

-- 2. Carts optional coupon attachment
ALTER TABLE carts
    ADD COLUMN IF NOT EXISTS coupon_id INTEGER REFERENCES coupons(id) ON DELETE SET NULL;

-- 3. Orders: idempotency, discount snapshot, and separated fulfillment / return lifecycles
ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(120),
    ADD COLUMN IF NOT EXISTS coupon_id INTEGER REFERENCES coupons(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(40),
    ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS fulfillment_status VARCHAR(30) NOT NULL DEFAULT 'unfulfilled',
    ADD COLUMN IF NOT EXISTS return_status VARCHAR(30) NOT NULL DEFAULT 'none';

CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_user_idempotency
    ON orders (user_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

-- Backfill fulfillment_status for historical shipped/delivered/cancelled orders cleanly
UPDATE orders
SET fulfillment_status = CASE
    WHEN status IN ('shipped', 'delivered') THEN 'fulfilled'
    WHEN status = 'cancelled' THEN 'cancelled'
    ELSE 'unfulfilled'
END
WHERE fulfillment_status = 'unfulfilled' AND status IN ('shipped', 'delivered', 'cancelled');

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_orders_discount_non_negative') THEN
        ALTER TABLE orders ADD CONSTRAINT chk_orders_discount_non_negative CHECK (discount_amount >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_orders_fulfillment_status') THEN
        ALTER TABLE orders ADD CONSTRAINT chk_orders_fulfillment_status CHECK (
            fulfillment_status IN ('unfulfilled', 'partially_fulfilled', 'fulfilled', 'returned', 'cancelled')
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_orders_return_status') THEN
        ALTER TABLE orders ADD CONSTRAINT chk_orders_return_status CHECK (
            return_status IN ('none', 'requested', 'approved', 'received', 'refunded', 'rejected')
        );
    END IF;
END;
$$;

-- 4. Payments: accurate COD vs paid vs refunded states + payment_attempts ledger
ALTER TABLE payments DROP CONSTRAINT IF EXISTS chk_payments_status;
ALTER TABLE payments
    ADD COLUMN IF NOT EXISTS refunded_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS collected_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS collected_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE payments
    ADD CONSTRAINT chk_payments_status CHECK (
        payment_status IN (
            'pending', 'authorized', 'paid', 'collected',
            'partially_refunded', 'refunded', 'failed', 'voided', 'simulated_paid'
        )
    );

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_payments_refunded_non_neg') THEN
        ALTER TABLE payments ADD CONSTRAINT chk_payments_refunded_non_neg CHECK (refunded_amount >= 0);
    END IF;
END;
$$;

-- Correct any historical COD orders that were previously marked simulated_paid
UPDATE payments
SET payment_status = 'collected',
    collected_at = COALESCE(paid_at, updated_at, NOW()),
    notes = COALESCE(notes, 'Migrated delivered COD collection status from legacy simulated_paid')
WHERE payment_method = 'cash_on_delivery'
  AND payment_status = 'simulated_paid';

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

-- Backfill initial payment attempts for existing payments once if empty
INSERT INTO payment_attempts (
    order_id, payment_method, attempt_number, status, amount, provider_reference, notes, created_at
)
SELECT p.order_id, p.payment_method, 1, p.payment_status, p.amount, p.transaction_ref,
       'Baseline payment record migrated', p.created_at
FROM payments p
WHERE NOT EXISTS (
    SELECT 1 FROM payment_attempts pa WHERE pa.order_id = p.order_id
);

-- 5. Shipments & Split Fulfillment Items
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

-- 6. Returns / RMAs & Line Items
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

-- Attach updated_at triggers
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY['coupons', 'shipments', 'returns']
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I;', tbl, tbl);
        EXECUTE format(
            'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at();',
            tbl, tbl
        );
    END LOOP;
END;
$$;

-- Seed sample coupons cleanly
INSERT INTO coupons (code, description, discount_type, discount_value, min_order_amount, max_discount_amount, is_active) VALUES
('WELCOME10', '10% off orders of $50 or more (up to $40 savings)', 'percentage', 10.00, 50.00, 40.00, TRUE),
('FREESHIP', 'Free standard shipping on orders of $25 or more', 'free_shipping', 0.00, 25.00, NULL, TRUE)
ON CONFLICT (code) DO NOTHING;

COMMIT;
