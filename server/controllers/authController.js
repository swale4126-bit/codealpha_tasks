import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import {
  changeUserPassword,
  completeEmailVerification,
  completePasswordReset,
  editUserProfile,
  getUserProfile,
  issueEmailVerification,
  loginUser,
  registerUser,
  requestPasswordReset,
} from '../services/authService.js';

export const register = asyncHandler(async (req, res) => {
  const { fullName, email, password, phone } = req.body;
  const result = await registerUser({ fullName, email, password, phone });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Account created successfully',
    data: result,
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const result = await loginUser({ email, password });
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Signed in successfully',
    data: result,
  });
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await getUserProfile(req.user.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'User profile retrieved',
    data: { user },
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { fullName, phone } = req.body;
  const user = await editUserProfile(req.user.id, { fullName, phone });
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Profile updated successfully',
    data: { user },
  });
});

export const updatePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  await changeUserPassword(req.user.id, { currentPassword, newPassword });
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Password updated successfully',
    data: null,
  });
});

export const forgotPasswordHandler = asyncHandler(async (req, res) => {
  const result = await requestPasswordReset(req.body.email);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'If an account matches this email, password reset instructions have been issued.',
    data: result,
  });
});

export const resetPasswordHandler = asyncHandler(async (req, res) => {
  const result = await completePasswordReset({
    token: req.body.token,
    newPassword: req.body.newPassword,
  });
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Your password has been reset. You may now sign in.',
    data: result,
  });
});

export const requestVerificationHandler = asyncHandler(async (req, res) => {
  const result = await issueEmailVerification(req.user.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Verification token generated.',
    data: result,
  });
});

export const verifyEmailHandler = asyncHandler(async (req, res) => {
  const user = await completeEmailVerification(req.body.token);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Email address verified successfully.',
    data: { user },
  });
});
