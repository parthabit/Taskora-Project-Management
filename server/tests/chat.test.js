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
const dm = (a, b) => `dm:${[a, b].sort().join(':')}`;

const signup = async (name, email) => {
  const c = new Client(base);
  const r = await c.post('/api/auth/register', { name, email, password: pw });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  c.user = r.body.data.user;
  c.ws = (await c.get('/api/workspaces')).body.data[0]._id;
  return c;
};
const chatEvents = (s, type = 'chat.message') => s.events.filter((e) => e.type === type);

let alice, bob, carol, dave, erin, aS, bS, cS, dS, W;

before(async () => {
  await connectDB();
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;

  alice = await signup('Alice Rao', 'alice@chat.test');
  bob = await signup('Bob Mehta', 'bob@chat.test');
  carol = await signup('Carol Das', 'carol@chat.test');
  dave = await signup('Dave Outsider', 'dave@chat.test');
  erin = await signup('Erin Paul', 'erin@chat.test');
  W = alice.ws;
  for (const e of ['bob', 'carol', 'erin']) assert.equal((await alice.post(`/api/workspaces/${W}/members`, { email: `${e}@chat.test` })).status, 201);

  aS = await alice.openStream(); bS = await bob.openStream(); cS = await carol.openStream(); dS = await dave.openStream();
  streams.push(aS, bS, cS, dS);
});
after(async () => {
  streams.forEach((s) => s.close());
  server.closeAllConnections?.();
  await new Promise((r) => server.close(r));
  await disconnectDB();
});

test('channel messages reach every member instantly, and nobody outside the workspace', async () => {
  const r = await alice.post('/api/chat/messages', { workspace: W, thread: 'general', body: '  Standup in 5 minutes  ', clientId: 'c-1' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.data.body, 'Standup in 5 minutes');
  assert.equal(r.body.data.sender.name, 'Alice Rao');
  assert.equal(r.body.clientId, 'c-1');

  for (const s of [aS, bS, cS]) {
    const ev = await s.waitFor((e) => e.type === 'chat.message');
    assert.equal(ev.data.message.body, 'Standup in 5 minutes');
    assert.equal(ev.data.clientId, 'c-1');
  }
  await sleep(300);
  assert.equal(chatEvents(dS).length, 0, 'outsiders receive nothing');
});

test('direct messages are private to the two people', async () => {
  const key = dm(alice.user._id, bob.user._id);
  const r = await alice.post('/api/chat/messages', { workspace: W, thread: key, body: 'Can you review my PR?' });
  assert.equal(r.status, 201);
  await bS.waitFor((e) => e.type === 'chat.message' && e.data.message.thread === key);
  await aS.waitFor((e) => e.type === 'chat.message' && e.data.message.thread === key);
  await sleep(300);
  assert.equal(chatEvents(cS).filter((e) => e.data.message.thread === key).length, 0, 'a third member does not see a DM');
  assert.equal(chatEvents(dS).length, 0);

  // a third member cannot read or write into that conversation
  assert.equal((await carol.get(`/api/chat/messages?workspace=${W}&thread=${key}`)).status, 404);
  assert.equal((await carol.post('/api/chat/messages', { workspace: W, thread: key, body: 'sneaky' })).status, 404);
  assert.equal((await carol.post('/api/chat/read', { workspace: W, thread: key })).status, 404);
  assert.equal((await carol.post('/api/chat/typing', { workspace: W, thread: key })).status, 404);
});

test('validation and access rules for conversations', async () => {
  const send = (c, thread, body = 'hi', workspace = W) => c.post('/api/chat/messages', { workspace, thread, body });
  assert.equal((await send(alice, 'general', '   ')).status, 400);
  assert.equal((await send(alice, 'general', 'x'.repeat(2001))).status, 400);
  assert.equal((await send(alice, 'random-room')).status, 400);
  assert.equal((await send(alice, `dm:${alice.user._id}:${alice.user._id}`)).status, 404, 'cannot DM yourself');
  assert.equal((await send(alice, `dm:${[bob.user._id, alice.user._id].sort().reverse().join(':')}`)).status, 404, 'non-canonical key');
  assert.equal((await send(alice, dm(alice.user._id, dave.user._id))).status, 404, 'cannot DM someone outside the workspace');
  assert.equal((await send(dave, 'general')).status, 404, 'outsiders cannot use the channel');
  assert.equal((await alice.post('/api/chat/messages', { workspace: W, thread: 'general', body: 'hi', sender: bob.user._id })).status, 400, 'sender cannot be supplied');
  assert.equal((await alice.post('/api/chat/messages', { workspace: W, thread: 'general', body: 'hi' }, { csrf: false })).status, 403);
  assert.equal((await new Client(base).get(`/api/chat/threads?workspace=${W}`)).status, 401);
  assert.equal((await dave.get(`/api/chat/threads?workspace=${W}`)).status, 404);
});

test('unread counts, marking read, and clearing in other tabs', async () => {
  let r = await bob.get(`/api/chat/threads?workspace=${W}`);
  const byKey = Object.fromEntries(r.body.data.threads.map((t) => [t.key, t]));
  const dmKeyAB = dm(alice.user._id, bob.user._id);
  assert.equal(r.body.data.threads[0].key, 'general', 'General is always first');
  assert.equal(byKey.general.unread, 1);
  assert.equal(byKey[dmKeyAB].unread, 1);
  assert.equal(byKey[dmKeyAB].name, 'Alice Rao');
  assert.equal(byKey[dmKeyAB].lastMessage.preview, 'Can you review my PR?');
  assert.equal(r.body.data.unread, 2);
  assert.equal(r.body.data.threads.length, 4, 'General + every other member (alice, carol, erin)');

  assert.equal((await alice.get(`/api/chat/unread?workspace=${W}`)).body.data.unread, 0, 'your own messages are never unread');

  const before = bS.events.length;
  assert.equal((await bob.post('/api/chat/read', { workspace: W, thread: dmKeyAB })).status, 200);
  await bS.waitFor((e) => e.type === 'chat.read' && e.data.thread === dmKeyAB);
  assert.equal(bS.events.length, before + 1);
  assert.equal((await bob.get(`/api/chat/unread?workspace=${W}`)).body.data.unread, 1);
  await bob.post('/api/chat/read', { workspace: W, thread: 'general' });
  assert.equal((await bob.get(`/api/chat/unread?workspace=${W}`)).body.data.unread, 0);

  await alice.post('/api/chat/messages', { workspace: W, thread: 'general', body: 'Another one' });
  assert.equal((await bob.get(`/api/chat/unread?workspace=${W}`)).body.data.unread, 1);
  assert.equal((await carol.get(`/api/chat/unread?workspace=${W}`)).body.data.unread, 2, 'carol has not read either general message');
});

test('message history is paged, oldest to newest', async () => {
  for (let i = 1; i <= 5; i++) await bob.post('/api/chat/messages', { workspace: W, thread: 'general', body: `history ${i}` });
  let r = await alice.get(`/api/chat/messages?workspace=${W}&thread=general&limit=3`);
  assert.deepEqual(r.body.data.map((m) => m.body), ['history 3', 'history 4', 'history 5']);
  assert.equal(r.body.hasMore, true);
  const before = encodeURIComponent(r.body.data[0].createdAt);
  r = await alice.get(`/api/chat/messages?workspace=${W}&thread=general&limit=3&before=${before}`);
  assert.deepEqual(r.body.data.map((m) => m.body), ['Another one', 'history 1', 'history 2']);
  assert.equal(r.body.hasMore, true);
  assert.equal((await alice.get(`/api/chat/messages?workspace=${W}&thread=general&before=garbage`)).status, 400);
});

test('typing indicators go to the other person only, and are throttled', async () => {
  const key = dm(alice.user._id, bob.user._id);
  const bBefore = chatEvents(bS, 'chat.typing').length;
  assert.equal((await alice.post('/api/chat/typing', { workspace: W, thread: key })).status, 200);
  await alice.post('/api/chat/typing', { workspace: W, thread: key });
  await alice.post('/api/chat/typing', { workspace: W, thread: key });
  const ev = await bS.waitFor((e) => e.type === 'chat.typing' && e.data.thread === key);
  assert.equal(ev.data.user.name, 'Alice Rao');
  await sleep(300);
  assert.equal(chatEvents(bS, 'chat.typing').length - bBefore, 1, 'rapid repeats are collapsed');
  assert.equal(chatEvents(aS, 'chat.typing').length, 0, 'you never see your own typing');
  assert.equal(chatEvents(cS, 'chat.typing').length, 0);
});

test('deleting messages: own messages, and admins in the channel', async () => {
  const sent = await bob.post('/api/chat/messages', { workspace: W, thread: 'general', body: 'oops wrong channel' });
  const id = sent.body.data._id;
  assert.equal((await carol.del(`/api/chat/messages/${id}`)).status, 403, 'members cannot delete each other’s messages');
  assert.equal((await dave.del(`/api/chat/messages/${id}`)).status, 404);

  assert.equal((await bob.del(`/api/chat/messages/${id}`)).status, 200);
  const ev = await cS.waitFor((e) => e.type === 'chat.deleted' && e.data.messageId === id);
  assert.equal(ev.data.thread, 'general');
  let list = await alice.get(`/api/chat/messages?workspace=${W}&thread=general&limit=100`);
  assert.ok(!list.body.data.some((m) => m._id === id));

  const second = await bob.post('/api/chat/messages', { workspace: W, thread: 'general', body: 'owner can moderate this' });
  assert.equal((await alice.del(`/api/chat/messages/${second.body.data._id}`)).status, 200, 'workspace owner can remove channel messages');

  // the conversation preview falls back to the newest remaining message
  const threads = (await alice.get(`/api/chat/threads?workspace=${W}`)).body.data.threads;
  assert.equal(threads.find((t) => t.key === 'general').lastMessage.preview, 'history 5');
});

test('presence: members see who is online, with a short grace period before "offline"', async () => {
  assert.ok(!aS.events.some((e) => e.type === 'presence' && e.data.userId === erin.user._id));
  const eS = await erin.openStream(); streams.push(eS);
  const ready = eS.events.find((e) => e.type === 'ready');
  assert.ok(ready.data.online.includes(alice.user._id) && ready.data.online.includes(bob.user._id), 'ready lists who is already online');

  const on = await aS.waitFor((e) => e.type === 'presence' && e.data.userId === erin.user._id && e.data.online === true);
  assert.ok(on);
  await sleep(300);
  assert.equal(dS.events.filter((e) => e.type === 'presence' && e.data.userId === erin.user._id).length, 0, 'outsiders do not see presence');

  // a second tab does not announce again; closing one tab keeps her online
  const e2 = await erin.openStream(); streams.push(e2);
  e2.close(); await sleep(450);
  assert.equal(aS.events.filter((e) => e.type === 'presence' && e.data.userId === erin.user._id && e.data.online === false).length, 0);

  eS.close();
  await aS.waitFor((e) => e.type === 'presence' && e.data.userId === erin.user._id && e.data.online === false);
});

test('removing a member cuts off chat access and live messages', async () => {
  assert.equal((await alice.del(`/api/workspaces/${W}/members/${carol.user._id}`)).status, 200);
  const before = cS.events.length;
  await alice.post('/api/chat/messages', { workspace: W, thread: 'general', body: 'after carol left' });
  await bS.waitFor((e) => e.type === 'chat.message' && e.data.message.body === 'after carol left');
  await sleep(300);
  assert.equal(cS.events.filter((e) => e.type === 'chat.message' && e.data.message.body === 'after carol left').length, 0);
  assert.equal(cS.events.length, before);
  assert.equal((await carol.get(`/api/chat/messages?workspace=${W}&thread=general`)).status, 404);
  const threads = (await bob.get(`/api/chat/threads?workspace=${W}`)).body.data.threads;
  assert.ok(!threads.some((t) => t.name === 'Carol Das'), 'removed members disappear from the list');
});
