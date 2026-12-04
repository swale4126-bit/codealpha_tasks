import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../app.js';
import { query } from '../config/db.js';

describe('Phase 7 — Coupons, Idempotent Checkout, COD Collection, Shipments & Returns API', () => {
  let adminToken = '';
  let customerToken = '';
  let customerId = null;

  let tempProdId = null;
  let tempCouponId = null;
  let tempCouponCode = '';
  const createdOrderIds = [];

  const testShippingAddress = {
    recipientName: 'Daniel Carter',
    phone: '+1-555-0144',
    streetLine1: '742 Evergreen Terrace',
    city: 'Austin',
    state: 'TX',
    postalCode: '78701',
    country: 'United States',
  };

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

    // Clear customer cart & any stale coupon
    await request(app).delete('/api/cart').set('Authorization', `Bearer ${customerToken}`);

    // Create dedicated product ($30, stock 20)
    const prodRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Phase 7 Audit Widget ${Date.now()}`,
        categoryId: 2,
        sku: `KM-P7-${Date.now()}`,
        description: 'Dedicated test product for checkout, shipments, COD, and RMA returns.',
        price: 30.0,
        stockQuantity: 20,
        lowStockThreshold: 5,
      });
    assert.equal(prodRes.status, 201, JSON.stringify(prodRes.body));
    tempProdId = prodRes.body.data.product.id;

    // Create isolated promo code (20% off orders >= $50)
    tempCouponCode = `P7SAVE${Date.now().toString().slice(-5)}`;
    const couponRes = await request(app)
      .post('/api/admin/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: tempCouponCode,
        description: '20% off $50+',
        discountType: 'percentage',
        discountValue: 20,
        minOrderAmount: 50,
        usageLimit: 5,
        isActive: true,
      });
    assert.equal(couponRes.status, 201, JSON.stringify(couponRes.body));
    tempCouponId = couponRes.body.data.coupon.id;
  });

  after(async () => {
    if (customerId) {
      await query('UPDATE carts SET coupon_id = NULL WHERE user_id = $1', [customerId]);
      const cartRes = await query('SELECT id FROM carts WHERE user_id = $1', [customerId]);
      if (cartRes.rows[0]) {
        await query('DELETE FROM cart_items WHERE cart_id = $1', [cartRes.rows[0].id]);
      }
    }
    for (const orderId of createdOrderIds) {
      await query('DELETE FROM orders WHERE id = $1', [orderId]);
    }
    if (tempCouponId) {
      await query('DELETE FROM coupons WHERE id = $1', [tempCouponId]);
    }
    if (tempProdId) {
      await query('DELETE FROM stock_reservations WHERE product_id = $1', [tempProdId]);
      await query('DELETE FROM products WHERE id = $1', [tempProdId]);
    }
  });

  it('Enforces admin RBAC for coupons & returns and validates minimum promo thresholds', async () => {
    const custCouponRes = await request(app)
      .get('/api/admin/coupons')
      .set('Authorization', `Bearer ${customerToken}`);
    assert.equal(custCouponRes.status, 403);

    const custReturnRes = await request(app)
      .get('/api/admin/returns')
      .set('Authorization', `Bearer ${customerToken}`);
    assert.equal(custReturnRes.status, 403);

    // Add 1 unit ($30 < $50 minimum) -> coupon must fail with 400
    const addRes = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ productId: tempProdId, quantity: 1 });
    assert.equal(addRes.status, 201);
    const cartItemId = addRes.body.data.cart.items[0].itemId;

    const failCouponRes = await request(app)
      .post('/api/cart/coupon')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ code: tempCouponCode });
    assert.equal(failCouponRes.status, 400);

    // Increase quantity to 4 units ($120 >= $50) -> 20% discount = $24.00
    await request(app)
      .patch(`/api/cart/items/${cartItemId}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ quantity: 4 });

    const okCouponRes = await request(app)
      .post('/api/cart/coupon')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ code: tempCouponCode });
    assert.equal(okCouponRes.status, 200);
    assert.equal(okCouponRes.body.data.cart.discountAmount, 24.0);
    assert.equal(okCouponRes.body.data.cart.coupon.code, tempCouponCode);
  });

  it('Handles idempotent checkout, coupon usage count, split shipments, and return restock + partial refund', async () => {
    const idemKey = `idem-p7-${Date.now()}`;

    // 1. Place order with Idempotency-Key
    const firstCheckout = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', idemKey)
      .send({
        shippingAddress: testShippingAddress,
        paymentMethod: 'simulated_card',
      });
    assert.equal(firstCheckout.status, 201, JSON.stringify(firstCheckout.body));
    assert.equal(firstCheckout.body.data.idempotentReplay, false);

    const order = firstCheckout.body.data.order;
    createdOrderIds.push(order.id);
    assert.equal(order.couponCode, tempCouponCode);
    assert.equal(order.discountAmount, 24.0);
    assert.equal(order.payment.paymentStatus, 'simulated_paid');
    assert.equal(order.fulfillmentStatus, 'unfulfilled');
    assert.equal(order.paymentAttempts.length, 1);

    // 2. Replay same Idempotency-Key -> returns same order (200) without duplicate
    const replayCheckout = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', idemKey)
      .send({
        shippingAddress: testShippingAddress,
        paymentMethod: 'simulated_card',
      });
    assert.equal(replayCheckout.status, 200);
    assert.equal(replayCheckout.body.data.idempotentReplay, true);
    assert.equal(replayCheckout.body.data.order.id, order.id);

    // Coupon redeemed once, product stock decremented once (20 - 4 = 16)
    const couponsList = await request(app)
      .get('/api/admin/coupons')
      .set('Authorization', `Bearer ${adminToken}`);
    const couponRow = couponsList.body.data.coupons.find((c) => c.id === tempCouponId);
    assert.equal(couponRow.usageCount, 1);

    const prodAfterCheckout = await query('SELECT stock_quantity FROM products WHERE id = $1', [
      tempProdId,
    ]);
    assert.equal(prodAfterCheckout.rows[0].stock_quantity, 16);

    const orderItemId = order.items[0].id;

    // 3. Returns cannot be requested before delivery
    const earlyRmaRes = await request(app)
      .post(`/api/orders/${order.id}/returns`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        reason: 'Too early',
        items: [{ orderItemId, quantity: 1 }],
      });
    assert.equal(earlyRmaRes.status, 400);

    // 4. Split shipments: ship 2 items first -> partially_fulfilled
    const shp1 = await request(app)
      .post(`/api/admin/orders/${order.id}/shipments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        carrier: 'FedEx',
        trackingNumber: 'FDX-SPLIT-1',
        status: 'shipped',
        items: [{ orderItemId, quantity: 2 }],
      });
    assert.equal(shp1.status, 201, JSON.stringify(shp1.body));
    assert.equal(shp1.body.data.shipmentResult.fulfillmentStatus, 'partially_fulfilled');
    assert.equal(shp1.body.data.order.status, 'shipped');

    // Ship remaining 2 items -> fulfilled
    const shp2 = await request(app)
      .post(`/api/admin/orders/${order.id}/shipments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        carrier: 'UPS',
        trackingNumber: 'UPS-SPLIT-2',
        status: 'shipped',
        items: [{ orderItemId, quantity: 2 }],
      });
    assert.equal(shp2.status, 201);
    assert.equal(shp2.body.data.shipmentResult.fulfillmentStatus, 'fulfilled');

    // Mark both shipments delivered -> order auto-transitions to delivered
    const shp1Id = shp1.body.data.shipmentResult.shipmentId;
    const shp2Id = shp2.body.data.shipmentResult.shipmentId;
    await request(app)
      .patch(`/api/admin/shipments/${shp1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'delivered' });
    const shp2Del = await request(app)
      .patch(`/api/admin/shipments/${shp2Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'delivered' });
    assert.equal(shp2Del.status, 200);
    assert.equal(shp2Del.body.data.shipment.status, 'delivered');

    // 5. Submit RMA for 1 unit (proportional refund = $30 * (120-24)/120 = $24.00)
    const rmaRes = await request(app)
      .post(`/api/orders/${order.id}/returns`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        reason: 'Wrong color received',
        customerNotes: 'Unopened box',
        items: [{ orderItemId, quantity: 1 }],
      });
    assert.equal(rmaRes.status, 201, JSON.stringify(rmaRes.body));
    const rma = rmaRes.body.data.returnRequest;
    assert.equal(rma.status, 'requested');
    assert.equal(rma.refundAmount, 24.0);

    // Admin processes RMA as refunded + sellable restock
    const processRmaRes = await request(app)
      .patch(`/api/admin/returns/${rma.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'refunded',
        restockCondition: 'sellable',
        adminNotes: 'Inspected and returned to warehouse shelf',
      });
    assert.equal(processRmaRes.status, 200, JSON.stringify(processRmaRes.body));
    assert.equal(processRmaRes.body.data.returnRequest.status, 'refunded');

    // Verify stock restored (+1 -> 17), payment is partially_refunded ($24.00), and movement logged
    const prodAfterReturn = await query('SELECT stock_quantity FROM products WHERE id = $1', [
      tempProdId,
    ]);
    assert.equal(prodAfterReturn.rows[0].stock_quantity, 17);

    const movRes = await query(
      `SELECT movement_type, quantity_delta FROM inventory_movements WHERE reference_type = 'return' AND reference_id = $1`,
      [rma.id]
    );
    assert.equal(movRes.rows.length, 1);
    assert.equal(movRes.rows[0].movement_type, 'return_restock');
    assert.equal(movRes.rows[0].quantity_delta, 1);

    const updatedOrderRes = await request(app)
      .get(`/api/orders/${order.id}`)
      .set('Authorization', `Bearer ${customerToken}`);
    assert.equal(updatedOrderRes.body.data.order.payment.paymentStatus, 'partially_refunded');
    assert.equal(updatedOrderRes.body.data.order.payment.refundedAmount, 24.0);
    assert.equal(updatedOrderRes.body.data.order.returnStatus, 'refunded');
  });

  it('Fixes COD accuracy: delivered or collected COD orders become "collected", never "simulated_paid"', async () => {
    // 1. Place COD order
    await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ productId: tempProdId, quantity: 1 });

    const codCheckout = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shippingAddress: testShippingAddress,
        paymentMethod: 'cash_on_delivery',
      });
    assert.equal(codCheckout.status, 201);
    const codOrder = codCheckout.body.data.order;
    createdOrderIds.push(codOrder.id);
    assert.equal(codOrder.status, 'pending');
    assert.equal(codOrder.payment.paymentStatus, 'pending');

    // Mark delivered by admin -> must become 'collected', NEVER 'simulated_paid'
    const deliverRes = await request(app)
      .patch(`/api/admin/orders/${codOrder.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'delivered' });
    assert.equal(deliverRes.status, 200);
    assert.equal(deliverRes.body.data.paymentStatus, 'collected');
    assert.notEqual(deliverRes.body.data.paymentStatus, 'simulated_paid');

    // 2. Place another COD order and test explicit POST /api/admin/orders/:id/payment-collect
    await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ productId: tempProdId, quantity: 1 });

    const codCheckout2 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shippingAddress: testShippingAddress,
        paymentMethod: 'cash_on_delivery',
      });
    assert.equal(codCheckout2.status, 201);
    const codOrder2 = codCheckout2.body.data.order;
    createdOrderIds.push(codOrder2.id);

    const collectRes = await request(app)
      .post(`/api/admin/orders/${codOrder2.id}/payment-collect`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reference: 'COURIER-CASH-901', notes: 'Cash verified by dispatcher' });
    assert.equal(collectRes.status, 200);
    assert.equal(collectRes.body.data.payment.paymentStatus, 'collected');

    // Issuing duplicate collection must reject with 400
    const dupCollectRes = await request(app)
      .post(`/api/admin/orders/${codOrder2.id}/payment-collect`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    assert.equal(dupCollectRes.status, 400);
  });
});
