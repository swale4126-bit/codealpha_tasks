import { Router } from 'express';
import {
  forgotPasswordHandler,
  getMe,
  login,
  register,
  requestVerificationHandler,
  resetPasswordHandler,
  updatePassword,
  updateProfile,
  verifyEmailHandler,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authRateLimiter } from '../middleware/rateLimiter.js';
import validateRequest from '../middleware/validateRequest.js';
import {
  changePasswordValidation,
  forgotPasswordValidation,
  loginValidation,
  registerValidation,
  resetPasswordValidation,
  updateProfileValidation,
  verifyEmailValidation,
} from '../validators/authValidator.js';

const router = Router();

router.post('/register', authRateLimiter, registerValidation, validateRequest, register);
router.post('/login', authRateLimiter, loginValidation, validateRequest, login);
router.post('/forgot-password', authRateLimiter, forgotPasswordValidation, validateRequest, forgotPasswordHandler);
router.post('/reset-password', authRateLimiter, resetPasswordValidation, validateRequest, resetPasswordHandler);
router.post('/verify-email', verifyEmailValidation, validateRequest, verifyEmailHandler);

router.get('/me', authenticate, getMe);
router.post('/request-verification', authenticate, requestVerificationHandler);
router.patch('/profile', authenticate, updateProfileValidation, validateRequest, updateProfile);
router.patch('/password', authenticate, changePasswordValidation, validateRequest, updatePassword);

export default router;
