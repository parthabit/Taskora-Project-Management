import Task from '../models/Task.js';

const empty = () => ({ total: 0, completed: 0, inProgress: 0, pending: 0, percent: 0 });

/**
 * Project progress is always derived from the project's tasks:
 * percent = completed tasks / total tasks.
 */
export async function getProjectProgress(projectIds) {
  const map = new Map(projectIds.map((id) => [String(id), empty()]));
  if (!projectIds.length) return map;

  const rows = await Task.aggregate([
    { $match: { project: { $in: projectIds } } },
    { $group: { _id: { project: '$project', status: '$status' }, count: { $sum: 1 } } },
  ]);

  for (const row of rows) {
    const entry = map.get(String(row._id.project));
    if (!entry) continue;
    entry.total += row.count;
    if (row._id.status === 'Completed') entry.completed += row.count;
    if (row._id.status === 'In Progress' || row._id.status === 'In Review') entry.inProgress += row.count;
  }
  for (const entry of map.values()) {
    entry.pending = entry.total - entry.completed;
    entry.percent = entry.total ? Math.round((entry.completed / entry.total) * 100) : 0;
  }
  return map;
}

export async function withProgress(projects) {
  const map = await getProjectProgress(projects.map((p) => p._id));
  return projects.map((p) => ({ ...(p.toJSON ? p.toJSON() : p), progress: map.get(String(p._id)) }));
}
