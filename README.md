# KoraMarket — Professional Full-Stack E-commerce & Retail Operations Platform

[![Node.js](https://img.shields.io/badge/Node.js-v24.x-339933?logo=node.js)](https://nodejs.org)
[![Express](https://img.shields.io/badge/Express-v5.x-000000?logo=express)](https://expressjs.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-v16.x-4169E1?logo=postgresql)](https://www.postgresql.org)
[![React](https://img.shields.io/badge/React-v19.x-61DAFB?logo=react)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-v6.x-646CFF?logo=vite)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4.x-06B6D4?logo=tailwindcss)](https://tailwindcss.com)
[![Tests](https://img.shields.io/badge/Integration_Tests-57%2F57_Passing-brightgreen)](./server/tests)

> **Origin:** CodeAlpha Full-Stack Development Internship — Task 1 (`Simple-E-commerce-Store`) upgraded into a configurable, operations-complete single-business retail management platform prepared for future multi-tenant SaaS expansion.

---

## 1. Platform Overview

**KoraMarket** is a full-stack e-commerce storefront and backoffice retail operations platform built with **React 19**, **Vite 6**, **Tailwind CSS v4**, **Node.js (ES Modules)**, **Express 5**, and **PostgreSQL 16**.

It combines a fast storefront experience with real operational controls across business settings, product variants, multi-warehouse inventory ledger accounting, supplier purchasing, promo codes, idempotent checkout, COD payment verification, split parcel shipments, customer/admin RMAs, staff permission controls, and an append-only audit log.

---

## 2. Core Platform Capabilities

### Storefront Experience
- **Configuration-Driven Branding & Pricing (`store_settings`):** Store name, tagline, currency, locale, tax mode (inclusive or exclusive), shipping fees, free-shipping threshold, announcement banner, and allowed payment methods load dynamically without code edits.
- **Catalog, Subcategories & Product Variants:** Hierarchical departments, brand/rating/price/stock filters, multi-image galleries, SKU-level product variants (size, color, storage/model) with per-variant pricing and stock, and merchant replies on approved customer reviews.
- **Promotions, Cart & Idempotent Checkout:** Persistent database cart for signed-in shoppers, `localStorage` guest cart with promo preview + login merge, server-authoritative coupon validation (`percentage`, `fixed_amount`, `free_shipping`), and `Idempotency-Key` checkout protection with atomic row-locked inventory reservations.
- **Account Security & Order Lifecycle Tracking:** Registration, JWT authentication, email verification & password reset token flows, saved address book, visual order status timeline, split shipment tracking numbers, payment attempts ledger, and self-service Return Request (RMA) submission on delivered orders.

### Backoffice Operations & Staff Controls
- **Granular Staff & Role-Based Access Control (RBAC):** Supports `admin`, `manager`, and `staff` tiers governed by fine-grained permissions (`reports.view`, `orders.manage`, `returns.manage`, `catalog.manage`, `inventory.manage`, `promotions.manage`, `reviews.moderate`, `customers.manage`, `settings.manage`, `staff.manage`).
- **Operational Dashboard & Telemetry:** Net settled revenue (net of refunds, excluding uncollected COD), pending COD cash queue, unfulfilled order counts, open RMAs, review queue, discount savings, and 30-day category analytics.
- **Multi-Location Inventory Ledger & Purchasing:** Warehouses/locations, on-hand/reserved/unavailable/available accounting, immutable `inventory_movements` ledger trigger, timed reservation sweeps, supplier directory, purchase orders (`draft` → `ordered` → `partially_received` → `received`).
- **Fulfillment, COD Collection & Returns:** Dispatch partial or full shipments across locations, explicitly record Cash on Delivery collections (`collected`), issue full/partial refunds with `payment_attempts` logging, and process RMAs (`approved`, `received` into sellable or damaged quarantine stock, `refunded`, `rejected`).
- **Moderation, Customers & Audit Trail:** Moderate customer reviews and post store replies, inspect customer dossiers and internal staff notes, and query the append-only `audit_logs` ledger.

---

## 3. Technology Stack

| Layer | Technologies Used |
|---|---|
| **Frontend** | React 19, Vite 6, Tailwind CSS v4, React Router 7, Axios, Context API, Lucide React |
| **Backend** | Node.js 24 (ESM), Express 5, `pg` Connection Pool, `jsonwebtoken`, `bcryptjs`, `express-validator`, `helmet`, `cors`, `express-rate-limit` |
| **Database** | PostgreSQL 16 (25 normalized tables in 3NF, immutable ledger triggers, check constraints, partial unique indexes, incremental migrations `001`–`005`) |
| **Verification** | Node.js Test Runner (`node:test`), Supertest, ESLint (Client & Server), Vite Production Build |

---

## 4. Development & Setup Guide

### Prerequisites
- **Node.js:** v20+ (tested on Node.js v24)
- **PostgreSQL:** v16 running locally on port `5432`

### Step 1: Initialize PostgreSQL Database
```powershell
psql -U postgres -c "CREATE DATABASE koramarket;"
psql -U postgres -d koramarket -f database/schema.sql
psql -U postgres -d koramarket -f database/seed.sql
```
> **Upgrading an existing database?** Run incremental SQL files under `database/migrations/` (`001` through `005`) in order.

### Step 2: Configure Environment & Install Dependencies
```powershell
cd server
npm install
cp .env.example .env
# Edit server/.env with PostgreSQL password and JWT_SECRET

cd ../client
npm install
cp .env.example .env
```

### Step 3: Run Development Servers
From the repository root (two terminals):
```powershell
npm run server   # Starts Express API on http://localhost:5000
npm run client   # Starts Vite storefront/admin SPA on http://localhost:5173
```

---

## 5. Seeded Evaluation Accounts

| Role | Email | Password | Access |
|---|---|---|---|
| **Administrator** | `admin@koramarket.com` | `Admin@Kora2026!` | Full access to Storefront + all Backoffice modules |
| **Customer (Amina)** | `amina@koramarket.com` | `Customer@Kora2026!` | Verified customer storefront, cart, checkout & orders |
| **Customer (Daniel)** | `daniel@koramarket.com` | `Customer@Kora2026!` | Verified customer storefront, addresses & seeded order history |

Demo promo codes seeded for checkout: `WELCOME10` (10% off $50+, cap $40) and `FREESHIP` (free shipping $25+).

---

## 6. Verification & Automated Test Suite

```powershell
# Backend integration tests (runs 10 test suites / 57 tests against PostgreSQL)
npm --prefix server test

# Backend & Frontend ESLint checks
npm --prefix server run lint
npm --prefix client run lint

# Frontend production build verification
npm --prefix client run build
```

Verified integration test suites (`57/57` passing):
- `health.test.js` — Health endpoint & JSON 404 fallback
- `auth.test.js` — Registration, login, JWT verification, profile, password rotation, addresses
- `settings-pricing.test.js` — Store settings configuration, dynamic pricing, inclusive/exclusive tax
- `catalog.test.js` & `catalog-variants.test.js` — Subcategories, variants, cost-price isolation, bulk actions, image uploads, reviews
- `inventory-purchasing.test.js` — Multi-warehouse transfers, immutable stock ledger, reservations, suppliers, purchase orders
- `cart-orders.test.js` & `orders-payments-returns.test.js` — Cart merge, promo coupons, idempotent checkout, COD collection fix, split shipments, RMAs & refunds
- `admin.test.js` & `staff-reviews-audit.test.js` — Analytics KPIs, staff RBAC permissions, review moderation, auth reset/verification tokens, customer notes, immutable `audit_logs`

---

## 7. Architecture & Design Documentation

- **[Architecture Overview](docs/architecture.md)** — Layered backend, React context flow, and security controls matrix
- **[PostgreSQL Database Design](docs/database-design.md)** — 25 normalized tables, ledger triggers, and historical snapshot rules
- **[REST API Documentation](docs/api-documentation.md)** — Public storefront, authenticated customer, and permission-scoped backoffice endpoints
- **[Multi-Tenant SaaS Migration Strategy](docs/saas-migration-strategy.md)** — Domain boundary design for introducing `business_id` without polluting child tables

---

## 8. Simulated Payment Notice
KoraMarket uses **Cash on Delivery (COD)** (`pending` → `collected` upon verified cash receipt) and **Simulated Demo Card (Test Mode)** (`simulated_paid`). No real credit card numbers or external payment gateways are processed.
