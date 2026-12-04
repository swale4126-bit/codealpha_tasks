import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../app.js';
import { query } from '../config/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Minimal valid 1x1 transparent PNG
const VALID_1PX_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('Phase 5B — Rich Catalog Metadata, Variants, Subcategories & Bulk Actions API', () => {
  let adminToken = '';
  let customerToken = '';
  let customerId = null;

  let parentCatId = null;
  let subCatId = null;
  let variantProductId = null;
  let draftProductId = null;
  let variantAId = null;
  let variantBId = null;
  let variantOrderId = null;
  let uploadedFilePath = null;

  before(async () => {
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@koramarket.com',
      password: 'Admin@Kora2026!',
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.body.data.token;

    const custLogin = await request(app).post('/api/auth/login').send({
      email: 'daniel@koramarket.com',
      password: 'Customer@Kora2026!',
    });
    assert.equal(custLogin.status, 200);
    customerToken = custLogin.body.data.token;
    customerId = custLogin.body.data.user.id;
  });

  after(async () => {
    if (variantOrderId) {
      await query('DELETE FROM orders WHERE id = $1', [variantOrderId]);
    }
    if (customerId) {
      const cartRes = await query('SELECT id FROM carts WHERE user_id = $1', [customerId]);
      if (cartRes.rows[0]) {
        await query('DELETE FROM cart_items WHERE cart_id = $1', [cartRes.rows[0].id]);
      }
    }
    if (variantProductId) {
      await query('DELETE FROM products WHERE id = $1', [variantProductId]);
    }
    if (draftProductId) {
      await query('DELETE FROM products WHERE id = $1', [draftProductId]);
    }
    if (subCatId) {
      await query('DELETE FROM categories WHERE id = $1', [subCatId]);
    }
    if (parentCatId) {
      await query('DELETE FROM categories WHERE id = $1', [parentCatId]);
    }
    if (uploadedFilePath) {
      await fs.unlink(uploadedFilePath).catch(() => {});
    }
  });

  it('Supports parent categories & nested subcategories with parent-delete protection', async () => {
    const stamp = Date.now();
    const parentRes = await request(app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Test Apparel ${stamp}` });
    assert.equal(parentRes.status, 201);
    parentCatId = parentRes.body.data.category.id;

    const subRes = await request(app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Test Outerwear ${stamp}`,
        parentId: parentCatId,
        description: 'Nested subcategory for Phase 5 tests.',
      });
    assert.equal(subRes.status, 201);
    subCatId = subRes.body.data.category.id;
    assert.equal(subRes.body.data.category.parentId, parentCatId);

    // Deleting parent with active subcategory must return 409 Conflict
    const parentDeleteConflict = await request(app)
      .delete(`/api/categories/${parentCatId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(parentDeleteConflict.status, 409);
  });

  it('Creates multi-variant product with metadata, keeps costPrice admin-only, and filters by parent category', async () => {
    const skuPrefix = `KM-P5-${Date.now()}`;
    const createRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Alpine Merino Shell Jacket',
        categoryId: subCatId,
        sku: skuPrefix,
        barcode: '990011223344',
        brand: 'KoraOutdoor',
        shortDescription: 'Breathable 3-layer merino storm shell.',
        description: 'Engineered 3-layer merino softshell with taped seams, articulated hood, and underarm vents.',
        status: 'active',
        price: 160,
        compareAtPrice: 199,
        costPrice: 78.5,
        stockQuantity: 0,
        weight: 0.65,
        weightUnit: 'kg',
        dimensions: { length: 35, width: 28, height: 6, unit: 'cm' },
        seoTitle: 'Alpine Merino Shell Jacket | All-Weather Breathable Outer Layer',
        seoDescription: 'Tested waterproof merino softshell with taped seams.',
        specifications: [
          { name: 'Fabric', value: '3-Layer Merino Membrane' },
          { name: 'Waterproof Rating', value: '20,000 mm' },
        ],
        variantOptions: [
          { name: 'Color', values: ['Charcoal', 'Sage'] },
          { name: 'Size', values: ['M'] },
        ],
        variants: [
          {
            sku: `${skuPrefix}-CHR-M`,
            barcode: '990011223345',
            title: 'Charcoal / M',
            optionValues: { Color: 'Charcoal', Size: 'M' },
            price: 160,
            compareAtPrice: 199,
            costPrice: 78.5,
            stockQuantity: 5,
            lowStockThreshold: 2,
          },
          {
            sku: `${skuPrefix}-SGE-M`,
            barcode: '990011223346',
            title: 'Sage / M',
            optionValues: { Color: 'Sage', Size: 'M' },
            price: 175,
            costPrice: 82.0,
            stockQuantity: 3,
            lowStockThreshold: 2,
          },
        ],
      });

    assert.equal(createRes.status, 201, JSON.stringify(createRes.body));
    const created = createRes.body.data.product;
    variantProductId = created.id;
    assert.equal(created.brand, 'KoraOutdoor');
    assert.equal(created.hasVariants, true);
    assert.equal(created.stockQuantity, 8); // Synced sum 5 + 3
    assert.equal(created.costPrice, 78.5);
    assert.equal(created.variants.length, 2);
    variantAId = created.variants[0].id;
    variantBId = created.variants[1].id;

    // Public catalog query by PARENT category slug finds product in subcategory, and omits costPrice
    const parentListRes = await request(app).get(
      `/api/products?category=${parentCatId}&brand=KoraOutdoor`
    );
    assert.equal(parentListRes.status, 200);
    assert.equal(parentListRes.body.data.products.length, 1);
    assert.equal(parentListRes.body.data.products[0].id, variantProductId);
    assert.equal(parentListRes.body.data.products[0].costPrice, undefined);

    // Public detail endpoint omits costPrice on both product and variants
    const publicDetail = await request(app).get(`/api/products/${variantProductId}`);
    assert.equal(publicDetail.status, 200);
    assert.equal(publicDetail.body.data.product.costPrice, undefined);
    assert.equal(publicDetail.body.data.product.variants[0].costPrice, undefined);
    assert.equal(publicDetail.body.data.product.specifications.length, 2);

    // Variant SKU search works cleanly
    const varSearch = await request(app).get(`/api/products?search=${skuPrefix}-SGE-M`);
    assert.equal(varSearch.status, 200);
    assert.equal(varSearch.body.data.products.length, 1);
  });

  it('Enforces variant selection in cart, supports multiple variants of same product, deducts & restores variant stock on checkout/cancel', async () => {
    // Missing variantId on multi-variant product -> 400
    const missingVarRes = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ productId: variantProductId, quantity: 1 });
    assert.equal(missingVarRes.status, 400);
    assert.match(missingVarRes.body.message, /select an option/i);

    // Add variant A (qty 2) and variant B (qty 1) as separate cart lines
    const addARes = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ productId: variantProductId, variantId: variantAId, quantity: 2 });
    assert.equal(addARes.status, 201);

    const addBRes = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ productId: variantProductId, variantId: variantBId, quantity: 1 });
    assert.equal(addBRes.status, 201);
    assert.equal(addBRes.body.data.cart.items.length, 2);
    assert.equal(addBRes.body.data.cart.subtotal, 495); // 2*160 + 1*175

    // Checkout atomically deducts each variant's stock and syncs parent stock
    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ addressId: 3, paymentMethod: 'simulated_card' });
    assert.equal(orderRes.status, 201);
    variantOrderId = orderRes.body.data.order.id;
    assert.equal(orderRes.body.data.order.items.length, 2);
    assert.equal(orderRes.body.data.order.items[0].variantTitle, 'Charcoal / M');

    const stockAfterOrder = await query(
      `SELECT p.stock_quantity AS parent_stock,
              (SELECT stock_quantity FROM product_variants WHERE id = $2) AS var_a,
              (SELECT stock_quantity FROM product_variants WHERE id = $3) AS var_b
       FROM products p WHERE p.id = $1`,
      [variantProductId, variantAId, variantBId]
    );
    assert.equal(stockAfterOrder.rows[0].var_a, 3); // 5 - 2
    assert.equal(stockAfterOrder.rows[0].var_b, 2); // 3 - 1
    assert.equal(stockAfterOrder.rows[0].parent_stock, 5); // 3 + 2

    // Cancel order restores per-variant stock and parent sum
    const cancelRes = await request(app)
      .patch(`/api/orders/${variantOrderId}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`);
    assert.equal(cancelRes.status, 200);

    const stockAfterCancel = await query(
      `SELECT p.stock_quantity AS parent_stock,
              (SELECT stock_quantity FROM product_variants WHERE id = $2) AS var_a,
              (SELECT stock_quantity FROM product_variants WHERE id = $3) AS var_b
       FROM products p WHERE p.id = $1`,
      [variantProductId, variantAId, variantBId]
    );
    assert.equal(stockAfterCancel.rows[0].var_a, 5);
    assert.equal(stockAfterCancel.rows[0].var_b, 3);
    assert.equal(stockAfterCancel.rows[0].parent_stock, 8);
  });

  it('Handles draft products, bulk status updates, bulk category assignment, and local image upload', async () => {
    const draftSku = `KM-DFT-${Date.now()}`;
    const draftRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Draft Minimalist Pen',
        categoryId: subCatId,
        sku: draftSku,
        description: 'Precision machined titanium rollerball pen in draft mode.',
        price: 68,
        stockQuantity: 12,
        status: 'draft',
      });
    assert.equal(draftRes.status, 201);
    draftProductId = draftRes.body.data.product.id;
    assert.equal(draftRes.body.data.product.status, 'draft');
    assert.equal(draftRes.body.data.product.isActive, false);

    // Draft must NOT be visible on public storefront
    const publicDraftCheck = await request(app).get(`/api/products/${draftProductId}`);
    assert.equal(publicDraftCheck.status, 404);

    // Bulk status publish makes draft visible
    const bulkStatusRes = await request(app)
      .patch('/api/admin/products/bulk-status')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ productIds: [draftProductId], status: 'active' });
    assert.equal(bulkStatusRes.status, 200);
    assert.equal(bulkStatusRes.body.data.updatedCount, 1);

    const nowVisibleRes = await request(app).get(`/api/products/${draftProductId}`);
    assert.equal(nowVisibleRes.status, 200);

    // Bulk category assign
    const bulkCatRes = await request(app)
      .patch('/api/admin/products/bulk-category')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ productIds: [draftProductId], categoryId: parentCatId });
    assert.equal(bulkCatRes.status, 200);
    assert.equal(bulkCatRes.body.data.updatedCount, 1);

    // Reject invalid disguised image upload
    const badUpload = await request(app)
      .post('/api/admin/uploads/product-image')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fileName: 'fake.png',
        mimeType: 'image/png',
        dataBase64: Buffer.from('not-a-real-png-binary').toString('base64'),
      });
    assert.equal(badUpload.status, 400);

    // Valid PNG upload succeeds and is served cleanly over HTTP
    const goodUpload = await request(app)
      .post('/api/admin/uploads/product-image')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fileName: 'swatch.png',
        mimeType: 'image/png',
        dataBase64: VALID_1PX_PNG_BASE64,
      });
    assert.equal(goodUpload.status, 201);
    const uploadedUrl = goodUpload.body.data.imageUrl;
    assert.match(uploadedUrl, /^\/uploads\/products\/.+\.png$/);
    uploadedFilePath = path.resolve(__dirname, '..', uploadedUrl.replace(/^\//, ''));

    const serveRes = await request(app).get(uploadedUrl);
    assert.equal(serveRes.status, 200);
  });
});
