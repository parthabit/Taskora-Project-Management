import Thread from '../models/Thread.js';
import Message from '../models/Message.js';
import ReadState from '../models/ReadState.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { getWorkspaceAccess, isManager } from './access.js';

export const dmKey = (a, b) => `dm:${[String(a), String(b)].sort().join(':')}`;
export const THREAD_RE = /^(general|dm:[a-f\d]{24}:[a-f\d]{24})$/i;
const preview = (body) => body.replace(/\s+/g, ' ').slice(0, 120);

/**
 * Verifies that the user may use this conversation and says who takes part in it.
 * Channels include every workspace member. A direct message needs the user to be one of the two people
 * (the key must be canonical) and the other person to be a workspace member too.
 */
export async function getThreadAccess(workspaceId, user, key) {
  const { workspace, role } = await getWorkspaceAccess(workspaceId, user._id);
  const memberIds = workspace.members.map((m) => String(m.user));
  if (key === 'general') return { workspace, role, type: 'channel', participants: memberIds };

  const [, a, b] = key.split(':');
  const me = String(user._id);
  if (a === b || key !== dmKey(a, b) || (me !== a && me !== b)) throw new ApiError(404, 'Conversation not found.');
  const other = me === a ? b : a;
  if (!memberIds.includes(other)) throw new ApiError(404, 'Conversation not found.');
  return { workspace, role, type: 'dm', participants: [a, b] };
}

export const canDeleteMessage = (message, userId, access) =>
  String(message.sender) === String(userId) || (access.type === 'channel' && isManager(access.role));

export function presentMessage(message) {
  const obj = message.toJSON();
  return obj;
}

/** Updates the conversation summary after a message is added (or the newest one is removed). */
export async function refreshThreadSummary(workspaceId, key, access) {
  const last = await Message.findOne({ workspace: workspaceId, thread: key }).sort({ createdAt: -1 });
  await Thread.findOneAndUpdate(
    { workspace: workspaceId, key },
    {
      $set: {
        type: access.type,
        participants: access.type === 'dm' ? access.participants : [],
        lastMessageAt: last ? last.createdAt : null,
        lastMessage: { sender: last ? last.sender : null, preview: last ? preview(last.body) : '' },
      },
    },
    { upsert: true }
  );
}

/** The list a person sees: General, plus a direct conversation with every other member. */
export async function buildThreadList(workspace, user) {
  const me = String(user._id);
  const memberIds = workspace.members.map((m) => m.user);
  const joinedAt = new Map(workspace.members.map((m) => [String(m.user), m.joinedAt]));

  const [users, threads, reads] = await Promise.all([
    User.find({ _id: { $in: memberIds } }).select('name avatarColor profile.jobTitle'),
    Thread.find({ workspace: workspace._id, $or: [{ key: 'general' }, { participants: user._id }] }),
    ReadState.find({ user: user._id, workspace: workspace._id }),
  ]);
  const byKey = new Map(threads.map((t) => [t.key, t]));
  const readAt = new Map(reads.map((r) => [r.thread, r.lastReadAt]));
  // Anything before you joined the workspace is never counted as unread.
  const since = (key) => readAt.get(key) || joinedAt.get(me) || new Date(0);

  const unreadFor = async (key) => {
    const t = byKey.get(key);
    const from = since(key);
    if (!t?.lastMessageAt || t.lastMessageAt <= from) return 0;
    return Message.countDocuments({ workspace: workspace._id, thread: key, createdAt: { $gt: from }, sender: { $ne: user._id } }, { limit: 100 });
  };

  const entries = [{ key: 'general', type: 'channel', name: 'General', user: null }];
  for (const u of users) {
    if (String(u._id) === me) continue;
    entries.push({ key: dmKey(me, u._id), type: 'dm', name: u.name, user: u.toJSON() });
  }
  const counts = await Promise.all(entries.map((e) => unreadFor(e.key)));

  const list = entries.map((e, i) => {
    const t = byKey.get(e.key);
    return {
      ...e,
      lastMessageAt: t?.lastMessageAt || null,
      lastMessage: t?.lastMessageAt ? { sender: t.lastMessage.sender, preview: t.lastMessage.preview } : null,
      unread: counts[i],
    };
  });
  list.sort((a, b) => {
    if (a.key === 'general') return -1;
    if (b.key === 'general') return 1;
    if (a.lastMessageAt && b.lastMessageAt) return b.lastMessageAt - a.lastMessageAt;
    if (a.lastMessageAt) return -1;
    if (b.lastMessageAt) return 1;
    return a.name.localeCompare(b.name);
  });
  return list;
}
