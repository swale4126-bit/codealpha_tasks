import { query, withTransaction } from '../config/db.js';
import { normalizePermissionsForRole } from '../utils/permissions.js';

const USER_PUBLIC_COLUMNS = `id, full_name, email, phone, role, permissions, is_active, email_verified, verified_at, last_login_at, created_at, updated_at`;

export function mapPublicUser(row) {
  if (!row) return null;
  const role = row.role;
  const rawPerms = Array.isArray(row.permissions) ? row.permissions : [];
  const permissions =
    role === 'admin'
      ? normalizePermissionsForRole('admin')
      : rawPerms;

  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    role,
    permissions,
    isActive: row.is_active,
    emailVerified: Boolean(row.email_verified),
    verifiedAt: row.verified_at || null,
    lastLoginAt: row.last_login_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function findUserByEmailWithPassword(email) {
  const result = await query(
    `SELECT ${USER_PUBLIC_COLUMNS}, password_hash
     FROM users
     WHERE email = $1`,
    [email.toLowerCase()]
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    ...mapPublicUser(row),
    passwordHash: row.password_hash,
  };
}

export async function findUserById(id) {
  const result = await query(
    `SELECT ${USER_PUBLIC_COLUMNS}
     FROM users
     WHERE id = $1`,
    [id]
  );
  return mapPublicUser(result.rows[0]);
}

export async function findUserByIdWithPassword(id) {
  const result = await query(
    `SELECT ${USER_PUBLIC_COLUMNS}, password_hash
     FROM users
     WHERE id = $1`,
    [id]
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    ...mapPublicUser(row),
    passwordHash: row.password_hash,
  };
}

/**
 * Creates a new customer user and initializes their persistent cart in one atomic transaction.
 */
export async function createUserWithCart({ fullName, email, passwordHash, phone = null }) {
  return withTransaction(async (client) => {
    const userRes = await client.query(
      `INSERT INTO users (full_name, email, password_hash, phone, role)
       VALUES ($1, $2, $3, $4, 'customer')
       RETURNING ${USER_PUBLIC_COLUMNS}`,
      [fullName.trim(), email.toLowerCase(), passwordHash, phone ? phone.trim() : null]
    );
    const user = mapPublicUser(userRes.rows[0]);

    await client.query(`INSERT INTO carts (user_id) VALUES ($1)`, [user.id]);

    return user;
  });
}

export async function updateUserProfile(userId, { fullName, phone }) {
  const result = await query(
    `UPDATE users
     SET full_name = COALESCE($1, full_name),
         phone     = COALESCE($2, phone)
     WHERE id = $3
     RETURNING ${USER_PUBLIC_COLUMNS}`,
    [fullName !== undefined ? fullName.trim() : null, phone !== undefined ? phone.trim() : null, userId]
  );
  return mapPublicUser(result.rows[0]);
}

export async function updateUserPassword(userId, passwordHash) {
  await query(
    `UPDATE users
     SET password_hash = $1
     WHERE id = $2`,
    [passwordHash, userId]
  );
}

export async function touchUserLastLogin(userId) {
  await query(`UPDATE users SET last_login_at = NOW() WHERE id = $1`, [userId]);
}

export async function storeUserResetToken(userId, tokenHash, expiresAt) {
  await query(
    `UPDATE users
     SET reset_token_hash = $1,
         reset_token_expires_at = $2,
         updated_at = NOW()
     WHERE id = $3`,
    [tokenHash, expiresAt, userId]
  );
}

export async function findUserByValidResetTokenHash(tokenHash) {
  const res = await query(
    `SELECT ${USER_PUBLIC_COLUMNS}
     FROM users
     WHERE reset_token_hash = $1
       AND reset_token_expires_at IS NOT NULL
       AND reset_token_expires_at > NOW()`,
    [tokenHash]
  );
  return mapPublicUser(res.rows[0]);
}

export async function completeUserPasswordReset(userId, passwordHash) {
  const res = await query(
    `UPDATE users
     SET password_hash = $1,
         reset_token_hash = NULL,
         reset_token_expires_at = NULL,
         updated_at = NOW()
     WHERE id = $2
     RETURNING ${USER_PUBLIC_COLUMNS}`,
    [passwordHash, userId]
  );
  return mapPublicUser(res.rows[0]);
}

export async function storeUserVerificationToken(userId, tokenHash, expiresAt) {
  await query(
    `UPDATE users
     SET verification_token_hash = $1,
         verification_token_expires_at = $2,
         updated_at = NOW()
     WHERE id = $3`,
    [tokenHash, expiresAt, userId]
  );
}

export async function verifyUserEmailByTokenHash(tokenHash) {
  const res = await query(
    `UPDATE users
     SET email_verified = TRUE,
         verified_at = NOW(),
         verification_token_hash = NULL,
         verification_token_expires_at = NULL,
         updated_at = NOW()
     WHERE verification_token_hash = $1
       AND verification_token_expires_at IS NOT NULL
       AND verification_token_expires_at > NOW()
     RETURNING ${USER_PUBLIC_COLUMNS}`,
    [tokenHash]
  );
  return mapPublicUser(res.rows[0]);
}

export async function findAllStaffUsers() {
  const res = await query(
    `SELECT ${USER_PUBLIC_COLUMNS}
     FROM users
     WHERE role IN ('admin', 'manager', 'staff')
     ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'manager' THEN 2 ELSE 3 END, id ASC`
  );
  return res.rows.map(mapPublicUser);
}

export async function createStaffAccountModel({
  fullName,
  email,
  passwordHash,
  phone = null,
  role = 'staff',
  permissions = null,
}) {
  const normalizedPerms = normalizePermissionsForRole(role, permissions);
  return withTransaction(async (client) => {
    const res = await client.query(
      `INSERT INTO users (
         full_name, email, password_hash, phone, role, permissions, email_verified, verified_at
       )
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, TRUE, NOW())
       RETURNING ${USER_PUBLIC_COLUMNS}`,
      [
        fullName.trim(),
        email.trim().toLowerCase(),
        passwordHash,
        phone ? phone.trim() : null,
        role,
        JSON.stringify(normalizedPerms),
      ]
    );
    const created = mapPublicUser(res.rows[0]);
    await client.query(`INSERT INTO carts (user_id) VALUES ($1)`, [created.id]);
    return created;
  });
}

export async function updateStaffAccountModel(
  userId,
  { fullName, phone, role, permissions, isActive }
) {
  const current = await findUserById(userId);
  if (!current || current.role === 'customer') {
    return null;
  }

  const nextRole = role !== undefined ? role : current.role;
  const nextPerms =
    permissions !== undefined || role !== undefined
      ? normalizePermissionsForRole(nextRole, permissions)
      : current.permissions;

  const res = await query(
    `UPDATE users
     SET full_name = COALESCE($1, full_name),
         phone = COALESCE($2, phone),
         role = $3,
         permissions = $4::jsonb,
         is_active = COALESCE($5, is_active),
         updated_at = NOW()
     WHERE id = $6
     RETURNING ${USER_PUBLIC_COLUMNS}`,
    [
      fullName !== undefined ? fullName.trim() : null,
      phone !== undefined ? phone?.trim() || null : null,
      nextRole,
      JSON.stringify(nextPerms),
      isActive !== undefined ? Boolean(isActive) : null,
      userId,
    ]
  );
  return mapPublicUser(res.rows[0]);
}
