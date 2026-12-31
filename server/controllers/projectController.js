import Project from '../models/Project.js';
import Task from '../models/Task.js';
import Activity from '../models/Activity.js';
import Workspace from '../models/Workspace.js';
import User from '../models/User.js';
import ProjectInvitation from '../models/ProjectInvitation.js';
import crypto from 'node:crypto';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { escapeRegex, paginate, pageMeta } from '../utils/helpers.js';
import { getWorkspaceAccess, getProjectAccess, resolveWorkspaceIds, isManager } from '../services/access.js';
import { logActivity } from '../services/activity.js';
import { withProgress, getProjectProgress } from '../services/progress.js';
import { env } from '../config/env.js';
import { subscribeUser } from '../services/realtime.js';
import { sendProjectInvitationAcceptedEmail, sendProjectInvitationEmail, sendEmailBestEffort } from '../services/email.js';

const OWNER_FIELDS = 'name email avatarColor';

const canManage = (project, user, role) => isManager(role) || String(project.owner) === String(user._id);

export const createProject = asyncHandler(async (req, res) => {
  const { workspace: workspaceId, ...fields } = req.valid.body;
  // Membership is verified server-side; ownership always comes from the session, never the body.
  const { workspace } = await getWorkspaceAccess(workspaceId, req.user._id);

  const project = await Project.create({ ...fields, workspace: workspace._id, owner: req.user._id });
  await logActivity({
    workspace: workspace._id,
    user: req.user._id,
    action: `created project "${project.name}"`,
    entityType: 'project',
    project: project._id,
  });
  await project.populate('owner', OWNER_FIELDS);
  const [data] = await withProgress([project]);
  res.status(201).json({ success: true, data });
});

export const listProjects = asyncHandler(async (req, res) => {
  const q = req.valid.query;
  const workspaceIds = await resolveWorkspaceIds(req.user._id, q.workspace);

  const filter = { workspace: { $in: workspaceIds } };
  if (q.status) filter.status = q.status;
  if (q.priority) filter.priority = q.priority;
  if (q.search) filter.name = { $regex: escapeRegex(q.search), $options: 'i' };

  const sort = q.sort.startsWith('-') ? { [q.sort.slice(1)]: -1 } : { [q.sort]: 1 };
  const { skip, limit, page } = paginate(q);

  const [projects, total] = await Promise.all([
    Project.find(filter).sort(sort).skip(skip).limit(limit).populate('owner', OWNER_FIELDS),
    Project.countDocuments(filter),
  ]);
  res.json({ success: true, data: await withProgress(projects), pagination: pageMeta(total, { page, limit }) });
});

export const getProject = asyncHandler(async (req, res) => {
  const { project, role } = await getProjectAccess(req.valid.params.id, req.user._id);
  await project.populate('owner', OWNER_FIELDS);
  const [data] = await withProgress([project]);
  res.json({ success: true, data: { ...data, canManage: canManage(project, req.user, role) } });
});

export const updateProject = asyncHandler(async (req, res) => {
  const { project, role } = await getProjectAccess(req.valid.params.id, req.user._id);
  if (!canManage(project, req.user, role)) {
    throw new ApiError(403, 'Only the project owner or a workspace admin can edit this project.');
  }

  const changes = req.valid.body;
  const start = changes.startDate !== undefined ? changes.startDate : project.startDate;
  const end = changes.deadline !== undefined ? changes.deadline : project.deadline;
  if (start && end && end < start) {
    throw new ApiError(400, 'The deadline cannot be before the start date.', { deadline: 'The deadline cannot be before the start date.' });
  }

  const statusChanged = changes.status && changes.status !== project.status;
  project.set(changes);
  await project.save();

  await logActivity({
    workspace: project.workspace,
    user: req.user._id,
    action: statusChanged ? `changed project "${project.name}" to ${project.status}` : `updated project "${project.name}"`,
    entityType: 'project',
    project: project._id,
  });
  await project.populate('owner', OWNER_FIELDS);
  const [data] = await withProgress([project]);
  res.json({ success: true, data: { ...data, canManage: true } });
});

export const inviteToProject = asyncHandler(async (req, res) => {
  const { project, role: projectRole } = await getProjectAccess(req.valid.params.id, req.user._id);
  if (!canManage(project, req.user, projectRole)) {
    throw new ApiError(403, 'Only the project owner or a workspace admin can invite people.');
  }

  const { email, role } = req.valid.body;
  const workspace = await Workspace.findById(project.workspace);
  if (!workspace) throw new ApiError(404, 'Workspace not found.');

  const existing = await ProjectInvitation.findOne({
    project: project._id,
    email,
    status: 'pending',
    expiresAt: { $gt: new Date() },
  });
  if (existing) throw new ApiError(409, 'An active invitation has already been sent to this email.');

  const invitedUser = await User.findOne({ email });
  if (invitedUser) {
    const member = workspace.members.find((m) => String(m.user) === String(invitedUser._id));
    if (member && member.role === 'owner') {
      throw new ApiError(409, 'This person already owns the workspace.');
    }
  }

  const token = crypto.randomBytes(32).toString('hex');
  const invitation = await ProjectInvitation.create({
    project: project._id,
    workspace: workspace._id,
    inviter: req.user._id,
    invitedUser: invitedUser?._id || null,
    email,
    role,
    tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  const projectUrl = new URL(`/projects/${project._id}`, env.clientUrls[0]);
  projectUrl.searchParams.set('invitation', token);
  const registerUrl = invitedUser
    ? null
    : (() => {
        const url = new URL('/register', env.clientUrls[0]);
        url.searchParams.set('invitation', token);
        url.searchParams.set('email', email);
        url.searchParams.set('project', String(project._id));
        return url;
      })();

  sendEmailBestEffort(
    'project invitation',
    sendProjectInvitationEmail({
      to: email,
      inviterName: req.user.name,
      projectName: project.name,
      role,
      projectUrl: projectUrl.href,
      registerUrl: registerUrl?.href,
    })
  );

  res.status(201).json({
    success: true,
    data: {
      invitation: {
        _id: invitation._id,
        email: invitation.email,
        role: invitation.role,
        status: invitation.status,
        expiresAt: invitation.expiresAt,
      },
    },
  });
});

export const acceptProjectInvitation = asyncHandler(async (req, res) => {
  const token = req.valid.params.token;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const invitation = await ProjectInvitation.findOne({
    tokenHash,
    status: 'pending',
  }).select('+tokenHash');

  if (!invitation) throw new ApiError(400, 'This invitation is invalid or has already been used.');
  if (invitation.expiresAt <= new Date()) {
    invitation.status = 'expired';
    await invitation.save();
    throw new ApiError(400, 'This invitation has expired.');
  }
  if (invitation.email !== req.user.email) {
    throw new ApiError(403, 'This invitation belongs to a different email address.');
  }

  const project = await Project.findById(invitation.project);
  if (!project) throw new ApiError(404, 'This project no longer exists.');
  const workspace = await Workspace.findById(invitation.workspace);
  if (!workspace) throw new ApiError(404, 'This workspace no longer exists.');
  const owner = String(project.owner) === String(req.user._id)
    ? null
    : await User.findById(project.owner).select('email');
  if (String(project.owner) !== String(req.user._id) && !owner) {
    throw new ApiError(404, 'Project owner not found.');
  }

  const existingMember = workspace.members.find((m) => String(m.user) === String(req.user._id));
  if (!existingMember) {
    workspace.members.push({ user: req.user._id, role: invitation.role });
  } else if (existingMember.role === 'member' && invitation.role === 'admin') {
    existingMember.role = 'admin';
  }
  await workspace.save();
  subscribeUser(req.user._id, workspace._id);

  invitation.status = 'accepted';
  invitation.acceptedAt = new Date();
  invitation.invitedUser = req.user._id;
  await invitation.save();

  if (owner) {
    const projectUrl = new URL(`/projects/${project._id}`, env.clientUrls[0]).href;
    sendEmailBestEffort(
      'project invitation accepted',
      sendProjectInvitationAcceptedEmail({
        to: owner.email,
        inviteeName: req.user.name,
        inviteeEmail: req.user.email,
        projectName: project.name,
        projectUrl,
      })
    );
  }

  res.json({
    success: true,
    data: {
      projectId: String(project._id),
      workspaceId: String(workspace._id),
    },
  });
});

export const deleteProject = asyncHandler(async (req, res) => {
  const { project, role } = await getProjectAccess(req.valid.params.id, req.user._id);
  if (!canManage(project, req.user, role)) {
    throw new ApiError(403, 'Only the project owner or a workspace admin can delete this project.');
  }

  const progress = (await getProjectProgress([project._id])).get(String(project._id));
  await Task.deleteMany({ project: project._id });
  await Activity.deleteMany({ project: project._id });
  await project.deleteOne();

  await logActivity({
    workspace: project.workspace,
    user: req.user._id,
    action: `deleted project "${project.name}"${progress.total ? ` and its ${progress.total} task${progress.total === 1 ? '' : 's'}` : ''}`,
    entityType: 'project',
  });
  res.json({ success: true, data: { message: 'Project deleted.' } });
});
