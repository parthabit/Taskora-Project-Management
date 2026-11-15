import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import { loginLimiter, registerLimiter } from '../middleware/rateLimit.js';
import * as c from '../controllers/authController.js';
import { registerBody, loginBody, profileBody, changePasswordBody } from '../validators/schemas.js';

const router = Router();
router.post('/register', registerLimiter, validate({ body: registerBody }), c.register);
router.post('/login', loginLimiter, validate({ body: loginBody }), c.login);
router.post('/logout', c.logout);
router.get('/me', protect, c.me);
router.patch('/profile', protect, validate({ body: profileBody }), c.updateProfile);
router.patch('/change-password', protect, loginLimiter, validate({ body: changePasswordBody }), c.changePassword);
export default router;
