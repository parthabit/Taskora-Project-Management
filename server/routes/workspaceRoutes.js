import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import * as c from '../controllers/workspaceController.js';
import { idParam, workspaceBody, workspaceUpdateBody, addMemberBody, memberParams } from '../validators/schemas.js';

const router = Router();
router.use(protect);
router.post('/', validate({ body: workspaceBody }), c.createWorkspace);
router.get('/', c.listWorkspaces);
router.get('/:id', validate({ params: idParam }), c.getWorkspace);
router.patch('/:id', validate({ params: idParam, body: workspaceUpdateBody }), c.updateWorkspace);
router.post('/:id/members', validate({ params: idParam, body: addMemberBody }), c.addMember);
router.delete('/:id/members/:userId', validate({ params: memberParams }), c.removeMember);
export default router;
