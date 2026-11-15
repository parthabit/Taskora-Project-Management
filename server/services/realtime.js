/**
 * In-memory hub for Server-Sent Events.
 * Each connected browser tab is a client subscribed to the workspaces its user belongs to.
 * Note: this lives in one Node process. If you ever run several API instances, replace the hub with
 * a shared pub/sub (for example Redis) so events reach clients connected to other instances.
 */
const MAX_CONNECTIONS_PER_USER = 5;
// A short grace period stops the "online" dot flickering when a page reloads or the connection blips.
const OFFLINE_GRACE_MS = process.env.NODE_ENV === 'test' ? 150 : 5000;
const clients = new Set(); // { userId, workspaces:Set<string>, res }

const countFor = (userId) => [...clients].filter((c) => c.userId === userId).length;

export function addClient(userId, workspaceIds, res) {
  const uid = String(userId);
  const mine = [...clients].filter((c) => c.userId === uid);
  if (mine.length >= MAX_CONNECTIONS_PER_USER) {
    clients.delete(mine[0]);
    mine[0].res.end();
  }
  const client = { userId: uid, workspaces: new Set(workspaceIds.map(String)), res };
  const wasOffline = countFor(uid) === 0;
  clients.add(client);
  if (wasOffline) for (const ws of client.workspaces) publish(ws, 'presence', { userId: uid, online: true });
  return client;
}

export function removeClient(client) {
  if (!clients.delete(client)) return;
  if (countFor(client.userId) > 0) return;
  const timer = setTimeout(() => {
    if (countFor(client.userId) === 0) {
      for (const ws of client.workspaces) publish(ws, 'presence', { userId: client.userId, online: false });
    }
  }, OFFLINE_GRACE_MS);
  timer.unref?.();
}

function send(client, type, data) {
  try {
    client.res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    clients.delete(client);
  }
}

/** Sends an event to every connected member of a workspace. */
export function publish(workspaceId, type, data) {
  const ws = String(workspaceId);
  for (const client of clients) {
    if (client.workspaces.has(ws)) send(client, type, data);
  }
}

/** Sends an event only to the listed users (still requiring them to belong to the workspace). */
export function publishToUsers(workspaceId, userIds, type, data) {
  const ws = String(workspaceId);
  const wanted = new Set(userIds.map(String));
  for (const client of clients) {
    if (wanted.has(client.userId) && client.workspaces.has(ws)) send(client, type, data);
  }
}

/** Ids of users who currently have the app open, among those sharing the given workspaces. */
export function onlineUsers(workspaceIds) {
  const wanted = new Set(workspaceIds.map(String));
  const out = new Set();
  for (const c of clients) if ([...c.workspaces].some((w) => wanted.has(w))) out.add(c.userId);
  return [...out];
}

/** Called when a user joins a workspace while connected. */
export function subscribeUser(userId, workspaceId) {
  for (const c of clients) if (c.userId === String(userId)) c.workspaces.add(String(workspaceId));
}

/** Called when a user is removed from a workspace: stop sending them its events immediately. */
export function unsubscribeUser(userId, workspaceId) {
  for (const c of clients) if (c.userId === String(userId)) c.workspaces.delete(String(workspaceId));
}

export const connectionCount = () => clients.size;
