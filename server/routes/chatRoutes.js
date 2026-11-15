import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import { messageLimiter } from '../middleware/rateLimit.js';
import * as c from '../controllers/chatController.js';
import { idParam, chatThreadsQuery, chatMessagesQuery, chatSendBody, chatThreadBody } from '../validators/schemas.js';

const router = Router();
router.use(protect);
router.get('/threads', validate({ query: chatThreadsQuery }), c.listThreads);
router.get('/unread', validate({ query: chatThreadsQuery }), c.unreadSummary);
router.get('/messages', validate({ query: chatMessagesQuery }), c.listMessages);
router.post('/messages', messageLimiter, validate({ body: chatSendBody }), c.sendMessage);
router.delete('/messages/:id', validate({ params: idParam }), c.deleteMessage);
router.post('/read', validate({ body: chatThreadBody }), c.markRead);
router.post('/typing', validate({ body: chatThreadBody }), c.typing);
export default router;
