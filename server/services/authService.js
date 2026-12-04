import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import env from '../config/env.js';
import AppError from '../utils/AppError.js';
import { signAccessToken } from '../utils/jwt.js';
import {
  completeUserPasswordReset,
  createUserWithCart,
  findUserByEmailWithPassword,
  findUserById,
  findUserByIdWithPassword,
  findUserByValidResetTokenHash,
  storeUserResetToken,
  storeUserVerificationToken,
  touchUserLastLogin,
  updateUserPassword,
  updateUserProfile,
  verifyUserEmailByTokenHash,
} from '../models/userModel.js';
import { recordAuditLog } from '../models/auditModel.js';

function hashSecurityToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

export async function registerUser({ fullName, email, password, phone }) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await findUserByEmailWithPassword(normalizedEmail);

  if (existing) {
    throw new AppError(409, 'An account with this email address already exists.');
  }

  const passwordHash = await bcrypt.hash(password, env.security.bcryptSaltRounds);
  const user = await createUserWithCart({
    fullName,
    email: normalizedEmail,
    passwordHash,
    phone,
  });

  const token = signAccessToken(user);
  return { user, token };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const userWithPassword = await findUserByEmailWithPassword(normalizedEmail);

  if (!userWithPassword) {
    throw new AppError(401, 'Invalid email or password.');
  }

  if (!userWithPassword.isActive) {
    throw new AppError(403, 'Your account has been deactivated. Please contact support.');
  }

  const isPasswordValid = await bcrypt.compare(password, userWithPassword.passwordHash);
  if (!isPasswordValid) {
    throw new AppError(401, 'Invalid email or password.');
  }

  await touchUserLastLogin(userWithPassword.id);

  const publicUser = {
    id: userWithPassword.id,
    fullName: userWithPassword.fullName,
    email: userWithPassword.email,
    phone: userWithPassword.phone,
    role: userWithPassword.role,
    permissions: userWithPassword.permissions,
    isActive: userWithPassword.isActive,
    emailVerified: userWithPassword.emailVerified,
    verifiedAt: userWithPassword.verifiedAt,
    lastLoginAt: new Date().toISOString(),
    createdAt: userWithPassword.createdAt,
    updatedAt: userWithPassword.updatedAt,
  };
  const token = signAccessToken(publicUser);
  return { user: publicUser, token };
}

export async function getUserProfile(userId) {
  const user = await findUserById(userId);
  if (!user) {
    throw new AppError(404, 'User not found.');
  }
  return user;
}

export async function editUserProfile(userId, { fullName, phone }) {
  if (fullName === undefined && phone === undefined) {
    throw new AppError(400, 'Please provide at least one field to update.');
  }

  const updated = await updateUserProfile(userId, { fullName, phone });
  if (!updated) {
    throw new AppError(404, 'User not found.');
  }
  return updated;
}

export async function changeUserPassword(userId, { currentPassword, newPassword }) {
  const userWithPassword = await findUserByIdWithPassword(userId);
  if (!userWithPassword) {
    throw new AppError(404, 'User not found.');
  }

  const matchesCurrent = await bcrypt.compare(currentPassword, userWithPassword.passwordHash);
  if (!matchesCurrent) {
    throw new AppError(400, 'Current password is incorrect.');
  }

  if (currentPassword === newPassword) {
    throw new AppError(400, 'New password must be different from your current password.');
  }

  const newHash = await bcrypt.hash(newPassword, env.security.bcryptSaltRounds);
  await updateUserPassword(userId, newHash);
}

export async function requestPasswordReset(email) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await findUserByEmailWithPassword(normalizedEmail);
  if (!user || !user.isActive) {
    return { issued: true };
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  const tokenHash = hashSecurityToken(rawToken);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
  await storeUserResetToken(user.id, tokenHash, expiresAt);

  return env.nodeEnv === 'production'
    ? { issued: true, expiresAt }
    : { issued: true, expiresAt, resetToken: rawToken };
}

export async function completePasswordReset({ token, newPassword }) {
  const tokenHash = hashSecurityToken(token.trim());
  const user = await findUserByValidResetTokenHash(tokenHash);
  if (!user) {
    throw new AppError(400, 'Reset token is invalid or has expired.');
  }

  const newHash = await bcrypt.hash(newPassword, env.security.bcryptSaltRounds);
  const updated = await completeUserPasswordReset(user.id, newHash);

  await recordAuditLog(null, {
    actorUser: updated,
    action: 'auth.password_reset',
    resourceType: 'user',
    resourceId: updated.id,
    summary: `Password reset completed for ${updated.email}`,
  });

  return { email: updated.email };
}

export async function issueEmailVerification(userId) {
  const user = await findUserById(userId);
  if (!user) {
    throw new AppError(404, 'User not found.');
  }
  if (user.emailVerified) {
    return { alreadyVerified: true };
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  const tokenHash = hashSecurityToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await storeUserVerificationToken(userId, tokenHash, expiresAt);

  return env.nodeEnv === 'production'
    ? { issued: true, expiresAt }
    : { issued: true, expiresAt, verificationToken: rawToken };
}

export async function completeEmailVerification(token) {
  const tokenHash = hashSecurityToken(token.trim());
  const verifiedUser = await verifyUserEmailByTokenHash(tokenHash);
  if (!verifiedUser) {
    throw new AppError(400, 'Verification token is invalid or has expired.');
  }
  return verifiedUser;
}
