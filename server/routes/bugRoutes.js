import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import * as c from '../controllers/bugController.js';
import { idParam, bugCreateBody, bugUpdateBody, bugAssignBody, bugCommentBody, bugListQuery, bugSummaryQuery } from '../validators/schemas.js';

const router = Router();
router.use(protect);
router.post('/', validate({ body: bugCreateBody }), c.createBug);
router.get('/', validate({ query: bugListQuery }), c.listBugs);
router.get('/summary', validate({ query: bugSummaryQuery }), c.bugSummary);
router.get('/:id', validate({ params: idParam }), c.getBug);
router.patch('/:id', validate({ params: idParam, body: bugUpdateBody }), c.updateBug);
router.post('/:id/assign', validate({ params: idParam, body: bugAssignBody }), c.assignBug);
router.post('/:id/comments', validate({ params: idParam, body: bugCommentBody }), c.addComment);
router.delete('/:id', validate({ params: idParam }), c.deleteBug);
export default router;
