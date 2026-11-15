import Project from '../models/Project.js';
import Task from '../models/Task.js';
import Activity from '../models/Activity.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { escapeRegex, paginate, pageMeta } from '../utils/helpers.js';
import { getWorkspaceAccess, getProjectAccess, resolveWorkspaceIds, isManager } from '../services/access.js';
import { logActivity } from '../services/activity.js';
import { withProgress, getProjectProgress } from '../services/progress.js';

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
