# KoraMarket — REST API Documentation

> **Base URL (Local Development):** `http://localhost:5000/api`  
> **Authentication Header:** `Authorization: Bearer <JWT_TOKEN>`  
> **Idempotency Header (Checkout):** `Idempotency-Key: <uuid>`

---

## 1. System Health & Storefront Configuration

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | Public | Verifies API server status and PostgreSQL connectivity. |
| `GET` | `/settings/public` | Public | Returns currency, tax rate/mode, shipping thresholds, branding, policies, and enabled payment methods. |

---

## 2. Authentication, Recovery & Profile (`/api/auth`)

| Method | Endpoint | Auth | Body / Purpose |
|---|---|---|---|
| `POST` | `/auth/register` | Public | `{ fullName, email, password, phone? }` → creates account + cart (`201`). |
| `POST` | `/auth/login` | Public | `{ email, password }` → verifies credentials, updates `last_login_at`, returns `{ user, token }`. |
| `POST` | `/auth/forgot-password` | Public | `{ email }` → issues 1-hour SHA-256 reset token (includes dev preview in non-prod). |
| `POST` | `/auth/reset-password` | Public | `{ token, newPassword }` → verifies token and rotates password hash cleanly. |
| `POST` | `/auth/verify-email` | Public | `{ token }` → verifies 24-hour email verification token. |
| `POST` | `/auth/request-verification` | Bearer | Generates new email verification token for current user. |
| `GET` | `/auth/me` | Bearer | Returns authenticated profile including `role`, `permissions`, and `emailVerified`. |
| `PATCH` | `/auth/profile` | Bearer | `{ fullName?, phone? }` → updates profile. |
| `PATCH` | `/auth/password` | Bearer | `{ currentPassword, newPassword }` → updates password. |

---

## 3. Addresses, Categories, Products & Reviews

- **Addresses (`/api/addresses`):** `GET /`, `POST /`, `PUT /:id`, `PATCH /:id/default`, `DELETE /:id` (owner-isolated).
- **Categories (`/api/categories`):** `GET /`, `GET /:slug`, and `catalog.manage` protected `POST /`, `PUT /:id`, `DELETE /:id` (supports nested `parentId`).
- **Products (`/api/products`):**
  - `GET /`: Supports `search`, `category`, `brand`, `minPrice`, `maxPrice`, `minRating`, `inStock`, `featured`, `sort`, `page`, `limit`.
  - `GET /:idOrSlug`: Product details, `images[]`, `variants[]`, category breadcrumbs, rating summary, and related products.
  - `POST /`, `PUT /:id`, `DELETE /:id`: Requires `catalog.manage` permission; supports variants, `costPrice`, SEO metadata, and order-safe archiving.
- **Reviews (`/api/products/:id/reviews` & `/api/reviews`):**
  - `GET /products/:id/reviews`: Returns `approved` reviews, rating breakdown, and merchant `adminReply`.
  - `POST /products/:id/reviews`: Authenticated customer submits rating (1–5), optional title, comment.
  - `DELETE /reviews/:id`: Owner or `reviews.moderate` permission.

---

## 4. Cart, Coupons & Orders

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/cart` | Bearer | Persistent cart with server-calculated subtotal, promo discount, shipping, and tax. |
| `POST` | `/cart/preview-coupon` | Public | Validates coupon rules for guest carts `{ code, subtotal }`. |
| `POST` | `/cart/coupon` | Bearer | Applies promo `{ code }` to persistent cart. |
| `DELETE` | `/cart/coupon` | Bearer | Removes applied promo code from cart. |
| `POST` | `/cart/items`, `PATCH /cart/items/:itemId`, `DELETE /cart/items/:itemId`, `DELETE /cart`, `POST /cart/merge` | Bearer | Variant-aware cart line management bounded by live available stock. |
| `POST` | `/orders` | Bearer | Atomic checkout supporting `Idempotency-Key` replay (`200`), promo evaluation, stock reservation/deduction, and `payment_attempts`. |
| `GET` | `/orders/my-orders` | Bearer | Customer paginated order history. |
| `GET` | `/orders/:id` | Bearer | Owner or `orders.manage`/`returns.manage` staff; returns items, `paymentAttempts`, `shipments`, and `returns`. |
| `PATCH` | `/orders/:id/cancel` | Bearer | Owner cancels `pending`/`confirmed` order, restoring stock and logging refund/void. |
| `GET`, `POST` | `/orders/:id/returns` | Bearer | Customer requests/views Return Merchandising Authorizations (RMA) on `delivered` orders. |

---

## 5. Backoffice Operations (`/api/admin`)

All `/api/admin/*` routes enforce `authenticate` + `authorize('admin', 'manager', 'staff')` + granular `authorizePermission(...)`:

| Area | Permission | Endpoints |
|---|---|---|
| **Dashboard & Analytics** | `reports.view` | `GET /admin/dashboard`, `GET /admin/sales-summary`, `GET /admin/audit-logs` |
| **Store Settings** | `settings.manage` | `GET /admin/settings`, `PUT /admin/settings` |
| **Catalog Ops** | `catalog.manage` | `GET /admin/products`, `GET /admin/products/:id`, `PATCH /admin/products/bulk-status`, `PATCH /admin/products/bulk-category`, `POST /admin/uploads/product-image` |
| **Inventory & Warehouses** | `inventory.manage` | `GET/POST/PATCH /admin/inventory/locations*`, `GET /admin/inventory/levels`, `GET /admin/inventory/movements`, `GET /admin/inventory/report`, `POST /admin/inventory/adjustments`, `POST /admin/inventory/transfers`, `POST /admin/inventory/reservations*` |
| **Suppliers & Purchasing** | `inventory.manage` | `GET/POST/PATCH /admin/suppliers*`, `GET/POST/PATCH /admin/purchase-orders*`, `POST /admin/purchase-orders/:id/receive` |
| **Orders & COD Payments** | `orders.manage` | `GET /admin/orders`, `PATCH /admin/orders/:id/status`, `POST /admin/orders/:id/payment-collect`, `POST /admin/orders/:id/payment-refund`, `POST /admin/orders/:id/shipments`, `PATCH /admin/shipments/:id` |
| **Returns (RMAs)** | `returns.manage` | `GET /admin/returns`, `PATCH /admin/returns/:id` |
| **Promotions / Coupons** | `promotions.manage` | `GET /admin/coupons`, `POST /admin/coupons`, `PATCH /admin/coupons/:id` |
| **Customers** | `customers.manage` | `GET /admin/customers`, `GET /admin/customers/:id`, `PATCH /admin/customers/:id/status`, `PATCH /admin/customers/:id/notes` |
| **Review Moderation** | `reviews.moderate` | `GET /admin/reviews`, `PATCH /admin/reviews/:id` |
| **Staff & Permissions** | `staff.manage` | `GET /admin/staff`, `POST /admin/staff`, `PATCH /admin/staff/:id` |
