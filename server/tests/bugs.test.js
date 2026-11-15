import './setup.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../app.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { Client, sleep } from './helpers.js';

let server, base;
const pw = 'Passw0rd!x';
const streams = [];

const signup = async (name, email) => {
  const c = new Client(base);
  const r = await c.post('/api/auth/register', { name, email, password: pw });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  c.user = r.body.data.user;
  c.ws = (await c.get('/api/workspaces')).body.data[0]._id;
  return c;
};

let alice, bob, carol, project, bug1, aliceStream, bobStream, carolStream;

before(async () => {
  await connectDB();
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;

  alice = await signup('Alice Rao', 'alice@bugs.test');
  bob = await signup('Bob Mehta', 'bob@bugs.test');
  carol = await signup('Carol Das', 'carol@bugs.test');
  project = (await alice.post('/api/projects', { workspace: alice.ws, name: 'Checkout' })).body.data;
  assert.equal((await alice.post(`/api/workspaces/${alice.ws}/members`, { email: 'bob@bugs.test' })).status, 201);
});
after(async () => {
  streams.forEach((s) => s.close());
  server.closeAllConnections?.();
  await new Promise((r) => server.close(r));
  await disconnectDB();
});

test('the event stream requires a signed-in user', async () => {
  const res = await fetch(base + '/api/events');
  assert.equal(res.status, 401);
});

test('report a bug: numbering, validation and permissions to assign', async () => {
  let r = await alice.post('/api/bugs', { project: project._id, title: 'ab' });
  assert.equal(r.status, 400);
  r = await alice.post('/api/bugs', { project: project._id, title: 'Cart total wrong', severity: 'Fatal' });
  assert.equal(r.status, 400);
  r = await alice.post('/api/bugs', { project: project._id, title: 'Cart total wrong', assignee: carol.user._id });
  assert.equal(r.status, 400, 'cannot assign to someone outside the workspace');
  r = await alice.post('/api/bugs', { project: project._id, title: 'Cart total wrong', reporter: bob.user._id });
  assert.equal(r.status, 400, 'reporter cannot be supplied by the client');
  r = await alice.post('/api/bugs', { project: project._id, title: 'Cart total wrong', severity: 'High', description: 'Total ignores coupons', steps: '1. Add item\n2. Apply coupon' }, { csrf: false });
  assert.equal(r.status, 403, 'CSRF token is required');

  r = await alice.post('/api/bugs', { project: project._id, title: 'Cart total wrong', severity: 'High', description: 'Total ignores coupons', steps: '1. Add item\n2. Apply coupon' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  bug1 = r.body.data;
  assert.equal(bug1.number, 1);
  assert.equal(bug1.status, 'Open');
  assert.equal(bug1.reporter._id, alice.user._id);
  assert.equal(bug1.assignee, null);
  r = await alice.post('/api/bugs', { project: project._id, title: 'Logo blurry on retina' });
  assert.equal(r.body.data.number, 2);
});

test('realtime: workspace members get live events, outsiders do not', async () => {
  aliceStream = await alice.openStream(); streams.push(aliceStream);
  bobStream = await bob.openStream(); streams.push(bobStream);
  carolStream = await carol.openStream(); streams.push(carolStream);

  const r = await alice.post('/api/bugs', { project: project._id, title: 'Payment page crashes', severity: 'Critical', assignee: bob.user._id });
  assert.equal(r.status, 201);
  const ev = await bobStream.waitFor((e) => e.type === 'bug.created');
  assert.equal(ev.data.bug.title, 'Payment page crashes');
  assert.equal(ev.data.bug.assignee._id, bob.user._id);
  assert.equal(ev.data.actor.name, 'Alice Rao');
  assert.equal(ev.data.bug.timeline, undefined, 'live events do not carry the full timeline');
  await aliceStream.waitFor((e) => e.type === 'bug.created');

  await sleep(400);
  assert.equal(carolStream.events.filter((e) => e.type.startsWith('bug.')).length, 0, 'non-members receive nothing');
});

test('any teammate can hand a bug to someone else, and the new owner is notified live', async () => {
  let r = await bob.post(`/api/bugs/${bug1._id}/assign`, { assignee: bob.user._id, note: 'I will take this' });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.assignee.name, 'Bob Mehta');

  // bob (not the reporter) reassigns to alice with a hand-off note
  r = await bob.post(`/api/bugs/${bug1._id}/assign`, { assignee: alice.user._id, note: 'Needs the payments expertise' });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.assignee.name, 'Alice Rao');
  const last = r.body.data.timeline.at(-1);
  assert.equal(last.type, 'assigned');
  assert.match(last.message, /Alice Rao: Needs the payments expertise/);
  assert.equal(last.user.name, 'Bob Mehta');

  const ev = await aliceStream.waitFor((e) => e.type === 'bug.assigned' && e.data.bug.assignee?._id === alice.user._id);
  assert.equal(ev.data.actor.name, 'Bob Mehta');
  assert.equal(ev.data.previousAssignee, bob.user._id);

  assert.equal((await bob.post(`/api/bugs/${bug1._id}/assign`, { assignee: alice.user._id })).status, 400, 'same assignee');
  assert.equal((await bob.post(`/api/bugs/${bug1._id}/assign`, { assignee: carol.user._id })).status, 400, 'non-member');
  r = await bob.post(`/api/bugs/${bug1._id}/assign`, { assignee: null });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.assignee, null);
  await bob.post(`/api/bugs/${bug1._id}/assign`, { assignee: alice.user._id });
});

test('status changes, comments, filters and summary', async () => {
  let r = await alice.patch(`/api/bugs/${bug1._id}`, { status: 'In Progress' });
  assert.equal(r.status, 200);
  await bobStream.waitFor((e) => e.type === 'bug.updated' && e.data.change === 'status' && e.data.bug.status === 'In Progress');

  r = await bob.post(`/api/bugs/${bug1._id}/comments`, { message: 'Reproduced on staging' });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.timeline.at(-1).message, 'Reproduced on staging');
  assert.equal((await bob.post(`/api/bugs/${bug1._id}/comments`, { message: '' })).status, 400);

  r = await alice.patch(`/api/bugs/${bug1._id}`, { status: 'Resolved' });
  assert.ok(r.body.data.resolvedAt);
  r = await alice.patch(`/api/bugs/${bug1._id}`, { status: 'Open' });
  assert.equal(r.body.data.resolvedAt, null, 'reopening clears resolvedAt');

  r = await alice.get(`/api/bugs?workspace=${alice.ws}&severity=Critical`);
  assert.equal(r.body.data.length, 1);
  r = await bob.get(`/api/bugs?workspace=${alice.ws}&assignee=me&active=true`);
  assert.equal(r.body.data.length, 1);
  assert.equal(r.body.data[0].title, 'Payment page crashes');
  r = await alice.get(`/api/bugs?workspace=${alice.ws}&assignee=unassigned`);
  assert.equal(r.body.data.length, 1);
  r = await alice.get(`/api/bugs?workspace=${alice.ws}&search=cart`);
  assert.equal(r.body.data.length, 1);
  assert.equal(r.body.data[0].timeline, undefined);
  r = await alice.get(`/api/bugs?workspace=${alice.ws}&status[$ne]=Open`);
  assert.equal(r.status, 400);

  r = await alice.get(`/api/bugs/summary?workspace=${alice.ws}`);
  assert.deepEqual(r.body.data, { open: 3, critical: 1, assignedToMe: 1, unassigned: 1 });
  r = await bob.get(`/api/bugs/summary?workspace=${alice.ws}`);
  assert.equal(r.body.data.assignedToMe, 1);
});

test('authorization: outsiders cannot read or change bugs', async () => {
  for (const [m, p, b] of [
    ['get', `/api/bugs/${bug1._id}`],
    ['patch', `/api/bugs/${bug1._id}`, { status: 'Closed' }],
    ['post', `/api/bugs/${bug1._id}/assign`, { assignee: carol.user._id }],
    ['post', `/api/bugs/${bug1._id}/comments`, { message: 'hi' }],
    ['del', `/api/bugs/${bug1._id}`],
    ['get', `/api/bugs?workspace=${alice.ws}`],
    ['get', `/api/bugs/summary?workspace=${alice.ws}`],
  ]) {
    const r = await carol[m](p, b);
    assert.equal(r.status, 404, `${m} ${p} should be hidden, got ${r.status}`);
  }
  let r = await carol.post('/api/bugs', { project: project._id, title: 'Sneaky bug' });
  assert.equal(r.status, 404);
  assert.equal((await carol.get('/api/bugs')).body.data.length, 0);
  assert.equal((await bob.del(`/api/bugs/${bug1._id}`)).status, 403, 'only reporter or admin can delete');
});

test('removing a member stops their live events and unassigns their bugs', async () => {
  let r = await alice.del(`/api/workspaces/${alice.ws}/members/${bob.user._id}`);
  assert.equal(r.status, 200);
  const before = bobStream.events.length;
  await alice.post('/api/bugs', { project: project._id, title: 'Secret after removal' });
  await aliceStream.waitFor((e) => e.type === 'bug.created' && e.data.bug.title === 'Secret after removal');
  await sleep(400);
  assert.equal(bobStream.events.length, before, 'removed member receives no further events');

  r = await alice.get(`/api/bugs?workspace=${alice.ws}&assignee=${bob.user._id}`);
  assert.equal(r.body.data.length, 0, 'their bugs are unassigned');
  assert.equal((await bob.get(`/api/bugs/${bug1._id}`)).status, 404);
});

test('delete a bug: reporter can, and members are told live', async () => {
  await alice.post(`/api/workspaces/${alice.ws}/members`, { email: 'carol@bugs.test' });
  const r = await alice.del(`/api/bugs/${bug1._id}`);
  assert.equal(r.status, 200);
  // carol joined while connected, so her already-open stream is subscribed to the workspace
  const ev = await carolStream.waitFor((e) => e.type === 'bug.deleted');
  assert.equal(ev.data.bugId, bug1._id);
  assert.equal((await alice.get(`/api/bugs/${bug1._id}`)).status, 404);
});
