import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import * as c from '../controllers/dashboardController.js';
import { statsQuery, activityQuery, deadlinesQuery } from '../validators/schemas.js';

const router = Router();
router.use(protect);
router.get('/stats', validate({ query: statsQuery }), c.getStats);
router.get('/recent-activity', validate({ query: activityQuery }), c.getRecentActivity);
router.get('/upcoming-deadlines', validate({ query: deadlinesQuery }), c.getUpcomingDeadlines);
export default router;
