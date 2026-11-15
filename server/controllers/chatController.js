import Message from '../models/Message.js';
import ReadState from '../models/ReadState.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getWorkspaceAccess } from '../services/access.js';
import { publishToUsers } from '../services/realtime.js';
import { getThreadAccess, buildThreadList, presentMessage, refreshThreadSummary, canDeleteMessage } from '../services/chat.js';

const SENDER = { path: 'sender', select: 'name avatarColor' };

export const listThreads = asyncHandler(async (req, res) => {
  const { workspace } = await getWorkspaceAccess(req.valid.query.workspace, req.user._id);
  const threads = await buildThreadList(workspace, req.user);
  res.json({ success: true, data: { threads, unread: threads.reduce((n, t) => n + t.unread, 0) } });
});

export const unreadSummary = asyncHandler(async (req, res) => {
  const { workspace } = await getWorkspaceAccess(req.valid.query.workspace, req.user._id);
  const threads = await buildThreadList(workspace, req.user);
  res.json({ success: true, data: { unread: threads.reduce((n, t) => n + t.unread, 0) } });
});

export const listMessages = asyncHandler(async (req, res) => {
  const { workspace: workspaceId, thread, before, limit } = req.valid.query;
  const access = await getThreadAccess(workspaceId, req.user, thread);
  const filter = { workspace: access.workspace._id, thread };
  if (before) filter.createdAt = { $lt: before };
  const rows = await Message.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).populate(SENDER);
  const hasMore = rows.length > limit;
  const messages = rows.slice(0, limit).reverse().map(presentMessage);
  res.json({ success: true, data: messages, hasMore });
});

export const sendMessage = asyncHandler(async (req, res) => {
  const { workspace: workspaceId, thread, body, clientId } = req.valid.body;
  const access = await getThreadAccess(workspaceId, req.user, thread);

  const message = await Message.create({ workspace: access.workspace._id, thread, sender: req.user._id, body });
  await refreshThreadSummary(access.workspace._id, thread, access);
  // Sending a message means you have read everything before it.
  await ReadState.findOneAndUpdate(
    { user: req.user._id, workspace: access.workspace._id, thread },
    { $set: { lastReadAt: message.createdAt } },
    { upsert: true }
  );

  await message.populate(SENDER);
  const payload = { message: presentMessage(message), clientId: clientId || null };
  publishToUsers(access.workspace._id, access.participants, 'chat.message', payload);
  res.status(201).json({ success: true, data: payload.message, clientId: payload.clientId });
});

export const markRead = asyncHandler(async (req, res) => {
  const { workspace: workspaceId, thread } = req.valid.body;
  const access = await getThreadAccess(workspaceId, req.user, thread);
  await ReadState.findOneAndUpdate(
    { user: req.user._id, workspace: access.workspace._id, thread },
    { $set: { lastReadAt: new Date() } },
    { upsert: true }
  );
  // Tell the user's other tabs so their badges clear too.
  publishToUsers(access.workspace._id, [req.user._id], 'chat.read', { workspace: String(access.workspace._id), thread });
  res.json({ success: true, data: { thread } });
});

// Typing indicators are throttled per person and conversation so they can't be used to flood others.
const lastTyping = new Map();
export const typing = asyncHandler(async (req, res) => {
  const { workspace: workspaceId, thread } = req.valid.body;
  const access = await getThreadAccess(workspaceId, req.user, thread);
  const key = `${req.user._id}:${access.workspace._id}:${thread}`;
  const now = Date.now();
  if (now - (lastTyping.get(key) || 0) >= 1500) {
    lastTyping.set(key, now);
    if (lastTyping.size > 5000) for (const [k, t] of lastTyping) if (now - t > 10000) lastTyping.delete(k);
    const others = access.participants.filter((id) => id !== String(req.user._id));
    publishToUsers(access.workspace._id, others, 'chat.typing', {
      workspace: String(access.workspace._id), thread, user: { _id: req.user._id, name: req.user.name },
    });
  }
  res.json({ success: true, data: {} });
});

export const deleteMessage = asyncHandler(async (req, res) => {
  const message = await Message.findById(req.valid.params.id);
  if (!message) throw new ApiError(404, 'Message not found.');
  const access = await getThreadAccess(message.workspace, req.user, message.thread);
  if (!canDeleteMessage(message, req.user._id, access)) throw new ApiError(403, 'You can only delete your own messages.');

  await message.deleteOne();
  await refreshThreadSummary(access.workspace._id, message.thread, access);
  publishToUsers(access.workspace._id, access.participants, 'chat.deleted', {
    workspace: String(access.workspace._id), thread: message.thread, messageId: String(message._id),
  });
  res.json({ success: true, data: { message: 'Message deleted.' } });
});
