-- ============================================================================
-- Migration 003: Inventory Management, Locations, Movement Ledger & Suppliers
-- Safe & idempotent for existing databases
-- ============================================================================

BEGIN;

-- 1. Inventory Locations (Warehouses, Stores, Fulfillment Hubs)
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

-- 2. Inventory Levels per Location & Product/Variant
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

-- 3. Stock Reservations (Order holds & Expiring Checkout/Admin holds)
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

CREATE INDEX IF NOT EXISTS idx_stock_reservations_active_exp
    ON stock_reservations (status, expires_at);
CREATE INDEX IF NOT EXISTS idx_stock_reservations_order
    ON stock_reservations (order_id);

-- 4. Immutable Inventory Movement Ledger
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

CREATE INDEX IF NOT EXISTS idx_inventory_movements_prod_created
    ON inventory_movements (product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_loc_created
    ON inventory_movements (location_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_type_created
    ON inventory_movements (movement_type, created_at DESC);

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

-- 5. Suppliers & Purchase Orders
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

-- Attach updated_at triggers
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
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

-- 6. Seed Default Locations, Backfill Current Catalog Stock & Seed Sample Suppliers
INSERT INTO inventory_locations (code, name, type, address, is_default, is_active) VALUES
(
    'WH-MAIN',
    'Main Fulfillment Warehouse',
    'warehouse',
    '{"street":"300 Congress Ave","city":"Austin","state":"TX","postalCode":"78701","country":"United States"}'::jsonb,
    TRUE,
    TRUE
),
(
    'STORE-ATX',
    'Austin Flagship Showroom',
    'store',
    '{"street":"804 South Congress Ave","city":"Austin","state":"TX","postalCode":"78704","country":"United States"}'::jsonb,
    FALSE,
    TRUE
)
ON CONFLICT (code) DO NOTHING;

DO $$
DECLARE
    main_loc_id INTEGER;
BEGIN
    SELECT id INTO main_loc_id FROM inventory_locations WHERE is_default = TRUE LIMIT 1;

    IF main_loc_id IS NOT NULL THEN
        -- Backfill simple products
        INSERT INTO inventory_levels (
            location_id, product_id, variant_id, on_hand_quantity, reserved_quantity,
            unavailable_quantity, reorder_point
        )
        SELECT main_loc_id, p.id, NULL, p.stock_quantity, 0, 0, p.low_stock_threshold
        FROM products p
        WHERE p.has_variants = FALSE
          AND NOT EXISTS (
              SELECT 1 FROM inventory_levels il
              WHERE il.location_id = main_loc_id AND il.product_id = p.id AND il.variant_id IS NULL
          );

        -- Backfill variants
        INSERT INTO inventory_levels (
            location_id, product_id, variant_id, on_hand_quantity, reserved_quantity,
            unavailable_quantity, reorder_point
        )
        SELECT main_loc_id, pv.product_id, pv.id, pv.stock_quantity, 0, 0, pv.low_stock_threshold
        FROM product_variants pv
        WHERE NOT EXISTS (
            SELECT 1 FROM inventory_levels il
            WHERE il.location_id = main_loc_id AND il.product_id = pv.product_id AND il.variant_id = pv.id
        );

        -- Seed baseline initial_seed ledger records once if empty
        IF NOT EXISTS (SELECT 1 FROM inventory_movements LIMIT 1) THEN
            INSERT INTO inventory_movements (
                location_id, product_id, variant_id, product_name_snapshot, sku_snapshot,
                movement_type, quantity_delta, previous_on_hand, resulting_on_hand,
                reserved_delta, unavailable_delta, previous_available, resulting_available,
                reason, reference_type
            )
            SELECT il.location_id,
                   il.product_id,
                   il.variant_id,
                   CASE WHEN pv.id IS NOT NULL THEN p.name || ' (' || pv.title || ')' ELSE p.name END,
                   COALESCE(pv.sku, p.sku),
                   'initial_seed',
                   il.on_hand_quantity,
                   0,
                   il.on_hand_quantity,
                   0,
                   0,
                   0,
                   il.on_hand_quantity,
                   'Baseline warehouse stock migrated into inventory ledger',
                   'manual'
            FROM inventory_levels il
            JOIN products p ON p.id = il.product_id
            LEFT JOIN product_variants pv ON pv.id = il.variant_id
            WHERE il.on_hand_quantity > 0;
        END IF;
    END IF;
END;
$$;

INSERT INTO suppliers (code, name, contact_name, email, phone, payment_terms, lead_time_days, notes) VALUES
(
    'SUP-AUDIO',
    'AcoustiCraft Distributors',
    'Elena Vance',
    'orders@acousticraft.example.com',
    '+1-555-0210',
    'Net 30',
    5,
    'Primary wholesale supplier for wireless audio gear and aluminum workspace peripherals.'
),
(
    'SUP-STUDIO',
    'Nordic Living & Goods Wholesale',
    'Marcus Thorne',
    'supply@nordicgoods.example.com',
    '+1-555-0244',
    'Net 15',
    7,
    'Lighting, ceramic vessels, pour-over coffee gear, and outdoor flasks.'
)
ON CONFLICT (name) DO NOTHING;

DO $$
DECLARE
    main_loc_id INTEGER;
    sup_id INTEGER;
    new_po_id INTEGER;
BEGIN
    SELECT id INTO main_loc_id FROM inventory_locations WHERE is_default = TRUE LIMIT 1;
    SELECT id INTO sup_id FROM suppliers WHERE code = 'SUP-AUDIO' LIMIT 1;

    IF main_loc_id IS NOT NULL AND sup_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM purchase_orders WHERE po_number = 'PO-2026-0001'
    ) THEN
        INSERT INTO purchase_orders (
            po_number, supplier_id, location_id, status, supplier_reference,
            expected_delivery_date, subtotal_cost, notes, ordered_at
        )
        VALUES (
            'PO-2026-0001', sup_id, main_loc_id, 'ordered', 'AC-INV-9812',
            CURRENT_DATE + 4, 1520.00, 'Scheduled restock shipment for bestsellers.', NOW() - INTERVAL '2 days'
        )
        RETURNING id INTO new_po_id;

        IF EXISTS (SELECT 1 FROM products WHERE id = 6) THEN
            INSERT INTO purchase_order_items (
                purchase_order_id, product_id, variant_id, sku_snapshot, product_name_snapshot,
                quantity_ordered, quantity_received, unit_cost, line_cost
            ) VALUES (
                new_po_id, 6, NULL, 'KM-HOM-002', 'Terra Handcrafted Ceramic Vase Set',
                20, 0, 32.00, 640.00
            );
        END IF;

        IF EXISTS (SELECT 1 FROM products WHERE id = 1) THEN
            INSERT INTO purchase_order_items (
                purchase_order_id, product_id, variant_id, sku_snapshot, product_name_snapshot,
                quantity_ordered, quantity_received, unit_cost, line_cost
            ) VALUES (
                new_po_id, 1, NULL, 'KM-AUD-001', 'KoraSound ANC Wireless Headphones',
                8, 0, 110.00, 880.00
            );
        END IF;
    END IF;
END;
$$;

COMMIT;
