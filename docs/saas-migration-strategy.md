# KoraMarket — Future Multi-Business SaaS Migration Strategy

> **Current Release Strategy:** Configurable single-business retail platform (`store_settings.store_key = 'default'`).  
> **Goal:** Enable clean evolution to a multi-tenant SaaS e-commerce platform without rewriting core domain modules or blindly duplicating `business_id` across every child row.

---

## 1. Existing SaaS-Readiness Foundations (Already Built)

1. **Configuration-First Layer (`store_settings`):** Tax rules, currency, locale, timezone, shipping fees/thresholds, order prefixes (`KM`), payment toggles, and policies are isolated in `store_settings` rather than hardcoded in code.
2. **Modular Layered API:** Validation, permissions (`server/utils/permissions.js`), controllers, transactional services, and parameterized SQL models are cleanly decoupled.
3. **Immutable Historical Snapshots & Ledgers:** `order_items`, `orders.shipping_address_snapshot`, `inventory_movements`, `payment_attempts`, and `audit_logs` already preserve point-in-time state cleanly.

---

## 2. Domain Boundary Classification (Where `business_id` Belongs)

Instead of adding a `business_id` column blindly to every table, classify tables into **Root Boundaries**, **Parent-Inherited Tables**, and **Cross-Tenant Identities**:

| Classification | Tables | Strategy & Reasoning |
|---|---|---|
| **Root Business Entity (New)** | `businesses` (promoted from `store_settings`) | Stores `id`, `slug`, `store_key`, domain/subdomain, plan status, and links 1:1 to store configuration. |
| **Tenant-Scoped Root Entities (Add `business_id`)** | `store_settings`, `categories`, `products`, `inventory_locations`, `suppliers`, `purchase_orders`, `coupons`, `carts`, `orders`, `returns`, `audit_logs` | Core aggregate roots queried directly by storefront or backoffice filters. Convert global `UNIQUE(sku)` / `UNIQUE(slug)` / `UNIQUE(code)` to composite `UNIQUE(business_id, ...)` constraints. |
| **Access Membership Boundary (New)** | `business_memberships` (`business_id`, `user_id`, `role`, `permissions`) | Replaces single global `users.role` + `users.permissions` when one person operates staff/manager access across multiple stores. |
| **Parent-Inherited Child Tables (No redundant `business_id`)** | `product_images`, `product_variants`, `inventory_levels`, `inventory_movements`, `stock_reservations`, `purchase_order_items`, `cart_items`, `order_items`, `payments`, `payment_attempts`, `shipments`, `shipment_items`, `return_items`, `reviews` | Strictly owned by an aggregate root (`product_id`, `order_id`, `location_id`, `cart_id`). Inherit tenant boundaries automatically via parent FKs + joins, preserving 3NF integrity and avoiding cross-tenant drift bugs. |
| **Account & Identity** | `users`, `addresses` | One shopper account can buy across multiple KoraMarket storefronts without re-registering; customer relationships (`business_customers` or `orders`) scope store analytics and customer notes per `business_id`. |

---

## 3. Staged Zero-Downtime Migration Plan

### Stage 1 — Additive Schema Expansion
1. Create `businesses (id, store_key, name, custom_domain, plan_tier, is_active, created_at)` and seed Business `#1` matching the existing `'default'` `store_settings` row.
2. Create `business_memberships` and backfill existing `admin` / `manager` / `staff` users into Business `#1`.
3. Add nullable `business_id INTEGER REFERENCES businesses(id)` to root tables (`categories`, `products`, `inventory_locations`, `suppliers`, `purchase_orders`, `coupons`, `carts`, `orders`, `returns`, `audit_logs`), backfill all existing rows to `1`, then enforce `NOT NULL`.
4. Replace single-column unique constraints (`products_sku_key`, `categories_slug_key`, `coupons_code_key`, `orders_order_number_key`) with composite `(business_id, ...)` unique indexes.

### Stage 2 — Request Tenant Resolution Middleware
1. Add `resolveTenant` middleware resolving `req.tenant` from:
   - Custom hostname / subdomain (`Host` header lookup in `businesses`),
   - Or explicit `X-Business-Slug` / `X-Business-Id` header on authenticated API requests, defaulting safely to Business `#1` in single-tenant mode.
2. Pass `req.tenant.id` into services/models (`WHERE business_id = $N`), verifying JWT + `business_memberships` for backoffice routes.

### Stage 3 — PostgreSQL Row-Level Security (Defense in Depth)
1. Enable `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` on tenant root tables using `SET LOCAL app.current_business_id = '<id>'` inside `withTransaction` (`server/config/db.js`).
2. Enforce composite index leading columns `(business_id, created_at DESC)` to maintain fast catalog, order, and reporting queries under multi-tenant scale.
