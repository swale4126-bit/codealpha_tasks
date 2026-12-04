import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../app.js';
import { query } from '../config/db.js';
import { calculateTotals } from '../models/cartModel.js';
import { getStoreSettings } from '../models/settingsModel.js';

describe('Phase 4B — Business Configuration & Dynamic Pricing API', () => {
  let adminToken;
  let customerToken;
  let customerId;
  let originalSettings;
  const testProductId = 12; // HydroCore Flask ($38.50)

  before(async () => {
    originalSettings = await getStoreSettings('default');

    const adminRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@koramarket.com', password: 'Admin@Kora2026!' });
    assert.equal(adminRes.status, 200);
    adminToken = adminRes.body.data.token;

    const customerRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'daniel@koramarket.com', password: 'Customer@Kora2026!' });
    assert.equal(customerRes.status, 200);
    customerToken = customerRes.body.data.token;
    customerId = customerRes.body.data.user.id;
  });

  after(async () => {
    // Clear Daniel's test cart
    const cartRes = await query('SELECT id FROM carts WHERE user_id = $1', [customerId]);
    if (cartRes.rows[0]) {
      await query('DELETE FROM cart_items WHERE cart_id = $1', [cartRes.rows[0].id]);
    }

    // Restore original store settings
    if (originalSettings) {
      await request(app)
        .put('/api/admin/settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          storeName: originalSettings.storeName,
          taxRate: originalSettings.taxRate,
          taxInclusive: originalSettings.taxInclusive,
          standardShippingFee: originalSettings.standardShippingFee,
          freeShippingThreshold: originalSettings.freeShippingThreshold,
          orderNumberPrefix: originalSettings.orderNumberPrefix,
          enableCod: originalSettings.enableCod,
          enableSimulatedCard: originalSettings.enableSimulatedCard,
          allowGuestCart: originalSettings.allowGuestCart,
        });
    }
  });

  it('GET /api/settings/public returns public business configuration without admin secrets', async () => {
    const res = await request(app).get('/api/settings/public');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.settings.storeName, originalSettings.storeName);
    assert.equal(res.body.data.settings.currencyCode, 'USD');
    assert.equal(res.body.data.settings.updatedBy, undefined);
    assert.equal(res.body.data.settings.orderNumberPrefix, undefined);
  });

  it('GET and PUT /api/admin/settings enforce admin RBAC', async () => {
    const unauth = await request(app).get('/api/admin/settings');
    assert.equal(unauth.status, 401);

    const forbidden = await request(app)
      .put('/api/admin/settings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ storeName: 'Hacked Store' });
    assert.equal(forbidden.status, 403);
  });

  it('PUT /api/admin/settings rejects disabling both payment methods with 400', async () => {
    const res = await request(app)
      .put('/api/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ enableCod: false, enableSimulatedCard: false });

    assert.equal(res.status, 400);
    assert.match(res.body.message, /At least one payment method/i);
  });

  it('PUT /api/admin/settings dynamically updates live cart pricing & tax calculations', async () => {
    // 1. Update taxRate to 10%, shipping to $15, free threshold to $50
    const updateRes = await request(app)
      .put('/api/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        taxRate: 0.1,
        taxInclusive: false,
        standardShippingFee: 15.0,
        freeShippingThreshold: 50.0,
        enableCod: false,
        enableSimulatedCard: true,
      });

    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.data.settings.taxRate, 0.1);
    assert.equal(updateRes.body.data.settings.standardShippingFee, 15);

    // 2. Add 1 unit ($38.50 < $50 threshold -> $15 shipping, $3.85 tax = $57.35)
    const addRes = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ productId: testProductId, quantity: 1 });

    assert.equal(addRes.status, 201);
    assert.equal(addRes.body.data.cart.subtotal, 38.5);
    assert.equal(addRes.body.data.cart.shippingFee, 15);
    assert.equal(addRes.body.data.cart.taxAmount, 3.85);
    assert.equal(addRes.body.data.cart.totalAmount, 57.35);

    // 3. Reject disabled COD checkout
    const disabledOrderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shippingAddress: {
          recipientName: 'Daniel Osei',
          phone: '+1-555-0198',
          streetLine1: '1180 Peachtree St NE',
          city: 'Atlanta',
          state: 'GA',
          postalCode: '30309',
        },
        paymentMethod: 'cash_on_delivery',
      });

    assert.equal(disabledOrderRes.status, 400);
    assert.match(disabledOrderRes.body.message, /disabled/i);
  });

  it('calculateTotals supports both tax-exclusive and tax-inclusive calculations', () => {
    const excl = calculateTotals(100, {
      freeShippingThreshold: 150,
      standardShippingFee: 10,
      taxRate: 0.1,
      taxInclusive: false,
    });
    assert.equal(excl.shippingFee, 10);
    assert.equal(excl.taxAmount, 10);
    assert.equal(excl.totalAmount, 120);

    const incl = calculateTotals(110, {
      freeShippingThreshold: 100,
      standardShippingFee: 10,
      taxRate: 0.1,
      taxInclusive: true,
    });
    assert.equal(incl.shippingFee, 0);
    assert.equal(incl.taxAmount, 10);
    assert.equal(incl.totalAmount, 110);
  });
});
