import Task from '../models/Task.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { escapeRegex, paginate, pageMeta, todayUTC, toDateOnly } from '../utils/helpers.js';
import { getProjectAccess, getTaskAccess, resolveWorkspaceIds, assertMember, isManager } from '../services/access.js';
import { logActivity } from '../services/activity.js';
import { sendTaskAssignmentEmail, sendEmailBestEffort } from '../services/email.js';
import { env } from '../config/env.js';

const POPULATE = [
  { path: 'project', select: 'name status' },
  { path: 'assignee', select: 'name email avatarColor preferences' },
  { path: 'creator', select: 'name avatarColor' },
];

function assertAssignable(workspace, assigneeId) {
  if (assigneeId && !assertMember(workspace, assigneeId)) {
    throw new ApiError(400, 'You can only assign tasks to members of this workspace.', {
      assignee: 'This person is not a member of the workspace.',
    });
  }
}

export const createTask = asyncHandler(async (req, res) => {
  const { project: projectId, ...fields } = req.valid.body;
  const { project, workspace } = await getProjectAccess(projectId, req.user._id);
  assertAssignable(workspace, fields.assignee);

  const task = await Task.create({
    ...fields,
    project: project._id,
    workspace: workspace._id, // derived from the project, never from the client
    creator: req.user._id,
  });
  await logActivity({
    workspace: workspace._id,
    user: req.user._id,
    action: `created task "${task.title}"`,
    entityType: 'task',
    project: project._id,
    task: task._id,
  });
  await task.populate(POPULATE);
  if (
    task.assignee?._id &&
    task.assignee._id.toString() !== req.user._id.toString() &&
    task.assignee.preferences?.notifications?.assignments !== false
  ) {
    sendEmailBestEffort('task assignment', sendTaskAssignmentEmail({
      to: task.assignee.email,
      taskTitle: task.title,
      taskDescription: task.description,
      projectName: task.project?.name || '',
      assignerName: req.user.name,
      priority: task.priority,
      dueDate: task.dueDate ? task.dueDate.toISOString().slice(0, 10) : '',
      taskUrl: new URL(`/tasks?task=${task._id}&project=${task.project?._id || ''}`, env.clientUrls[0]).href,
    }));
  }
  res.status(201).json({ success: true, data: task });
});

export const listTasks = asyncHandler(async (req, res) => {
  const q = req.valid.query;
  const workspaceIds = await resolveWorkspaceIds(req.user._id, q.workspace);

  const filter = { workspace: { $in: workspaceIds } };
  if (q.project) filter.project = q.project;
  if (q.status) filter.status = q.status;
  if (q.priority) filter.priority = q.priority;
  if (q.assignee === 'me') filter.assignee = req.user._id;
  else if (q.assignee === 'unassigned') filter.assignee = null;
  else if (q.assignee) filter.assignee = q.assignee;
  if (q.search) filter.title = { $regex: escapeRegex(q.search), $options: 'i' };

  const today = q.today ? toDateOnly(q.today) : todayUTC();
  const due = {};
  if (q.overdue) {
    due.$lt = today;
    if (!q.status) filter.status = { $ne: 'Completed' };
  }
  if (q.dueFrom) due.$gte = toDateOnly(q.dueFrom);
  if (q.dueTo) due.$lte = toDateOnly(q.dueTo);
  if (Object.keys(due).length) filter.dueDate = due;

  const sort =
    q.sort === 'dueDate'
      ? { dueKey: 1, createdAt: -1 } // nearest deadline first, tasks without a date last
      : q.sort === '-dueDate'
        ? { dueDate: -1, createdAt: -1 }
        : q.sort === 'createdAt'
          ? { createdAt: 1 }
          : { createdAt: -1 };
  const { skip, limit, page } = paginate(q);

  const [tasks, total] = await Promise.all([
    Task.find(filter).sort(sort).skip(skip).limit(limit).populate(POPULATE),
    Task.countDocuments(filter),
  ]);
  res.json({ success: true, data: tasks, pagination: pageMeta(total, { page, limit }) });
});

export const getTask = asyncHandler(async (req, res) => {
  const { task } = await getTaskAccess(req.valid.params.id, req.user._id);
  await task.populate(POPULATE);
  res.json({ success: true, data: task });
});

export const updateTask = asyncHandler(async (req, res) => {
  const { task, workspace } = await getTaskAccess(req.valid.params.id, req.user._id);
  const changes = req.valid.body;
  if (changes.assignee) assertAssignable(workspace, changes.assignee);

  const prevStatus = task.status;
  const prevAssignee = task.assignee ? String(task.assignee) : null;
  task.set(changes);
  await task.save();
  await task.populate(POPULATE);
  const nextAssignee = task.assignee ? String(task.assignee._id) : null;
  if (
    changes.assignee !== undefined &&
    nextAssignee !== prevAssignee &&
    task.assignee &&
    nextAssignee !== String(req.user._id) &&
    task.assignee.preferences?.notifications?.assignments !== false
  ) {
    sendEmailBestEffort('task reassignment', sendTaskAssignmentEmail({
      to: task.assignee.email,
      taskTitle: task.title,
      taskDescription: task.description,
      projectName: task.project?.name || '',
      assignerName: req.user.name,
      priority: task.priority,
      dueDate: task.dueDate ? task.dueDate.toISOString().slice(0, 10) : '',
      taskUrl: new URL(`/tasks?task=${task._id}&project=${task.project?._id || ''}`, env.clientUrls[0]).href,
    }));
  }

  let action = `updated task "${task.title}"`;
  if (changes.status && changes.status !== prevStatus) {
    action = `moved "${task.title}" from ${prevStatus} to ${task.status}`;
  } else if (changes.assignee !== undefined && (task.assignee ? String(task.assignee._id) : null) !== prevAssignee) {
    action = task.assignee ? `assigned "${task.title}" to ${task.assignee.name}` : `unassigned "${task.title}"`;
  }
  await logActivity({
    workspace: workspace._id,
    user: req.user._id,
    action,
    entityType: 'task',
    project: task.project?._id,
    task: task._id,
  });
  res.json({ success: true, data: task });
});

export const deleteTask = asyncHandler(async (req, res) => {
  const { task, workspace, role } = await getTaskAccess(req.valid.params.id, req.user._id);
  if (!isManager(role) && String(task.creator) !== String(req.user._id)) {
    throw new ApiError(403, 'Only the task creator or a workspace admin can delete this task.');
  }
  await task.deleteOne();
  await logActivity({
    workspace: workspace._id,
    user: req.user._id,
    action: `deleted task "${task.title}"`,
    entityType: 'task',
    project: task.project,
  });
  res.json({ success: true, data: { message: 'Task deleted.' } });
});
