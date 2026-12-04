# KoraMarket — System Architecture

## 1. Architectural Style

KoraMarket uses a **decoupled three-tier architecture** designed cleanly for single-business configurability today and multi-business SaaS isolation later:

1. **Presentation Tier (`client/`):** React 19 + Vite 6 + Tailwind CSS v4 Single Page Application using Context providers (`SettingsContext`, `AuthContext`, `CartContext`, `ToastContext`) and Axios service modules.
2. **Application / API Tier (`server/`):** Node.js + Express 5 RESTful API using ES Modules (`"type": "module"`), JWT Bearer authentication, granular RBAC permission middleware (`authorizePermission`), and PostgreSQL transactions (`withTransaction`).
3. **Data Tier (`database/` + PostgreSQL 16):** 25 normalized 3NF tables with strict `CHECK` constraints, historical order snapshots, immutable triggers on `inventory_movements` and `audit_logs`, and incremental migrations (`001`–`005`).

```mermaid
flowchart LR
    subgraph Client["Frontend (React 19 + Vite 6 + Tailwind v4)"]
        UI["Storefront & Backoffice Pages"]
        CTX["Context (Settings, Auth/Perms, Cart, Toast)"]
        SVC["Axios Services (api.js)"]
        UI <--> CTX
        UI --> SVC
        CTX --> SVC
    end

    subgraph Server["Backend (Node.js + Express 5 API)"]
        MW["Helmet, CORS, Rate Limiter, Static Media"]
        AUTH["authenticate + authorizePermission"]
        VAL["express-validator Rules"]
        CTRL["Controllers + Audit Recorder"]
        BSVC["Services & Domain Workflows"]
        MOD["Parameterized SQL Models (withTransaction)"]
        MW --> AUTH --> VAL --> CTRL --> BSVC --> MOD
    end

    subgraph DB["PostgreSQL 16"]
        PG[("25 Tables + Immutable Ledger Triggers")]
    end

    SVC -->|"REST / JSON + Bearer JWT + Idempotency-Key"| MW
    MOD -->|"pg Pool ($1, $2...)"| PG
```

---

## 2. Backend Layered Responsibility Model

| Layer | Directory | Responsibility |
|---|---|---|
| **Config** | `server/config/` | Validated environment config (`env.js`) and `pg.Pool` + `withTransaction` helper (`db.js`). |
| **Routes** | `server/routes/` | Endpoint definitions chaining auth, permissions, validators, and controllers. |
| **Validators** | `server/validators/` | `express-validator` schemas guarding payloads before domain logic executes. |
| **Middleware** | `server/middleware/` | JWT verification, granular `authorizePermission` checks, validation handler, JSON error handler. |
| **Controllers** | `server/controllers/` | Request/response translation, `Idempotency-Key` header extraction, operational `recordAuditLog`. |
| **Services** | `server/services/` | Password hashing/recovery, order/return/inventory orchestration, RBAC self-lockout protections. |
| **Models** | `server/models/` | Parameterized SQL queries (`$1, $2...`), `SELECT ... FOR UPDATE` row locking, immutable ledger appends. |

---

## 3. Storefront & Backoffice Frontend Flows

- **`SettingsContext`:** Loads `GET /api/settings/public` at startup to drive currency formatting (`formatMoney`), tax display, free-shipping bar threshold, enabled payment options, and announcement banner.
- **`AuthContext`:** Stores JWT, resolves `isAdmin`, `isBackoffice` (`admin | manager | staff`), and `hasPermission(...)` helper used by `ProtectedRoute`, `Navbar`, and `AdminLayout` sidebar filtering.
- **`CartContext`:** Supports guest `localStorage` cart + promo code preview, merges items and coupon into `/api/cart` on sign-in, and renders `CartDrawer`, `CartPage`, and `CheckoutPage` consistently via `PromoCodeBox`.

---

## 4. Security & Integrity Controls Matrix

| Control Area | Implementation in KoraMarket |
|---|---|
| **SQL Injection Prevention** | 100% parameterized PostgreSQL queries; sort fields mapped via strict allowlists. |
| **Authentication & Passwords** | `bcryptjs` hashing (cost 12); reset & email verification tokens stored as SHA-256 hashes with expiry windows. |
| **Granular Backoffice RBAC** | `authorize('admin', 'manager', 'staff')` + `authorizePermission(...)` enforced server-side on every admin endpoint. |
| **Double-Charge / Duplicate Order Prevention** | Client generates checkout `Idempotency-Key`; backend locks/checks `(user_id, idempotency_key)` inside transaction. |
| **COD Financial Accuracy** | Unpaid COD orders remain `pending` until explicitly recorded as `collected`; settled revenue ignores uncollected COD orders. |
| **Immutable Audit & Stock Ledgers** | Database `BEFORE UPDATE OR DELETE` triggers block tampering with `inventory_movements` and `audit_logs`. |
| **Historical Receipt Preservation** | `order_items`, shipping addresses, and coupons snapshot prices/details at purchase time; ordered products soft-archive. |
