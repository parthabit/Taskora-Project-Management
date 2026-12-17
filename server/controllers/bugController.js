import Bug from '../models/Bug.js';
import Workspace from '../models/Workspace.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { escapeRegex, paginate, pageMeta } from '../utils/helpers.js';
import { getProjectAccess, getWorkspaceAccess, resolveWorkspaceIds, assertMember, isManager } from '../services/access.js';
import { logActivity } from '../services/activity.js';
import { publish } from '../services/realtime.js';
import { sendBugNotificationEmail, sendEmailBestEffort } from '../services/email.js';
import { env } from '../config/env.js';

const LIST_POPULATE = [
  { path: 'project', select: 'name' },
  { path: 'reporter', select: 'name avatarColor' },
  { path: 'assignee', select: 'name email avatarColor preferences' },
];
const DETAIL_POPULATE = [...LIST_POPULATE, { path: 'timeline.user', select: 'name avatarColor' }];

const label = (b) => `BUG-${b.number} ${b.title}`;

/** Compact version of a bug for lists and live events (no timeline). */
function brief(bug) {
  const obj = bug.toJSON();
  obj.timelineCount = obj.timeline?.length || 0;
  delete obj.timeline;
  return obj;
}

function addTimeline(bug, user, type, message) {
  bug.timeline.push({ user: user._id, type, message });
  if (bug.timeline.length > 200) bug.timeline.shift();
}

function assertAssignable(workspace, assigneeId) {
  if (assigneeId && !assertMember(workspace, assigneeId)) {
    throw new ApiError(400, 'You can only assign bugs to members of this workspace.', {
      assignee: 'This person is not a member of the workspace.',
    });
  }
}

async function loadBug(id, userId) {
  const bug = await Bug.findById(id);
  if (!bug) throw new ApiError(404, 'Bug not found.');
  const { workspace, role } = await getWorkspaceAccess(bug.workspace, userId);
  return { bug, workspace, role };
}

const emit = (type, bug, actor, extra = {}) =>
  publish(bug.workspace, type, { bug: brief(bug), actor: { _id: actor._id, name: actor.name }, at: new Date().toISOString(), ...extra });

function sendBugAssignmentEmail(bug, assigner) {
  if (
    !bug.assignee?.email ||
    String(bug.assignee._id) === String(assigner._id) ||
    bug.assignee.preferences?.notifications?.assignments === false
  ) return;
  sendEmailBestEffort('bug assignment', sendBugNotificationEmail({
    to: bug.assignee.email,
    bugNumber: bug.number,
    bugTitle: bug.title,
    bugDescription: bug.description,
    projectName: bug.project?.name || 'Project',
    severity: bug.severity,
    reporterName: assigner.name,
    bugUrl: new URL(`/bugs?bug=${bug._id}`, env.clientUrls[0]).href,
  }));
}

export const createBug = asyncHandler(async (req, res) => {
  const { project: projectId, ...fields } = req.valid.body;
  const { project, workspace } = await getProjectAccess(projectId, req.user._id);
  assertAssignable(workspace, fields.assignee);

  // Atomic per-workspace counter gives readable ids: BUG-1, BUG-2, ...
  const counter = await Workspace.findOneAndUpdate({ _id: workspace._id }, { $inc: { bugCounter: 1 } }, { new: true });
  const bug = new Bug({ ...fields, number: counter.bugCounter, project: project._id, workspace: workspace._id, reporter: req.user._id });
  addTimeline(bug, req.user, 'reported', 'reported this bug');
  if (bug.assignee) {
    const assignee = workspace.members.find((m) => m.user.equals(bug.assignee));
    if (assignee) addTimeline(bug, req.user, 'assigned', 'assigned this bug while reporting it');
  }
  await bug.save();
  await bug.populate(LIST_POPULATE);
  await project.populate('owner', 'name email');

  const recipients = new Map();
  if (project.owner?.email && String(project.owner._id) !== String(req.user._id)) {
    recipients.set(String(project.owner._id), project.owner.email);
  }
  if (
    bug.assignee?.email &&
    String(bug.assignee._id) !== String(req.user._id) &&
    bug.assignee.preferences?.notifications?.assignments !== false
  ) {
    recipients.set(String(bug.assignee._id), bug.assignee.email);
  }
  const bugUrl = new URL(`/bugs?bug=${bug._id}`, env.clientUrls[0]).href;
  for (const email of recipients.values()) {
    sendEmailBestEffort('bug notification', sendBugNotificationEmail({
      to: email,
      bugNumber: bug.number,
      bugTitle: bug.title,
      bugDescription: bug.description,
      projectName: project.name,
      severity: bug.severity,
      reporterName: req.user.name,
      bugUrl,
    }));
  }

  await logActivity({ workspace: workspace._id, user: req.user._id, action: `reported bug ${label(bug)}`, entityType: 'bug', project: project._id });
  emit('bug.created', bug, req.user);
  res.status(201).json({ success: true, data: brief(bug) });
});

export const listBugs = asyncHandler(async (req, res) => {
  const q = req.valid.query;
  const workspaceIds = await resolveWorkspaceIds(req.user._id, q.workspace);
  const filter = { workspace: { $in: workspaceIds } };
  if (q.project) filter.project = q.project;
  if (q.status) filter.status = q.status;
  else if (q.active) filter.status = { $in: ['Open', 'In Progress'] };
  if (q.severity) filter.severity = q.severity;
  if (q.assignee === 'me') filter.assignee = req.user._id;
  else if (q.assignee === 'unassigned') filter.assignee = null;
  else if (q.assignee) filter.assignee = q.assignee;
  if (q.search) filter.title = { $regex: escapeRegex(q.search), $options: 'i' };

  const sort = q.sort === 'createdAt' ? { createdAt: 1 } : q.sort === '-createdAt' ? { createdAt: -1 } : { updatedAt: -1 };
  const { skip, limit, page } = paginate(q);
  const [bugs, total] = await Promise.all([
    Bug.find(filter).select('-timeline').sort(sort).skip(skip).limit(limit).populate(LIST_POPULATE),
    Bug.countDocuments(filter),
  ]);
  res.json({ success: true, data: bugs.map((b) => b.toJSON()), pagination: pageMeta(total, { page, limit }) });
});

export const bugSummary = asyncHandler(async (req, res) => {
  const workspaceIds = await resolveWorkspaceIds(req.user._id, req.valid.query.workspace);
  const base = { workspace: { $in: workspaceIds } };
  const active = { status: { $in: ['Open', 'In Progress'] } };
  const [open, critical, mine, unassigned] = await Promise.all([
    Bug.countDocuments({ ...base, ...active }),
    Bug.countDocuments({ ...base, ...active, severity: 'Critical' }),
    Bug.countDocuments({ ...base, ...active, assignee: req.user._id }),
    Bug.countDocuments({ ...base, ...active, assignee: null }),
  ]);
  res.json({ success: true, data: { open, critical, assignedToMe: mine, unassigned } });
});

export const getBug = asyncHandler(async (req, res) => {
  const { bug } = await loadBug(req.valid.params.id, req.user._id);
  await bug.populate(DETAIL_POPULATE);
  res.json({ success: true, data: bug });
});

export const updateBug = asyncHandler(async (req, res) => {
  const { bug } = await loadBug(req.valid.params.id, req.user._id);
  const changes = req.valid.body;
  const prevStatus = bug.status;
  const prevSeverity = bug.severity;

  bug.set(changes);
  if (changes.status && changes.status !== prevStatus) {
    addTimeline(bug, req.user, 'status', `changed status from ${prevStatus} to ${bug.status}`);
    bug.resolvedAt = bug.status === 'Resolved' || bug.status === 'Closed' ? new Date() : null;
  }
  if (changes.severity && changes.severity !== prevSeverity) {
    addTimeline(bug, req.user, 'severity', `changed severity from ${prevSeverity} to ${bug.severity}`);
  }
  await bug.save();
  await bug.populate(DETAIL_POPULATE);

  const action = changes.status && changes.status !== prevStatus ? `moved bug ${label(bug)} to ${bug.status}` : `updated bug ${label(bug)}`;
  await logActivity({ workspace: bug.workspace, user: req.user._id, action, entityType: 'bug', project: bug.project?._id });
  emit('bug.updated', bug, req.user, { change: changes.status && changes.status !== prevStatus ? 'status' : 'details' });
  res.json({ success: true, data: bug });
});

export const assignBug = asyncHandler(async (req, res) => {
  const { bug, workspace } = await loadBug(req.valid.params.id, req.user._id);
  const { assignee, note } = req.valid.body;
  assertAssignable(workspace, assignee);

  const before = bug.assignee ? String(bug.assignee) : null;
  if (before === (assignee ? String(assignee) : null)) {
    throw new ApiError(400, assignee ? 'This bug is already assigned to that person.' : 'This bug is already unassigned.');
  }

  bug.assignee = assignee;
  await bug.populate(LIST_POPULATE);
  const name = bug.assignee?.name;
  addTimeline(bug, req.user, 'assigned', `${assignee ? `assigned this bug to ${name}` : 'unassigned this bug'}${note ? `: ${note}` : ''}`);
  await bug.save();
  await bug.populate(DETAIL_POPULATE);

  await logActivity({
    workspace: bug.workspace, user: req.user._id, entityType: 'bug', project: bug.project?._id,
    action: assignee ? `assigned bug ${label(bug)} to ${name}` : `unassigned bug ${label(bug)}`,
  });
  if (assignee && bug.assignee?.email && String(bug.assignee._id) !== String(req.user._id)) {
    sendBugAssignmentEmail(bug, req.user);
  }
  emit('bug.assigned', bug, req.user, { previousAssignee: before, note });
  res.json({ success: true, data: bug });
});

export const addComment = asyncHandler(async (req, res) => {
  const { bug } = await loadBug(req.valid.params.id, req.user._id);
  addTimeline(bug, req.user, 'comment', req.valid.body.message);
  await bug.save();
  await bug.populate(DETAIL_POPULATE);
  emit('bug.updated', bug, req.user, { change: 'comment' });
  res.status(201).json({ success: true, data: bug });
});

export const deleteBug = asyncHandler(async (req, res) => {
  const { bug, role } = await loadBug(req.valid.params.id, req.user._id);
  if (!isManager(role) && String(bug.reporter) !== String(req.user._id)) {
    throw new ApiError(403, 'Only the reporter or a workspace admin can delete this bug.');
  }
  await bug.deleteOne();
  await logActivity({ workspace: bug.workspace, user: req.user._id, action: `deleted bug ${label(bug)}`, entityType: 'bug', project: bug.project });
  publish(bug.workspace, 'bug.deleted', { bugId: String(bug._id), number: bug.number, actor: { _id: req.user._id, name: req.user.name } });
  res.json({ success: true, data: { message: 'Bug deleted.' } });
});
