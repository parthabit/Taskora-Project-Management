import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import * as c from '../controllers/taskController.js';
import { idParam, taskCreateBody, taskUpdateBody, taskListQuery } from '../validators/schemas.js';

const router = Router();
router.use(protect);
router.post('/', validate({ body: taskCreateBody }), c.createTask);
router.get('/', validate({ query: taskListQuery }), c.listTasks);
router.get('/:id', validate({ params: idParam }), c.getTask);
router.patch('/:id', validate({ params: idParam, body: taskUpdateBody }), c.updateTask);
router.delete('/:id', validate({ params: idParam }), c.deleteTask);
export default router;
