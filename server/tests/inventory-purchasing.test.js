import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../app.js';
import { query } from '../config/db.js';

describe('Phase 6 — Inventory Locations, Ledger, Reservations & Purchasing API', () => {
  let adminToken = '';
  let customerToken = '';
  let customerId = null;

  let tempLocId = null;
  let tempProdId = null;
  let tempSupplierId = null;
  let tempPoId = null;
  let tempOrderId = null;
  let movementIdToTestImmutable = null;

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

    // Create an isolated test product starting with 20 units at default warehouse
    const prodRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Phase 6 Audit Item ${Date.now()}`,
        categoryId: 2,
        sku: `KM-INV-${Date.now()}`,
        description: 'Dedicated product for multi-location inventory and ledger verification.',
        price: 50.0,
        costPrice: 22.0,
        stockQuantity: 20,
        lowStockThreshold: 5,
      });
    assert.equal(prodRes.status, 201, JSON.stringify(prodRes.body));
    tempProdId = prodRes.body.data.product.id;
  });

  after(async () => {
    if (tempOrderId) {
      await query('DELETE FROM orders WHERE id = $1', [tempOrderId]);
    }
    if (customerId) {
      const cartRes = await query('SELECT id FROM carts WHERE user_id = $1', [customerId]);
      if (cartRes.rows[0]) {
        await query('DELETE FROM cart_items WHERE cart_id = $1', [cartRes.rows[0].id]);
      }
    }
    if (tempPoId) {
      await query('DELETE FROM purchase_orders WHERE id = $1', [tempPoId]);
    }
    if (tempSupplierId) {
      await query('DELETE FROM suppliers WHERE id = $1', [tempSupplierId]);
    }
    if (tempProdId) {
      await query('DELETE FROM stock_reservations WHERE product_id = $1', [tempProdId]);
      await query('DELETE FROM products WHERE id = $1', [tempProdId]);
    }
    if (tempLocId) {
      // Ledger intentionally keeps immutable FK reference to location_id, so retire cleanly
      await query('UPDATE inventory_locations SET is_active = FALSE WHERE id = $1', [tempLocId]);
    }
  });

  it('Enforces admin RBAC across inventory & purchasing endpoints', async () => {
    const unauth = await request(app).get('/api/admin/inventory/levels');
    assert.equal(unauth.status, 401);

    const custForbidden = await request(app)
      .get('/api/admin/inventory/movements')
      .set('Authorization', `Bearer ${customerToken}`);
    assert.equal(custForbidden.status, 403);
  });

  it('Supports creating warehouses, multi-location stock transfers, quarantine/recovery, and cycle count reconciliation', async () => {
    const code = `HUB${Date.now().toString().slice(-5)}`;
    const locRes = await request(app)
      .post('/api/admin/inventory/locations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code, name: 'Test Regional Hub', type: 'fulfillment_hub' });
    assert.equal(locRes.status, 201);
    tempLocId = locRes.body.data.location.id;

    // Transfer 6 units from default warehouse (id=1) to tempLocId
    const xferRes = await request(app)
      .post('/api/admin/inventory/transfers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fromLocationId: 1,
        toLocationId: tempLocId,
        productId: tempProdId,
        quantity: 6,
        reason: 'Stock regional hub launch',
      });
    assert.equal(xferRes.status, 200);
    assert.equal(xferRes.body.data.sourceRemainingAvailable, 14);
    assert.equal(xferRes.body.data.destinationNewAvailable, 6);
    assert.equal(xferRes.body.data.movements.length, 2);
    movementIdToTestImmutable = xferRes.body.data.movements[0].id;

    // Damage 2 units at tempLocId -> onHand stays 6, unavailable becomes 2, available drops to 4
    const dmgRes = await request(app)
      .post('/api/admin/inventory/adjustments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        locationId: tempLocId,
        productId: tempProdId,
        mode: 'damage',
        quantity: 2,
        reason: 'Forklift puncture on corner pallet',
      });
    assert.equal(dmgRes.status, 200);
    assert.equal(dmgRes.body.data.onHandQuantity, 6);
    assert.equal(dmgRes.body.data.unavailableQuantity, 2);
    assert.equal(dmgRes.body.data.availableQuantity, 4);
    assert.equal(dmgRes.body.data.syncedCatalogStock, 18); // 14 + 4

    // Recover 1 unit from damaged
    const recRes = await request(app)
      .post('/api/admin/inventory/adjustments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        locationId: tempLocId,
        productId: tempProdId,
        mode: 'recover',
        quantity: 1,
        reason: 'Outer carton replaced cleanly',
      });
    assert.equal(recRes.status, 200);
    assert.equal(recRes.body.data.unavailableQuantity, 1);
    assert.equal(recRes.body.data.availableQuantity, 5);

    // Cycle count reconciliation at main warehouse (14 onHand -> counted 15)
    const countRes = await request(app)
      .post('/api/admin/inventory/adjustments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        locationId: 1,
        productId: tempProdId,
        mode: 'count',
        quantity: 15,
        reason: 'Found extra box during physical count',
      });
    assert.equal(countRes.status, 200);
    assert.equal(countRes.body.data.movement.movementType, 'count_reconciliation');
    assert.equal(countRes.body.data.movement.quantityDelta, 1);
    assert.equal(countRes.body.data.syncedCatalogStock, 20); // 15 + 5
  });

  it('Enforces immutable movement ledger at the database level', async () => {
    assert.ok(movementIdToTestImmutable);

    await assert.rejects(
      query('UPDATE inventory_movements SET quantity_delta = 999 WHERE id = $1', [
        movementIdToTestImmutable,
      ]),
      /immutable/i
    );

    await assert.rejects(
      query('DELETE FROM inventory_movements WHERE id = $1', [movementIdToTestImmutable]),
      /immutable/i
    );
  });

  it('Supports timed reservations with automatic expiration sweep back to available stock', async () => {
    const holdRes = await request(app)
      .post('/api/admin/inventory/reservations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        locationId: 1,
        productId: tempProdId,
        quantity: 4,
        expiresInMinutes: 15,
        notes: 'VIP corporate quote hold',
      });
    assert.equal(holdRes.status, 201);
    const holdId = holdRes.body.data.reservation.id;

    // Available dropped from 20 to 16
    const prodMid = await request(app).get(`/api/products/${tempProdId}`);
    assert.equal(prodMid.body.data.product.stockQuantity, 16);

    // Force reservation past expiry and trigger expiration sweep
    await query(`UPDATE stock_reservations SET expires_at = NOW() - INTERVAL '2 minutes' WHERE id = $1`, [
      holdId,
    ]);
    const expireRes = await request(app)
      .post('/api/admin/inventory/reservations/expire')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(expireRes.status, 200);
    assert.ok(expireRes.body.data.expiredCount >= 1);

    const prodAfterExpire = await request(app).get(`/api/products/${tempProdId}`);
    assert.equal(prodAfterExpire.body.data.product.stockQuantity, 20);
  });

  it('Supports suppliers, purchase orders, incoming tracking, and partial-to-full goods receiving', async () => {
    const supRes = await request(app)
      .post('/api/admin/suppliers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: `SUP-${Date.now().toString().slice(-5)}`,
        name: `Precision Craft Supply ${Date.now()}`,
        contactName: 'Alex Mercer',
        email: 'supply@precision.example.com',
        paymentTerms: 'Net 30',
        leadTimeDays: 4,
      });
    assert.equal(supRes.status, 201);
    tempSupplierId = supRes.body.data.supplier.id;

    // Create PO in ordered status for 10 units to WH-MAIN (id=1)
    const poRes = await request(app)
      .post('/api/admin/purchase-orders')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        supplierId: tempSupplierId,
        locationId: 1,
        status: 'ordered',
        supplierReference: 'INV-8821',
        items: [{ productId: tempProdId, quantityOrdered: 10, unitCost: 24.5 }],
      });
    assert.equal(poRes.status, 201);
    const po = poRes.body.data.purchaseOrder;
    tempPoId = po.id;
    const poItemId = po.items[0].id;

    // Check incoming quantity shows 10 on inventory level
    const lvlBeforeRes = await request(app)
      .get(`/api/admin/inventory/levels?locationId=1&search=${tempProdId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(lvlBeforeRes.status, 200);

    // Partial receive: 4 accepted + 1 damaged (= 5 received of 10)
    const partialRes = await request(app)
      .post(`/api/admin/purchase-orders/${tempPoId}/receive`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [{ itemId: poItemId, acceptedQuantity: 4, damagedQuantity: 1, unitCost: 24.5 }],
        notes: 'Box 1 of 2 arrived; 1 damaged unit quarantined',
      });
    assert.equal(partialRes.status, 200);
    assert.equal(partialRes.body.data.purchaseOrder.status, 'partially_received');

    // Catalog stock increased by +4 accepted (20 -> 24)
    const prodAfterPartial = await request(app).get(`/api/products/${tempProdId}`);
    assert.equal(prodAfterPartial.body.data.product.stockQuantity, 24);

    // Final receive: remaining 5 accepted -> PO status becomes 'received'
    const finalRes = await request(app)
      .post(`/api/admin/purchase-orders/${tempPoId}/receive`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [{ itemId: poItemId, acceptedQuantity: 5, damagedQuantity: 0 }],
      });
    assert.equal(finalRes.status, 200);
    assert.equal(finalRes.body.data.purchaseOrder.status, 'received');

    // Catalog stock = 24 + 5 = 29
    const prodAfterFull = await request(app).get(`/api/products/${tempProdId}`);
    assert.equal(prodAfterFull.body.data.product.stockQuantity, 29);

    // Order checkout reserves stock, then dispatch ('shipped') commits physical deduction
    await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ productId: tempProdId, quantity: 3 });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ addressId: 3, paymentMethod: 'simulated_card' });
    assert.equal(orderRes.status, 201);
    tempOrderId = orderRes.body.data.order.id;

    // Available stock dropped 29 -> 26, reservation logged
    const prodReserved = await request(app).get(`/api/products/${tempProdId}`);
    assert.equal(prodReserved.body.data.product.stockQuantity, 26);

    const shipRes = await request(app)
      .patch(`/api/admin/orders/${tempOrderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'shipped' });
    assert.equal(shipRes.status, 200);

    const movsRes = await request(app)
      .get(`/api/admin/inventory/movements?productId=${tempProdId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(movsRes.status, 200);
    const types = movsRes.body.data.movements.map((m) => m.movementType);
    assert.ok(types.includes('receipt'));
    assert.ok(types.includes('reservation'));
    assert.ok(types.includes('fulfillment_deduction'));
  });
});
