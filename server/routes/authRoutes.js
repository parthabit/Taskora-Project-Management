import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import { loginLimiter, registerLimiter, passwordResetLimiter, passwordResetRequestLimiter } from '../middleware/rateLimit.js';
import * as c from '../controllers/authController.js';
import { registerBody, loginBody, forgotPasswordBody, resetPasswordBody, profileBody, changePasswordBody } from '../validators/schemas.js';

const router = Router();
router.post('/register', registerLimiter, validate({ body: registerBody }), c.register);
router.post('/login', loginLimiter, validate({ body: loginBody }), c.login);
router.post('/forgot-password', passwordResetRequestLimiter, validate({ body: forgotPasswordBody }), c.forgotPassword);
router.post('/reset-password', passwordResetLimiter, validate({ body: resetPasswordBody }), c.resetPassword);
router.post('/logout', c.logout);
router.get('/me', protect, c.me);
router.patch('/profile', protect, validate({ body: profileBody }), c.updateProfile);
router.patch('/change-password', protect, loginLimiter, validate({ body: changePasswordBody }), c.changePassword);
export default router;
