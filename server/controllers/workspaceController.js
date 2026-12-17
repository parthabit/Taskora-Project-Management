import Workspace from '../models/Workspace.js';
import User from '../models/User.js';
import Task from '../models/Task.js';
import Bug from '../models/Bug.js';
import { subscribeUser, unsubscribeUser } from '../services/realtime.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getWorkspaceAccess, isManager } from '../services/access.js';
import { logActivity } from '../services/activity.js';
import { sendWorkspaceMemberEmail, sendEmailBestEffort } from '../services/email.js';
import { env } from '../config/env.js';

const MEMBER_FIELDS = 'name email avatarColor profile.jobTitle';

async function present(workspace, role) {
  await workspace.populate('members.user', MEMBER_FIELDS);
  const json = workspace.toJSON();
  json.members = json.members.filter((m) => m.user);
  return { ...json, myRole: role };
}

export const createWorkspace = asyncHandler(async (req, res) => {
  const { name } = req.valid.body;
  const workspace = await Workspace.create({
    name,
    owner: req.user._id,
    members: [{ user: req.user._id, role: 'owner' }],
  });
  subscribeUser(req.user._id, workspace._id);
  await logActivity({ workspace: workspace._id, user: req.user._id, action: 'created the workspace', entityType: 'workspace' });
  res.status(201).json({ success: true, data: await present(workspace, 'owner') });
});

export const listWorkspaces = asyncHandler(async (req, res) => {
  const workspaces = await Workspace.find({ 'members.user': req.user._id }).sort({ createdAt: 1 });
  const data = workspaces.map((w) => {
    const mine = w.members.find((m) => m.user.equals(req.user._id));
    return { _id: w._id, name: w.name, owner: w.owner, createdAt: w.createdAt, memberCount: w.members.length, myRole: mine.role };
  });
  res.json({ success: true, data });
});

export const getWorkspace = asyncHandler(async (req, res) => {
  const { workspace, role } = await getWorkspaceAccess(req.valid.params.id, req.user._id);
  res.json({ success: true, data: await present(workspace, role) });
});

export const updateWorkspace = asyncHandler(async (req, res) => {
  const { workspace, role } = await getWorkspaceAccess(req.valid.params.id, req.user._id);
  if (!isManager(role)) throw new ApiError(403, 'Only workspace owners and admins can rename the workspace.');
  workspace.name = req.valid.body.name;
  await workspace.save();
  res.json({ success: true, data: await present(workspace, role) });
});

export const addMember = asyncHandler(async (req, res) => {
  const { workspace, role } = await getWorkspaceAccess(req.valid.params.id, req.user._id);
  if (!isManager(role)) throw new ApiError(403, 'Only workspace owners and admins can add members.');

  const { email, role: newRole } = req.valid.body;
  const user = await User.findOne({ email });
  if (!user) {
    throw new ApiError(404, 'No Taskora account uses that email yet. Ask them to sign up first.', { email: 'No account found for this email.' });
  }
  if (workspace.members.some((m) => m.user.equals(user._id))) {
    throw new ApiError(409, `${user.name} is already in this workspace.`, { email: 'Already a member.' });
  }

  workspace.members.push({ user: user._id, role: newRole });
  await workspace.save();
  subscribeUser(user._id, workspace._id);
  await logActivity({ workspace: workspace._id, user: req.user._id, action: `added ${user.name} to the workspace`, entityType: 'member' });
  sendEmailBestEffort(
    'workspace membership',
    sendWorkspaceMemberEmail({
      to: user.email,
      inviterName: req.user.name,
      workspaceName: workspace.name,
      role: newRole,
      workspaceUrl: new URL('/', env.clientUrls[0]).href,
    })
  );
  res.status(201).json({ success: true, data: await present(workspace, role) });
});

export const removeMember = asyncHandler(async (req, res) => {
  const { id, userId } = req.valid.params;
  const { workspace, role } = await getWorkspaceAccess(id, req.user._id);
  const leavingSelf = String(userId) === String(req.user._id);

  if (!leavingSelf && !isManager(role)) throw new ApiError(403, 'Only workspace owners and admins can remove members.');
  const target = workspace.members.find((m) => String(m.user) === String(userId));
  if (!target) throw new ApiError(404, 'That person is not in this workspace.');
  if (target.role === 'owner') throw new ApiError(400, 'The workspace owner cannot be removed.');
  if (!leavingSelf && role === 'admin' && target.role === 'admin') {
    throw new ApiError(403, 'Only the owner can remove another admin.');
  }

  workspace.members = workspace.members.filter((m) => String(m.user) !== String(userId));
  await workspace.save();
  await Task.updateMany({ workspace: workspace._id, assignee: userId }, { $set: { assignee: null } });
  await Bug.updateMany({ workspace: workspace._id, assignee: userId }, { $set: { assignee: null } });
  unsubscribeUser(userId, workspace._id);

  const removed = await User.findById(userId).select('name');
  await logActivity({
    workspace: workspace._id,
    user: req.user._id,
    action: leavingSelf ? 'left the workspace' : `removed ${removed?.name || 'a member'} from the workspace`,
    entityType: 'member',
  });
  res.json({ success: true, data: { message: leavingSelf ? 'You left the workspace.' : 'Member removed.' } });
});
