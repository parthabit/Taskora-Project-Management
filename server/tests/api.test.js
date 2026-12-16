import './setup.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import app from '../app.js';
import { connectDB, disconnectDB } from '../config/db.js';

let server;
let base;

/** Tiny fetch wrapper that keeps the session cookie and CSRF token like a browser would. */
class Client {
  constructor() { this.cookie = ''; this.csrf = ''; }
  async req(method, path, body, { csrf = true } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.cookie) headers.Cookie = this.cookie;
    if (csrf && this.csrf) headers['X-CSRF-Token'] = this.csrf;
    const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0].endsWith('=') ? '' : set.split(';')[0];
    const json = await res.json().catch(() => ({}));
    if (json?.data?.csrfToken) this.csrf = json.data.csrfToken;
    return { status: res.status, body: json, setCookie: set };
  }
  get(p) { return this.req('GET', p); }
  post(p, b, o) { return this.req('POST', p, b, o); }
  patch(p, b, o) { return this.req('PATCH', p, b, o); }
  del(p, o) { return this.req('DELETE', p, undefined, o); }
}

const pw = 'Passw0rd!x';
const signup = async (name, email) => {
  const c = new Client();
  const r = await c.post('/api/auth/register', { name, email, password: pw });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const ws = await c.get('/api/workspaces');
  c.user = r.body.data.user;
  c.ws = ws.body.data[0]._id;
  return c;
};

before(async () => {
  await connectDB();
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((r) => server.close(r));
  await disconnectDB();
});

let alice, bob, project, task;

test('register: validates input, hashes password, hides secrets, sets HttpOnly cookie', async () => {
  const c = new Client();
  let r = await c.post('/api/auth/register', { name: 'A', email: 'nope', password: 'short' });
  assert.equal(r.status, 400);
  assert.ok(r.body.errors.name && r.body.errors.email && r.body.errors.password);

  r = await c.post('/api/auth/register', { name: 'Alice Rao', email: 'Alice@Example.com', password: pw });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.user.email, 'alice@example.com');
  assert.equal(r.body.data.user.passwordHash, undefined);
  assert.match(r.setCookie, /HttpOnly/i);
  assert.ok(r.body.data.csrfToken);

  const raw = await mongoose.connection.db.collection('users').findOne({ email: 'alice@example.com' });
  assert.ok(raw.passwordHash.startsWith('$2'), 'stored as bcrypt hash');
  assert.notEqual(raw.passwordHash, pw);

  r = await c.post('/api/auth/register', { name: 'Alice Two', email: 'alice@example.com', password: pw });
  assert.equal(r.status, 409);
  r = await c.post('/api/auth/register', { name: 'X Y', email: 'x@y.com', password: pw, role: 'admin' });
  assert.equal(r.status, 400, 'unknown fields are rejected');
});

test('login / me / logout / invalid session', async () => {
  const c = new Client();
  let r = await c.post('/api/auth/login', { email: 'alice@example.com', password: 'wrong-pass1' });
  assert.equal(r.status, 401);
  assert.equal(r.body.message, 'Incorrect email or password.');
  r = await c.post('/api/auth/login', { email: 'alice@example.com', password: pw });
  assert.equal(r.status, 200);
  r = await c.get('/api/auth/me');
  assert.equal(r.status, 200);
  assert.equal(r.body.data.user.name, 'Alice Rao');

  r = await c.post('/api/auth/logout');
  assert.equal(r.status, 200);
  assert.equal((await c.get('/api/auth/me')).status, 401);

  const bad = new Client();
  bad.cookie = 'taskora_token=not.a.jwt';
  r = await bad.get('/api/auth/me');
  assert.equal(r.status, 401);
  assert.equal((await new Client().get('/api/projects')).status, 401);
});

test('password reset: validates confirmation, resets once, and invalidates existing sessions', async () => {
  const c = await signup('Reset User', 'reset@example.com');
  const resetToken = crypto.randomBytes(32).toString('hex');
  const resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
  await mongoose.connection.db.collection('users').updateOne(
    { email: 'reset@example.com' },
    { $set: { passwordResetTokenHash: resetTokenHash, passwordResetExpires: new Date(Date.now() + 60_000) } }
  );

  let r = await c.post('/api/auth/reset-password', {
    token: resetToken,
    password: 'NewPassw0rd',
    confirmPassword: 'DifferentPass1',
  });
  assert.equal(r.status, 400);
  assert.equal(r.body.errors.confirmPassword, 'Passwords do not match.');

  r = await c.post('/api/auth/reset-password', {
    token: resetToken,
    password: 'NewPassw0rd',
    confirmPassword: 'NewPassw0rd',
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await c.get('/api/auth/me')).status, 401, 'reset invalidates the existing session');

  const nextSession = new Client();
  assert.equal((await nextSession.post('/api/auth/login', { email: 'reset@example.com', password: pw })).status, 401);
  assert.equal((await nextSession.post('/api/auth/login', { email: 'reset@example.com', password: 'NewPassw0rd' })).status, 200);
  r = await nextSession.post('/api/auth/reset-password', {
    token: resetToken,
    password: 'OtherPassw0rd',
    confirmPassword: 'OtherPassw0rd',
  });
  assert.equal(r.status, 400, 'a reset token cannot be reused');
});

test('CSRF: state-changing requests need the token', async () => {
  alice = await signup('Alice Cooper', 'alice2@example.com');
  const r = await alice.post('/api/projects', { workspace: alice.ws, name: 'No token' }, { csrf: false });
  assert.equal(r.status, 403);
  alice.csrf = 'wrong';
  assert.equal((await alice.post('/api/projects', { workspace: alice.ws, name: 'Bad token' })).status, 403);
  alice.csrf = (await alice.get('/api/auth/me')).body.data.csrfToken;
});

test('projects: create, validate, list, update, search', async () => {
  let r = await alice.post('/api/projects', { workspace: alice.ws, name: 'Website relaunch', description: 'Q4', startDate: '2026-10-01', deadline: '2026-12-01', priority: 'High', status: 'In Progress' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  project = r.body.data;
  assert.equal(project.owner._id, alice.user._id);
  assert.equal(project.progress.percent, 0);

  r = await alice.post('/api/projects', { workspace: alice.ws, name: 'Bad dates', startDate: '2026-12-01', deadline: '2026-10-01' });
  assert.equal(r.status, 400);
  r = await alice.post('/api/projects', { workspace: alice.ws, name: 'Hijack', owner: bobId() });
  assert.equal(r.status, 400, 'owner cannot be supplied by the client');

  r = await alice.get('/api/projects?search=web&status=In%20Progress');
  assert.equal(r.body.data.length, 1);
  assert.equal(r.body.pagination.total, 1);
  r = await alice.get('/api/projects?search=zzz');
  assert.equal(r.body.data.length, 0);

  r = await alice.patch(`/api/projects/${project._id}`, { deadline: '2026-09-01' });
  assert.equal(r.status, 400, 'deadline before stored start date is rejected');
  r = await alice.patch(`/api/projects/${project._id}`, { priority: 'Urgent' });
  assert.equal(r.body.data.priority, 'Urgent');
});
function bobId() { return '64b000000000000000000001'; }

test('tasks: create, progress, filters, status change, validation', async () => {
  let r = await alice.post('/api/tasks', { project: project._id, title: 'Design homepage', priority: 'High', dueDate: '2026-10-10', labels: ['design', 'design', 'ui'], subtasks: [{ title: 'Wireframe' }] });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  task = r.body.data;
  assert.deepEqual(task.labels, ['design', 'ui']);
  assert.equal(task.subtasks.length, 1);

  await alice.post('/api/tasks', { project: project._id, title: 'Write copy', dueDate: '2026-10-20', status: 'In Progress' });
  await alice.post('/api/tasks', { project: project._id, title: 'No date task' });

  r = await alice.post('/api/tasks', { project: project._id, title: '' });
  assert.equal(r.status, 400);
  r = await alice.post('/api/tasks', { project: project._id, title: 'x', dueDate: '2026-13-45' });
  assert.equal(r.status, 400);
  r = await alice.post('/api/tasks', { project: project._id, title: 'x', status: 'Done' });
  assert.equal(r.status, 400);

  r = await alice.get(`/api/tasks?project=${project._id}&sort=dueDate`);
  assert.deepEqual(r.body.data.map((t) => t.title), ['Design homepage', 'Write copy', 'No date task']);
  r = await alice.get(`/api/tasks?project=${project._id}&sort=-dueDate`);
  assert.equal(r.body.data[0].title, 'Write copy');
  r = await alice.get('/api/tasks?search=copy');
  assert.equal(r.body.data.length, 1);
  r = await alice.get('/api/tasks?status=In%20Progress&priority=Medium');
  assert.equal(r.body.data.length, 1);
  r = await alice.get('/api/tasks?overdue=true&today=2026-10-13');
  assert.deepEqual(r.body.data.map((t) => t.title), ['Design homepage']);
  r = await alice.get('/api/tasks?dueFrom=2026-10-15&dueTo=2026-10-31');
  assert.equal(r.body.data.length, 1);
  r = await alice.get('/api/tasks?assignee=unassigned&limit=2&page=2');
  assert.equal(r.body.pagination.total, 3);
  assert.equal(r.body.data.length, 1);

  r = await alice.patch(`/api/tasks/${task._id}`, { status: 'Completed' });
  assert.equal(r.status, 200);
  assert.ok(r.body.data.completedAt);
  r = await alice.get(`/api/projects/${project._id}`);
  assert.equal(r.body.data.progress.total, 3);
  assert.equal(r.body.data.progress.completed, 1);
  assert.equal(r.body.data.progress.percent, 33);

  r = await alice.patch(`/api/tasks/${task._id}`, { project: bobId() });
  assert.equal(r.status, 400, 'tasks cannot be moved by editing ids');
});

test('dashboard statistics reflect real records', async () => {
  let r = await alice.get(`/api/dashboard/stats?workspace=${alice.ws}&today=2026-10-13`);
  assert.equal(r.status, 200);
  const d = r.body.data;
  assert.equal(d.projects.total, 1);
  assert.equal(d.projects.active, 1);
  assert.equal(d.tasks.total, 3);
  assert.equal(d.tasks.completed, 1);
  assert.equal(d.tasks.completionRate, 33);
  assert.equal(d.tasks.byStatus['In Progress'], 1);
  assert.equal(d.tasks.dueSoon, 1);
  assert.equal(d.tasks.overdue, 0);
  assert.equal(d.recentProjects[0].progress.percent, 33);

  r = await alice.get(`/api/dashboard/upcoming-deadlines?today=2026-10-13&days=5`);
  assert.equal(r.body.data.upcoming.length, 0);
  r = await alice.get(`/api/dashboard/upcoming-deadlines?today=2026-10-13&days=14`);
  assert.equal(r.body.data.upcoming.length, 1);
  assert.equal(r.body.data.upcoming[0].title, 'Write copy');
  r = await alice.get(`/api/dashboard/recent-activity?project=${project._id}`);
  assert.ok(r.body.data.length >= 4);
  assert.match(r.body.data[0].action, /moved|updated|created/);
});

test('authorization: other users cannot see or touch private data', async () => {
  bob = await signup('Bob Mehta', 'bob@example.com');
  for (const [m, p, b] of [
    ['get', `/api/projects/${project._id}`],
    ['patch', `/api/projects/${project._id}`, { name: 'Hacked' }],
    ['del', `/api/projects/${project._id}`],
    ['get', `/api/tasks/${task._id}`],
    ['patch', `/api/tasks/${task._id}`, { title: 'Hacked' }],
    ['del', `/api/tasks/${task._id}`],
    ['get', `/api/workspaces/${alice.ws}`],
    ['post', `/api/workspaces/${alice.ws}/members`, { email: 'bob@example.com' }],
    ['get', `/api/projects?workspace=${alice.ws}`],
    ['get', `/api/tasks?workspace=${alice.ws}`],
    ['get', `/api/dashboard/stats?workspace=${alice.ws}`],
    ['get', `/api/dashboard/recent-activity?project=${project._id}`],
  ]) {
    const r = await bob[m](p, b);
    assert.equal(r.status, 404, `${m} ${p} should be hidden, got ${r.status}`);
  }
  let r = await bob.post('/api/projects', { workspace: alice.ws, name: 'Sneaky' });
  assert.equal(r.status, 404);
  r = await bob.post('/api/tasks', { project: project._id, title: 'Sneaky' });
  assert.equal(r.status, 404);

  r = await bob.get('/api/projects');
  assert.equal(r.body.data.length, 0);
  r = await bob.get('/api/tasks');
  assert.equal(r.body.data.length, 0);
  r = await bob.get('/api/dashboard/stats');
  assert.equal(r.body.data.projects.total, 0);
  assert.equal((await bob.get(`/api/projects/${project._id}`)).body.data, undefined);
});

test('workspace membership and task assignment', async () => {
  let r = await alice.patch(`/api/tasks/${task._id}`, { assignee: bob.user._id });
  assert.equal(r.status, 400, 'cannot assign to a non-member');

  r = await alice.post(`/api/workspaces/${alice.ws}/members`, { email: 'ghost@example.com' });
  assert.equal(r.status, 404);
  r = await alice.post(`/api/workspaces/${alice.ws}/members`, { email: 'bob@example.com' });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.members.length, 2);
  r = await alice.post(`/api/workspaces/${alice.ws}/members`, { email: 'bob@example.com' });
  assert.equal(r.status, 409);

  r = await alice.patch(`/api/tasks/${task._id}`, { assignee: bob.user._id, status: 'In Review' });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.assignee.name, 'Bob Mehta');

  r = await bob.get(`/api/tasks?workspace=${alice.ws}&assignee=me`);
  assert.equal(r.body.data.length, 1);
  r = await bob.get(`/api/projects/${project._id}`);
  assert.equal(r.status, 200);
  assert.equal(r.body.data.canManage, false);

  // members can work on tasks but cannot manage the project or add people
  assert.equal((await bob.patch(`/api/projects/${project._id}`, { name: 'Renamed' })).status, 403);
  assert.equal((await bob.del(`/api/projects/${project._id}`)).status, 403);
  assert.equal((await bob.post(`/api/workspaces/${alice.ws}/members`, { email: 'alice@example.com' })).status, 403);
  assert.equal((await bob.patch(`/api/tasks/${task._id}`, { status: 'Completed' })).status, 200);
  assert.equal((await bob.del(`/api/tasks/${task._id}`)).status, 403, 'only creator or admin deletes tasks');

  // removing a member unassigns their tasks
  r = await alice.del(`/api/workspaces/${alice.ws}/members/${bob.user._id}`);
  assert.equal(r.status, 200);
  r = await alice.get(`/api/tasks/${task._id}`);
  assert.equal(r.body.data.assignee, null);
  assert.equal((await bob.get(`/api/projects/${project._id}`)).status, 404);
  assert.equal((await alice.del(`/api/workspaces/${alice.ws}/members/${alice.user._id}`)).status, 400, 'owner cannot be removed');
});

test('NoSQL operator injection is neutralised', async () => {
  const c = new Client();
  let r = await c.post('/api/auth/login', { email: { $ne: '' }, password: { $ne: '' } });
  assert.equal(r.status, 400);
  r = await alice.get('/api/tasks?search[$ne]=x');
  assert.ok([200, 400].includes(r.status));
  r = await alice.get('/api/tasks?status[$ne]=Completed');
  assert.equal(r.status, 400);
});

test('settings: profile update, validation, password change invalidates old sessions', async () => {
  const other = new Client();
  await other.post('/api/auth/login', { email: 'alice2@example.com', password: pw });

  let r = await alice.patch('/api/auth/profile', { name: 'Alice C.', profile: { jobTitle: 'PM' }, preferences: { theme: 'dark', notifications: { weeklyDigest: true } } });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.user.preferences.theme, 'dark');
  assert.equal(r.body.data.user.preferences.notifications.assignments, true);
  r = await alice.patch('/api/auth/profile', { name: 'A' });
  assert.equal(r.status, 400);
  r = await alice.patch('/api/auth/profile', { email: 'new@example.com' });
  assert.equal(r.status, 400, 'email cannot be changed through profile');

  r = await alice.patch('/api/auth/change-password', { currentPassword: 'nope-nope1', newPassword: 'NewPassw0rd' });
  assert.equal(r.status, 400);
  r = await alice.patch('/api/auth/change-password', { currentPassword: pw, newPassword: 'weak' });
  assert.equal(r.status, 400);
  r = await alice.patch('/api/auth/change-password', { currentPassword: pw, newPassword: 'NewPassw0rd' });
  assert.equal(r.status, 200);
  assert.equal((await alice.get('/api/auth/me')).status, 200, 'current session stays signed in');
  assert.equal((await other.get('/api/auth/me')).status, 401, 'other sessions are signed out');

  const fresh = new Client();
  assert.equal((await fresh.post('/api/auth/login', { email: 'alice2@example.com', password: pw })).status, 401);
  assert.equal((await fresh.post('/api/auth/login', { email: 'alice2@example.com', password: 'NewPassw0rd' })).status, 200);
});

test('delete task, delete project cascades, 404 for unknown routes, errors hide internals', async () => {
  let r = await alice.del(`/api/tasks/${task._id}`);
  assert.equal(r.status, 200);
  r = await alice.get(`/api/projects/${project._id}`);
  assert.equal(r.body.data.progress.total, 2);

  r = await alice.del(`/api/projects/${project._id}`);
  assert.equal(r.status, 200);
  assert.equal(await mongoose.models.Task.countDocuments({ project: project._id }), 0);
  assert.equal((await alice.get(`/api/projects/${project._id}`)).status, 404);
  assert.equal((await alice.get('/api/projects/not-an-id')).status, 400);
  r = await alice.get('/api/nothing-here');
  assert.equal(r.status, 404);
  assert.equal(r.body.stack, undefined);
});
