import Workspace from '../models/Workspace.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import { ApiError } from '../utils/ApiError.js';

export const isManager = (role) => role === 'owner' || role === 'admin';

/**
 * Loads a workspace only if the user is a member.
 * Non-members get a 404 so we never reveal that a workspace exists.
 */
export async function getWorkspaceAccess(workspaceId, userId) {
  const workspace = await Workspace.findOne({ _id: workspaceId, 'members.user': userId });
  if (!workspace) throw new ApiError(404, 'Workspace not found.');
  const member = workspace.members.find((m) => m.user.equals(userId));
  return { workspace, role: member.role };
}

export async function getProjectAccess(projectId, userId) {
  const project = await Project.findById(projectId);
  if (!project) throw new ApiError(404, 'Project not found.');
  const { workspace, role } = await getWorkspaceAccess(project.workspace, userId);
  return { project, workspace, role };
}

export async function getTaskAccess(taskId, userId) {
  const task = await Task.findById(taskId);
  if (!task) throw new ApiError(404, 'Task not found.');
  const { workspace, role } = await getWorkspaceAccess(task.workspace, userId);
  return { task, workspace, role };
}

/** Returns the workspace ids a request may read: one verified workspace, or all the user belongs to. */
export async function resolveWorkspaceIds(userId, workspaceId) {
  if (workspaceId) {
    const { workspace } = await getWorkspaceAccess(workspaceId, userId);
    return [workspace._id];
  }
  const list = await Workspace.find({ 'members.user': userId }).select('_id');
  return list.map((w) => w._id);
}

export function assertMember(workspace, userId) {
  return workspace.members.some((m) => m.user.equals(userId));
}
