# KoraMarket — PostgreSQL 16 Database Design

> **Schema Source:** [`database/schema.sql`](../database/schema.sql) & incremental migrations [`001`–`005`](../database/migrations)  
> **SaaS Expansion Guide:** [`docs/saas-migration-strategy.md`](./saas-migration-strategy.md)

---

## 1. Relational Design Principles & Normalization

KoraMarket uses **PostgreSQL 16** across **25 normalized tables (3NF)** structured for financial, operational, and historical accuracy:

- **1NF & 2NF Strictness:** Repeated media (`product_images`), SKU options (`product_variants`), parcel allocations (`shipment_items`), and return lines (`return_items`) live in normalized child tables rather than arrays or unstructured JSON blobs.
- **3NF & Intentional Purchase Snapshots:** `orders.shipping_address_snapshot`, `order_items` (`product_name_snapshot`, `product_sku_snapshot`, `variant_title_snapshot`, `unit_price_snapshot`), and `purchase_order_items` preserve point-in-time prices and names so future catalog/address edits never mutate past receipts.
- **Append-Only Ledger Enforcement:** Both `inventory_movements` and `audit_logs` enforce PostgreSQL `BEFORE UPDATE OR DELETE` triggers to prevent silent overwrites or deletions.

---

## 2. Domain Entity Map (25 Tables)

### A. Identity, Security & Store Configuration
1. `users` — Accounts (`customer`, `staff`, `manager`, `admin`), granular `permissions` JSONB, `email_verified`, SHA-256 recovery/verification token hashes, `last_login_at`, `admin_notes`.
2. `addresses` — Customer shipping addresses with partial unique index guaranteeing one default address per user.
3. `store_settings` — Business configuration (`store_key = 'default'`), branding, currency/locale/timezone, inclusive/exclusive tax settings, shipping rules, checkout switches, policies.
4. `audit_logs` — Append-only operational ledger recording actor identity, action, resource type/ID, summary, and metadata.

### B. Catalog, Variants & Moderation
5. `categories` — Hierarchical departments via self-referencing `parent_id`.
6. `products` — Core catalog items (`draft` / `active` / `archived`), pricing (`price`, `compare_at_price`, `cost_price`), `has_variants`, SEO metadata, and soft-delete fields (`deleted_at`).
7. `product_images` — Ordered multi-image galleries per product with `is_primary` flag.
8. `product_variants` — Individual sellable SKUs with `option_values` JSONB, variant pricing, stock counts, and optional image override.
9. `reviews` — Ratings (`1..5`), written reviews, moderation `status` (`pending | approved | hidden | flagged`), and `admin_reply`.

### C. Multi-Location Inventory & Purchasing
10. `inventory_locations` — Physical warehouses, stores, and fulfillment hubs (`is_default` enforced via partial unique index).
11. `inventory_levels` — `(location_id, product_id, variant_id)` tracking `on_hand_quantity`, `reserved_quantity`, `unavailable_quantity` (damaged/quarantine), and `reorder_point`.
12. `inventory_movements` — Immutable stock ledger tracking quantity/reserved/unavailable deltas, before/after snapshots, movement type, reason, and reference.
13. `stock_reservations` — Active/committed/released/expired holds with automatic expiration sweeps.
14. `suppliers` — Wholesale vendor profiles, payment terms, and lead times.
15. `purchase_orders` — Procurement headers (`draft | ordered | partially_received | received | cancelled`) linked to destination `location_id`.
16. `purchase_order_items` — Ordered vs received quantities and purchase unit costs.

### D. Promotions, Carts, Checkout, Fulfillment & Returns
17. `coupons` — Promo rules (`percentage | fixed_amount | free_shipping`), min order thresholds, caps, and redemption counts.
18. `carts` — Persistent active cart per user (`coupon_id` FK).
19. `cart_items` — Variant-aware cart lines with clean NULL-safe uniqueness on `(cart_id, product_id, variant_id)`.
20. `orders` — Order headers with `idempotency_key` (`UNIQUE (user_id, idempotency_key)`), promo snapshot, financial totals, `status`, `fulfillment_status`, and `return_status`.
21. `order_items` — Frozen line snapshots with optional `variant_id`.
22. `payments` — Primary payment state including `collected` COD state, `refunded_amount`, `collected_by`, `collected_at`.
23. `payment_attempts` — Chronological attempt history (`pending`, `authorized`, `simulated_paid`, `paid`, `collected`, `failed`, `refunded`, `voided`).
24. `shipments` & `shipment_items` — Multi-parcel fulfillment tracking (`preparing | packed | shipped | in_transit | delivered | returned`), carrier, and tracking numbers.
25. `returns` & `return_items` — Customer/admin RMAs (`requested | approved | received | refunded | rejected`), warehouse restock destination/condition (`sellable | damaged`), and refund totals.

---

## 3. Core Database Triggers & Constraints

- **`trg_*_updated_at` (`set_updated_at()`):** Automatically refreshes `updated_at` on row modifications across mutable entities.
- **`trg_inventory_movements_immutable`:** Blocks `UPDATE` or `DELETE` statements on `inventory_movements`.
- **`trg_audit_logs_immutable`:** Blocks `UPDATE` or `DELETE` statements on `audit_logs`.
- **Financial & Quantity Guards:** Non-negative checks on prices, stock counts, shipment/return item bounds, and `UNIQUE(user_id, idempotency_key)` preventing duplicate order creation under retry concurrency.
