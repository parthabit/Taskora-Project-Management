import Project from '../models/Project.js';
import Task from '../models/Task.js';
import Activity from '../models/Activity.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { addDays, todayUTC, toDateOnly } from '../utils/helpers.js';
import { resolveWorkspaceIds, getProjectAccess } from '../services/access.js';
import { getProjectProgress } from '../services/progress.js';
import { TASK_STATUSES, PROJECT_STATUSES } from '../models/constants.js';

const TASK_POPULATE = [
  { path: 'project', select: 'name' },
  { path: 'assignee', select: 'name avatarColor' },
];

const zeroed = (keys) => Object.fromEntries(keys.map((k) => [k, 0]));
const dayOf = (q) => (q.today ? toDateOnly(q.today) : todayUTC());

export const getStats = asyncHandler(async (req, res) => {
  const q = req.valid.query;
  const workspaceIds = await resolveWorkspaceIds(req.user._id, q.workspace);
  const today = dayOf(q);
  const soonEnd = addDays(today, 7);
  const inWorkspace = { workspace: { $in: workspaceIds } };

  const [taskRows, projectRows, dueSoon, overdue, myTasks, recentProjects, activeProjects, upcomingDeadlines, recentActivity] = await Promise.all([
    Task.aggregate([{ $match: inWorkspace }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Project.aggregate([{ $match: inWorkspace }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Task.countDocuments({ ...inWorkspace, status: { $ne: 'Completed' }, dueDate: { $gte: today, $lte: soonEnd } }),
    Task.countDocuments({ ...inWorkspace, status: { $ne: 'Completed' }, dueDate: { $lt: today } }),
    Task.find({ ...inWorkspace, assignee: req.user._id, status: { $ne: 'Completed' } })
      .sort({ dueKey: 1, createdAt: -1 })
      .limit(8)
      .populate(TASK_POPULATE),
    Project.find(inWorkspace).sort({ updatedAt: -1 }).limit(5).populate('owner', 'name avatarColor'),
    Project.find({ ...inWorkspace, status: { $in: ['In Progress', 'Planning'] } })
      .sort({ updatedAt: -1 })
      .limit(8)
      .select('name status'),
    Promise.all([
      Task.find({ ...inWorkspace, status: { $ne: 'Completed' }, dueDate: { $gte: today, $lte: addDays(today, 14) } })
        .sort({ dueDate: 1 })
        .limit(20)
        .populate(TASK_POPULATE),
      Task.find({ ...inWorkspace, status: { $ne: 'Completed' }, dueDate: { $lt: today } })
        .sort({ dueDate: 1 })
        .limit(10)
        .populate(TASK_POPULATE),
    ]),
    Activity.find({ workspace: { $in: workspaceIds } })
      .sort({ createdAt: -1 })
      .limit(8)
      .populate('user', 'name avatarColor')
      .populate('project', 'name'),
  ]);

  const tasksByStatus = zeroed(TASK_STATUSES);
  for (const r of taskRows) tasksByStatus[r._id] = r.count;
  const projectsByStatus = zeroed(PROJECT_STATUSES);
  for (const r of projectRows) projectsByStatus[r._id] = r.count;

  const totalTasks = Object.values(tasksByStatus).reduce((a, b) => a + b, 0);
  const totalProjects = Object.values(projectsByStatus).reduce((a, b) => a + b, 0);

  const ids = [...new Set([...recentProjects, ...activeProjects].map((p) => String(p._id)))].map(
    (id) => [...recentProjects, ...activeProjects].find((p) => String(p._id) === id)._id
  );
  const progress = await getProjectProgress(ids);

  res.json({
    success: true,
    data: {
      projects: {
        total: totalProjects,
        active: projectsByStatus['In Progress'],
        completed: projectsByStatus.Completed,
        byStatus: projectsByStatus,
      },
      tasks: {
        total: totalTasks,
        completed: tasksByStatus.Completed,
        dueSoon,
        overdue,
        completionRate: totalTasks ? Math.round((tasksByStatus.Completed / totalTasks) * 100) : 0,
        byStatus: tasksByStatus,
      },
      myTasks,
      recentProjects: recentProjects.map((p) => ({ ...p.toJSON(), progress: progress.get(String(p._id)) })),
      projectProgress: activeProjects.map((p) => ({ _id: p._id, name: p.name, percent: progress.get(String(p._id)).percent })),
      upcomingDeadlines: { upcoming: upcomingDeadlines[0], overdue: upcomingDeadlines[1] },
      recentActivity,
    },
  });
});

export const getRecentActivity = asyncHandler(async (req, res) => {
  const q = req.valid.query;
  const filter = {};
  if (q.project) {
    const { project } = await getProjectAccess(q.project, req.user._id);
    filter.project = project._id;
  } else {
    filter.workspace = { $in: await resolveWorkspaceIds(req.user._id, q.workspace) };
  }
  const items = await Activity.find(filter)
    .sort({ createdAt: -1 })
    .limit(q.limit)
    .populate('user', 'name avatarColor')
    .populate('project', 'name');
  res.json({ success: true, data: items });
});

export const getUpcomingDeadlines = asyncHandler(async (req, res) => {
  const q = req.valid.query;
  const workspaceIds = await resolveWorkspaceIds(req.user._id, q.workspace);
  const today = dayOf(q);
  const base = { workspace: { $in: workspaceIds }, status: { $ne: 'Completed' } };

  const [upcoming, overdue] = await Promise.all([
    Task.find({ ...base, dueDate: { $gte: today, $lte: addDays(today, q.days) } })
      .sort({ dueDate: 1 })
      .limit(20)
      .populate(TASK_POPULATE),
    Task.find({ ...base, dueDate: { $lt: today } })
      .sort({ dueDate: 1 })
      .limit(10)
      .populate(TASK_POPULATE),
  ]);
  res.json({ success: true, data: { upcoming, overdue } });
});
