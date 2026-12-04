import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../app.js';
import { query } from '../config/db.js';

describe('Phase 8 — Staff RBAC, Auth Recovery, Review Moderation, Customer Notes & Audit Log API', () => {
  let adminToken = '';
  let customerToken = '';
  let customerId = null;

  let tempStaffId = null;
  let tempCustomerId = null;
  let tempProdId = null;
  let tempReviewId = null;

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

    // Isolated product for review moderation assertions
    const prodRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Phase 8 Moderation Item ${Date.now()}`,
        categoryId: 2,
        sku: `KM-P8-${Date.now()}`,
        description: 'Dedicated test product for review moderation & visibility.',
        price: 45.0,
        stockQuantity: 10,
      });
    assert.equal(prodRes.status, 201);
    tempProdId = prodRes.body.data.product.id;
  });

  after(async () => {
    if (tempReviewId) {
      await query('DELETE FROM reviews WHERE id = $1', [tempReviewId]);
    }
    if (tempProdId) {
      await query('DELETE FROM products WHERE id = $1', [tempProdId]);
    }
    if (tempStaffId) {
      await query('DELETE FROM users WHERE id = $1', [tempStaffId]);
    }
    if (tempCustomerId) {
      await query('DELETE FROM users WHERE id = $1', [tempCustomerId]);
    }
  });

  it('Enforces staff RBAC & granular module permissions across backoffice routes', async () => {
    const staffEmail = `staff.p8.${Date.now()}@koramarket.test`;
    const staffPassword = 'Staff@Kora2026!';

    // Regular customers cannot list or create staff
    const forbiddenRes = await request(app)
      .get('/api/admin/staff')
      .set('Authorization', `Bearer ${customerToken}`);
    assert.equal(forbiddenRes.status, 403);

    // Admin creates limited staff member (only orders.manage & reviews.moderate)
    const createRes = await request(app)
      .post('/api/admin/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: 'Maya Staff Ops',
        email: staffEmail,
        password: staffPassword,
        role: 'staff',
        permissions: ['orders.manage', 'reviews.moderate'],
      });
    assert.equal(createRes.status, 201, JSON.stringify(createRes.body));
    tempStaffId = createRes.body.data.staff.id;
    assert.equal(createRes.body.data.staff.role, 'staff');
    assert.deepEqual(
      createRes.body.data.staff.permissions.sort(),
      ['orders.manage', 'reviews.moderate']
    );

    // Staff logs in cleanly
    const staffLogin = await request(app).post('/api/auth/login').send({
      email: staffEmail,
      password: staffPassword,
    });
    assert.equal(staffLogin.status, 200);
    const staffToken = staffLogin.body.data.token;
    assert.ok(staffLogin.body.data.user.lastLoginAt);

    // Permitted endpoints succeed
    const ordersRes = await request(app)
      .get('/api/admin/orders')
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(ordersRes.status, 200);

    // Unpermitted endpoints return 403 Forbidden
    const settingsRes = await request(app)
      .get('/api/admin/settings')
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(settingsRes.status, 403);

    const couponsRes = await request(app)
      .get('/api/admin/coupons')
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(couponsRes.status, 403);

    // Grant promotions.manage -> staff can now view coupons immediately (live DB check in authMiddleware)
    const grantRes = await request(app)
      .patch(`/api/admin/staff/${tempStaffId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        permissions: ['orders.manage', 'reviews.moderate', 'promotions.manage'],
      });
    assert.equal(grantRes.status, 200);

    const couponsAfterGrant = await request(app)
      .get('/api/admin/coupons')
      .set('Authorization', `Bearer ${staffToken}`);
    assert.equal(couponsAfterGrant.status, 200);
  });

  it('Supports review moderation, storefront rating filtering, and store replies', async () => {
    // Customer posts a review on tempProdId
    const postRev = await request(app)
      .post(`/api/products/${tempProdId}/reviews`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        rating: 5,
        title: 'Excellent build',
        comment: 'Solid craftsmanship and arrived fast.',
      });
    assert.equal(postRev.status, 201, JSON.stringify(postRev.body));
    tempReviewId = postRev.body.data.review.id;

    // Visible publicly & counted in rating
    const pubBefore = await request(app).get(`/api/products/${tempProdId}/reviews`);
    assert.equal(pubBefore.status, 200);
    assert.equal(pubBefore.body.data.summary.totalReviews, 1);
    assert.equal(pubBefore.body.data.summary.averageRating, 5);

    // Moderator hides review & adds reply
    const hideRes = await request(app)
      .patch(`/api/admin/reviews/${tempReviewId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'hidden',
        adminReply: 'Under quality review by support.',
      });
    assert.equal(hideRes.status, 200);
    assert.equal(hideRes.body.data.review.status, 'hidden');

    // Public list excludes hidden review and resets average to 0
    const pubHidden = await request(app).get(`/api/products/${tempProdId}/reviews`);
    assert.equal(pubHidden.status, 200);
    assert.equal(pubHidden.body.data.summary.totalReviews, 0);
    assert.equal(pubHidden.body.data.summary.averageRating, 0);

    // Moderator re-approves -> visible again with merchant reply
    const approveRes = await request(app)
      .patch(`/api/admin/reviews/${tempReviewId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'approved', adminReply: 'Thank you for sharing your feedback!' });
    assert.equal(approveRes.status, 200);

    const pubApproved = await request(app).get(`/api/products/${tempProdId}/reviews`);
    assert.equal(pubApproved.body.data.summary.totalReviews, 1);
    assert.equal(
      pubApproved.body.data.reviews[0].adminReply,
      'Thank you for sharing your feedback!'
    );
  });

  it('Handles email verification tokens and password reset token flow cleanly', async () => {
    const email = `recovery.p8.${Date.now()}@koramarket.test`;
    const initialPass = 'Initial@2026!';
    const resetPass = 'Updated@2026!';

    const regRes = await request(app).post('/api/auth/register').send({
      fullName: 'Recovery Tester',
      email,
      password: initialPass,
    });
    assert.equal(regRes.status, 201);
    tempCustomerId = regRes.body.data.user.id;
    const regToken = regRes.body.data.token;
    assert.equal(regRes.body.data.user.emailVerified, false);

    // Issue & complete email verification
    const reqVerify = await request(app)
      .post('/api/auth/request-verification')
      .set('Authorization', `Bearer ${regToken}`);
    assert.equal(reqVerify.status, 200);
    assert.ok(reqVerify.body.data.verificationToken);

    const completeVerify = await request(app)
      .post('/api/auth/verify-email')
      .send({ token: reqVerify.body.data.verificationToken });
    assert.equal(completeVerify.status, 200);
    assert.equal(completeVerify.body.data.user.emailVerified, true);

    // Request password reset & execute reset
    const forgotRes = await request(app).post('/api/auth/forgot-password').send({ email });
    assert.equal(forgotRes.status, 200);
    assert.ok(forgotRes.body.data.resetToken);

    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token: forgotRes.body.data.resetToken,
      newPassword: resetPass,
    });
    assert.equal(resetRes.status, 200);

    // Old password rejected, new password succeeds
    const oldLogin = await request(app).post('/api/auth/login').send({
      email,
      password: initialPass,
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await request(app).post('/api/auth/login').send({
      email,
      password: resetPass,
    });
    assert.equal(newLogin.status, 200);
  });

  it('Provides customer dossiers with internal notes, operational dashboard metrics, and immutable audit logs', async () => {
    const noteText = `VIP note timestamp ${Date.now()}`;
    const noteRes = await request(app)
      .patch(`/api/admin/customers/${customerId}/notes`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ adminNotes: noteText });
    assert.equal(noteRes.status, 200);

    const detailRes = await request(app)
      .get(`/api/admin/customers/${customerId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data.customer.adminNotes, noteText);
    assert.ok(Array.isArray(detailRes.body.data.customer.addresses));

    const dashRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(dashRes.status, 200);
    assert.ok(dashRes.body.data.operational);
    assert.equal(typeof dashRes.body.data.operational.pendingCodCount, 'number');
    assert.equal(typeof dashRes.body.data.operational.openReturnsCount, 'number');

    const auditRes = await request(app)
      .get('/api/admin/audit-logs?limit=25')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(auditRes.status, 200);
    assert.ok(auditRes.body.data.logs.length > 0);
    assert.ok(
      auditRes.body.data.logs.some(
        (l) => l.action === 'customer.notes_updated' && Number(l.resourceId) === customerId
      )
    );

    // Verify PostgreSQL immutability trigger rejects direct UPDATE/DELETE on audit_logs
    const sampleLogId = auditRes.body.data.logs[0].id;
    await assert.rejects(
      async () => query('DELETE FROM audit_logs WHERE id = $1', [sampleLogId]),
      /append-only/i
    );
  });
});
