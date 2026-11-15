/**
 * Local demo data:  npm run seed
 * Creates three demo accounts (password: Demo1234) and a sample workspace.
 * Refuses to run in production.
 */
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import User from '../models/User.js';
import Workspace from '../models/Workspace.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import Activity from '../models/Activity.js';
import Bug from '../models/Bug.js';
import Message from '../models/Message.js';
import Thread from '../models/Thread.js';
import ReadState from '../models/ReadState.js';
import { dmKey } from '../services/chat.js';

if (env.isProd) {
  console.error('Seeding is disabled in production.');
  process.exit(1);
}

const day = (offset) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return new Date(d.toISOString().slice(0, 10) + 'T00:00:00Z');
};

await connectDB();
const emails = ['demo@taskora.app', 'maya@taskora.app', 'dev@taskora.app'];
const old = await User.find({ email: { $in: emails } }).select('_id');
const ws = await Workspace.find({ owner: { $in: old.map((u) => u._id) } }).select('_id');
await Promise.all([
  Task.deleteMany({ workspace: { $in: ws.map((w) => w._id) } }),
  Bug.deleteMany({ workspace: { $in: ws.map((w) => w._id) } }),
  Message.deleteMany({ workspace: { $in: ws.map((w) => w._id) } }),
  Thread.deleteMany({ workspace: { $in: ws.map((w) => w._id) } }),
  ReadState.deleteMany({ workspace: { $in: ws.map((w) => w._id) } }),
  Project.deleteMany({ workspace: { $in: ws.map((w) => w._id) } }),
  Activity.deleteMany({ workspace: { $in: ws.map((w) => w._id) } }),
  Workspace.deleteMany({ _id: { $in: ws.map((w) => w._id) } }),
  User.deleteMany({ email: { $in: emails } }),
]);

const passwordHash = await bcrypt.hash('Demo1234', 12);
const [demo, maya, dev] = await User.create([
  { name: 'Aarav Sen', email: emails[0], passwordHash, avatarColor: '#6D4AFF', profile: { jobTitle: 'Product Lead' } },
  { name: 'Maya Das', email: emails[1], passwordHash, avatarColor: '#E0527A', profile: { jobTitle: 'Designer' } },
  { name: 'Dev Roy', email: emails[2], passwordHash, avatarColor: '#0EA5A4', profile: { jobTitle: 'Engineer' } },
]);

const workspace = await Workspace.create({
  name: 'Northwind Studio',
  owner: demo._id,
  members: [
    { user: demo._id, role: 'owner' },
    { user: maya._id, role: 'member' },
    { user: dev._id, role: 'member' },
  ],
});

const [site, app, launch] = await Project.create([
  { name: 'Website relaunch', description: 'New marketing site with refreshed brand and pricing pages.', workspace: workspace._id, owner: demo._id, startDate: day(-20), deadline: day(25), status: 'In Progress', priority: 'High' },
  { name: 'Mobile app v2', description: 'Offline mode, push reminders and a redesigned onboarding.', workspace: workspace._id, owner: demo._id, startDate: day(-5), deadline: day(60), status: 'Planning', priority: 'Medium' },
  { name: 'Q4 launch campaign', description: 'Email, social and partner outreach for the autumn release.', workspace: workspace._id, owner: maya._id, startDate: day(-40), deadline: day(-2), status: 'Completed', priority: 'Urgent' },
]);

const mk = (project, creator, title, status, priority, due, assignee, labels = []) =>
  ({ project: project._id, workspace: workspace._id, creator: creator._id, title, status, priority, dueDate: due, assignee: assignee?._id ?? null, labels });

await Task.create([
  mk(site, demo, 'Audit existing pages', 'Completed', 'Medium', day(-12), demo, ['research']),
  mk(site, demo, 'Write homepage copy', 'Completed', 'High', day(-6), maya, ['content']),
  mk(site, maya, 'Design pricing page', 'In Review', 'High', day(1), maya, ['design']),
  mk(site, demo, 'Build responsive navigation', 'In Progress', 'Medium', day(3), dev, ['frontend']),
  mk(site, demo, 'Set up analytics events', 'To Do', 'Low', day(9), dev, ['tracking']),
  mk(site, demo, 'Fix broken redirects', 'In Progress', 'Urgent', day(-1), demo, ['seo']),
  mk(site, demo, 'Final accessibility pass', 'To Do', 'High', day(20), null, ['qa']),
  mk(app, demo, 'Define offline sync rules', 'In Progress', 'High', day(6), dev, ['architecture']),
  mk(app, demo, 'Onboarding flow wireframes', 'To Do', 'Medium', day(12), maya, ['design']),
  mk(app, demo, 'Choose push provider', 'To Do', 'Low', day(15), demo),
  mk(launch, maya, 'Email sequence', 'Completed', 'High', day(-15), maya),
  mk(launch, maya, 'Partner press kit', 'Completed', 'Medium', day(-9), demo),
]);

const mkBug = (number, title, severity, status, reporter, assignee, description, steps, project = site) => ({
  number, title, severity, status, description, steps, project: project._id, workspace: workspace._id, reporter: reporter._id, assignee: assignee?._id ?? null,
  timeline: [{ user: reporter._id, type: 'reported', message: 'reported this bug' }, ...(assignee ? [{ user: reporter._id, type: 'assigned', message: `assigned this bug to ${assignee.name}` }] : [])],
});
await Bug.create([
  mkBug(1, 'Pricing page cards overlap on tablets', 'High', 'In Progress', maya, dev, 'Between 768 and 900px the three pricing cards overlap.', '1. Open /pricing\n2. Resize to 820px wide'),
  mkBug(2, 'Contact form accepts empty email', 'Medium', 'Open', dev, null, 'Submitting without an email still shows the success message.', '1. Open /contact\n2. Leave email blank\n3. Submit'),
  mkBug(3, 'Offline sync drops the last edit', 'Critical', 'Open', demo, maya, 'Edits made right before going offline are lost.', '1. Edit a note\n2. Turn on airplane mode immediately', app),
]);
await Workspace.updateOne({ _id: workspace._id }, { bugCounter: 3 });

// Conversations: General plus a couple of direct messages
const ago = (min) => new Date(Date.now() - min * 60000);
const chat = [
  ['general', maya, 'Morning team! Pricing page mockups are ready for review.', 190],
  ['general', demo, 'Great, thanks Maya. Dev, can you start on the responsive nav today?', 185],
  ['general', dev, 'On it. I will ping you when there is a preview link.', 170],
  ['general', maya, 'Reminder: launch checklist is due Friday. Details at https://example.com/launch-checklist', 40],
  [dmKey(demo._id, maya._id), maya, 'Do you have 10 minutes to look at the hero section?', 25],
  [dmKey(demo._id, maya._id), demo, 'Sure, give me a few minutes to finish this review.', 22],
  [dmKey(demo._id, maya._id), maya, 'No rush. I will leave comments on the Figma file.', 20],
  [dmKey(demo._id, dev._id), dev, 'Staging is back up. The redirect fix is deployed.', 8],
];
const docs = await Message.create(chat.map(([thread, sender, body, min]) => ({ workspace: workspace._id, thread, sender: sender._id, body, createdAt: ago(min) })));
const lastBy = new Map();
for (const m of docs) lastBy.set(m.thread, m);
for (const [key, m] of lastBy) {
  await Thread.create({ workspace: workspace._id, key, type: key === 'general' ? 'channel' : 'dm', participants: key === 'general' ? [] : key.split(':').slice(1),
    lastMessageAt: m.createdAt, lastMessage: { sender: m.sender, preview: m.body.slice(0, 120) } });
}
// Aarav has read General but not the newest direct messages
await ReadState.create([
  { user: demo._id, workspace: workspace._id, thread: 'general', lastReadAt: new Date() },
  { user: demo._id, workspace: workspace._id, thread: dmKey(demo._id, maya._id), lastReadAt: ago(21) },
  { user: demo._id, workspace: workspace._id, thread: dmKey(demo._id, dev._id), lastReadAt: ago(30) },
]);

const t = (offset) => new Date(Date.now() + offset * 3600000);
await Activity.insertMany([
  { workspace: workspace._id, user: demo._id, action: 'created project "Website relaunch"', entityType: 'project', project: site._id, createdAt: t(-96) },
  { workspace: workspace._id, user: maya._id, action: 'moved "Design pricing page" from In Progress to In Review', entityType: 'task', project: site._id, createdAt: t(-5) },
  { workspace: workspace._id, user: dev._id, action: 'moved "Build responsive navigation" from To Do to In Progress', entityType: 'task', project: site._id, createdAt: t(-3) },
  { workspace: workspace._id, user: demo._id, action: 'created project "Mobile app v2"', entityType: 'project', project: app._id, createdAt: t(-2) },
]);

console.log('Seeded. Sign in with demo@taskora.app / Demo1234');
await disconnectDB();
