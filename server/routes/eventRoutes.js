import { Router } from 'express';
import { protect } from '../middleware/auth.js';
import { stream } from '../controllers/eventsController.js';

const router = Router();
router.get('/', protect, stream);
export default router;
