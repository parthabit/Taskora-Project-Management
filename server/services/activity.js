import Activity from '../models/Activity.js';

/** Activity logging must never break the request that triggered it. */
export async function logActivity({ workspace, user, action, entityType, project = null, task = null }) {
  try {
    await Activity.create({ workspace, user, action, entityType, project, task });
  } catch (err) {
    console.error('Failed to log activity:', err.message);
  }
}
