import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import * as c from '../controllers/projectController.js';
import { idParam, projectCreateBody, projectUpdateBody, projectListQuery } from '../validators/schemas.js';

const router = Router();
router.use(protect);
router.post('/', validate({ body: projectCreateBody }), c.createProject);
router.get('/', validate({ query: projectListQuery }), c.listProjects);
router.get('/:id', validate({ params: idParam }), c.getProject);
router.patch('/:id', validate({ params: idParam, body: projectUpdateBody }), c.updateProject);
router.delete('/:id', validate({ params: idParam }), c.deleteProject);
export default router;
