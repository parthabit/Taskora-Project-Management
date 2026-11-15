import Workspace from '../models/Workspace.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { addClient, removeClient, onlineUsers } from '../services/realtime.js';

/** GET /api/events — a long-lived Server-Sent Events stream for the signed-in user. */
export const stream = asyncHandler(async (req, res) => {
  const workspaces = await Workspace.find({ 'members.user': req.user._id }).select('_id');
  const ids = workspaces.map((w) => String(w._id));

  res.set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no', // ask proxies not to buffer the stream
  });
  res.flushHeaders();
  res.write('retry: 4000\n\n');
  const client = addClient(req.user._id, ids, res);
  res.write(`event: ready\ndata: ${JSON.stringify({ workspaces: ids, online: onlineUsers(ids) })}\n\n`);
  const heartbeat = setInterval(() => res.write(': ping\n\n'), 20000);
  req.on('close', () => {
    clearInterval(heartbeat);
    removeClient(client);
  });
});
