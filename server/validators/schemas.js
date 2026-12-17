import { z } from 'zod';
import { PROJECT_STATUSES, TASK_STATUSES, PRIORITIES } from '../models/constants.js';
import { toDateOnly } from '../utils/helpers.js';

// Strips control characters and surrounding whitespace.
const clean = (s) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
const text = (min, max, label = 'This field') =>
  z
    .string({ required_error: `${label} is required.`, invalid_type_error: `${label} must be text.` })
    .transform(clean)
    .pipe(
      z
        .string()
        .min(min, min === 1 ? `${label} is required.` : `${label} must be at least ${min} characters.`)
        .max(max, `${label} must be ${max} characters or fewer.`)
    );
const optionalText = (max, label) =>
  z
    .string({ invalid_type_error: `${label} must be text.` })
    .transform(clean)
    .pipe(z.string().max(max, `${label} must be ${max} characters or fewer.`));

export const objectId = z.string({ required_error: 'An id is required.' }).regex(/^[a-f\d]{24}$/i, 'Invalid id.');
const nullableId = z
  .union([objectId, z.literal(''), z.null()])
  .transform((v) => (v ? v : null));

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD.')
  .refine((s) => {
    const d = toDateOnly(s);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, 'Enter a valid date.');
const optionalDate = z
  .union([dateOnly, z.literal(''), z.null()])
  .transform((v) => (v ? toDateOnly(v) : null));

const boolish = z.union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')]);

const emailField = z
  .string({ required_error: 'Email is required.' })
  .transform((s) => s.trim().toLowerCase())
  .pipe(z.string().email('Enter a valid email address.').max(254));

export const passwordField = z
  .string({ required_error: 'Password is required.' })
  .min(8, 'Password must be at least 8 characters.')
  .max(72, 'Password must be 72 characters or fewer.')
  .regex(/[A-Za-z]/, 'Password must include at least one letter.')
  .regex(/\d/, 'Password must include at least one number.');

export const idParam = z.object({ id: objectId });

/* ------------------------------ auth ------------------------------ */
export const registerBody = z
  .object({ name: text(2, 60, 'Name'), email: emailField, password: passwordField })
  .strict();

export const loginBody = z
  .object({ email: emailField, password: z.string({ required_error: 'Password is required.' }).min(1, 'Password is required.').max(200) })
  .strict();

export const forgotPasswordBody = z.object({ email: emailField }).strict();
export const resetPasswordBody = z
  .object({
    token: z.string().regex(/^[a-f\d]{64}$/i, 'This reset link is invalid or has expired.'),
    password: passwordField,
    confirmPassword: passwordField,
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const profileBody = z
  .object({
    name: text(2, 60, 'Name').optional(),
    profile: z
      .object({
        jobTitle: optionalText(80, 'Job title').optional(),
        bio: optionalText(400, 'Bio').optional(),
        location: optionalText(80, 'Location').optional(),
      })
      .strict()
      .optional(),
    preferences: z
      .object({
        theme: z.enum(['light', 'dark', 'system']).optional(),
        notifications: z
          .object({
            assignments: z.boolean().optional(),
            deadlines: z.boolean().optional(),
            weeklyDigest: z.boolean().optional(),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const changePasswordBody = z
  .object({
    currentPassword: z.string({ required_error: 'Enter your current password.' }).min(1, 'Enter your current password.').max(200),
    newPassword: passwordField,
  })
  .strict();

/* ---------------------------- workspaces --------------------------- */
export const workspaceBody = z.object({ name: text(2, 60, 'Workspace name') }).strict();
export const workspaceUpdateBody = workspaceBody;
export const addMemberBody = z
  .object({ email: emailField, role: z.enum(['admin', 'member']).default('member') })
  .strict();
export const memberParams = z.object({ id: objectId, userId: objectId });

/* ----------------------------- projects ---------------------------- */
export const projectCreateBody = z
  .object({
    workspace: objectId,
    name: text(2, 80, 'Project name'),
    description: optionalText(2000, 'Description').default(''),
    startDate: optionalDate.default(null),
    deadline: optionalDate.default(null),
    status: z.enum(PROJECT_STATUSES).default('Planning'),
    priority: z.enum(PRIORITIES).default('Medium'),
  })
  .strict()
  .refine((d) => !d.startDate || !d.deadline || d.deadline >= d.startDate, {
    message: 'The deadline cannot be before the start date.',
    path: ['deadline'],
  });

export const projectUpdateBody = z
  .object({
    name: text(2, 80, 'Project name').optional(),
    description: optionalText(2000, 'Description').optional(),
    startDate: optionalDate.optional(),
    deadline: optionalDate.optional(),
    status: z.enum(PROJECT_STATUSES).optional(),
    priority: z.enum(PRIORITIES).optional(),
  })
  .strict()
  .refine((d) => !d.startDate || !d.deadline || d.deadline >= d.startDate, {
    message: 'The deadline cannot be before the start date.',
    path: ['deadline'],
  });

const page = z.coerce.number().int().min(1).default(1);
const limit = (max, def) => z.coerce.number().int().min(1).max(max).default(def);
const todayParam = dateOnly.optional();

export const projectListQuery = z.object({
  workspace: objectId.optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  search: optionalText(100, 'Search').optional(),
  sort: z.enum(['-updatedAt', 'name', '-createdAt', 'deadline', '-deadline']).default('-updatedAt'),
  page,
  limit: limit(100, 12),
});

export const projectInvitationBody = z
  .object({
    email: emailField,
    role: z.enum(['admin', 'member']).default('member'),
  })
  .strict();

export const invitationTokenParam = z.object({
  token: z.string().regex(/^[a-f\d]{64}$/i, 'This invitation is invalid or has expired.'),
});

/* ------------------------------ tasks ------------------------------ */
const labels = z
  .array(text(1, 24, 'Label'))
  .max(10, 'Use 10 labels or fewer.')
  .transform((arr) => [...new Set(arr)]);
const subtasks = z
  .array(z.object({ title: text(1, 140, 'Subtask'), done: z.boolean().default(false) }).strict())
  .max(30, 'Use 30 subtasks or fewer.');

export const taskCreateBody = z
  .object({
    project: objectId,
    title: text(1, 140, 'Task title'),
    description: optionalText(4000, 'Description').default(''),
    assignee: nullableId.default(null),
    status: z.enum(TASK_STATUSES).default('To Do'),
    priority: z.enum(PRIORITIES).default('Medium'),
    dueDate: optionalDate.default(null),
    labels: labels.default([]),
    subtasks: subtasks.default([]),
  })
  .strict();

export const taskUpdateBody = z
  .object({
    title: text(1, 140, 'Task title').optional(),
    description: optionalText(4000, 'Description').optional(),
    assignee: nullableId.optional(),
    status: z.enum(TASK_STATUSES).optional(),
    priority: z.enum(PRIORITIES).optional(),
    dueDate: optionalDate.optional(),
    labels: labels.optional(),
    subtasks: subtasks.optional(),
  })
  .strict();

export const taskListQuery = z.object({
  workspace: objectId.optional(),
  project: objectId.optional(),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  assignee: z.union([objectId, z.enum(['me', 'unassigned'])]).optional(),
  search: optionalText(100, 'Search').optional(),
  overdue: boolish.optional(),
  dueFrom: dateOnly.optional(),
  dueTo: dateOnly.optional(),
  today: todayParam,
  sort: z.enum(['dueDate', '-dueDate', 'createdAt', '-createdAt']).default('-createdAt'),
  page,
  limit: limit(200, 20),
});

/* ---------------------------- dashboard ---------------------------- */
export const statsQuery = z.object({ workspace: objectId.optional(), today: todayParam });
export const activityQuery = z.object({
  workspace: objectId.optional(),
  project: objectId.optional(),
  limit: limit(50, 10),
});
export const deadlinesQuery = z.object({
  workspace: objectId.optional(),
  today: todayParam,
  days: z.coerce.number().int().min(1).max(90).default(14),
});

/* ------------------------------- bugs ------------------------------- */
import { BUG_SEVERITIES, BUG_STATUSES } from '../models/constants.js';

export const bugCreateBody = z
  .object({
    project: objectId,
    title: text(3, 140, 'Bug title'),
    description: optionalText(4000, 'Description').default(''),
    steps: optionalText(4000, 'Steps to reproduce').default(''),
    severity: z.enum(BUG_SEVERITIES).default('Medium'),
    assignee: nullableId.default(null),
  })
  .strict();

export const bugUpdateBody = z
  .object({
    title: text(3, 140, 'Bug title').optional(),
    description: optionalText(4000, 'Description').optional(),
    steps: optionalText(4000, 'Steps to reproduce').optional(),
    severity: z.enum(BUG_SEVERITIES).optional(),
    status: z.enum(BUG_STATUSES).optional(),
  })
  .strict();

export const bugAssignBody = z
  .object({ assignee: nullableId, note: optionalText(500, 'Note').default('') })
  .strict();

export const bugCommentBody = z.object({ message: text(1, 1000, 'Comment') }).strict();

export const bugListQuery = z.object({
  workspace: objectId.optional(),
  project: objectId.optional(),
  status: z.enum(BUG_STATUSES).optional(),
  severity: z.enum(BUG_SEVERITIES).optional(),
  assignee: z.union([objectId, z.enum(['me', 'unassigned'])]).optional(),
  active: boolish.optional(),
  search: optionalText(100, 'Search').optional(),
  sort: z.enum(['-updatedAt', '-createdAt', 'createdAt']).default('-updatedAt'),
  page,
  limit: limit(100, 25),
});

export const bugSummaryQuery = z.object({ workspace: objectId.optional() });

/* ------------------------------- chat ------------------------------- */
const threadKey = z.string().regex(/^(general|dm:[a-f\d]{24}:[a-f\d]{24})$/i, 'Invalid conversation.');
const isoDate = z.string().datetime({ message: 'Invalid date.' }).transform((s) => new Date(s));

export const chatThreadsQuery = z.object({ workspace: objectId });
export const chatMessagesQuery = z.object({ workspace: objectId, thread: threadKey, before: isoDate.optional(), limit: limit(100, 30) });
export const chatSendBody = z
  .object({
    workspace: objectId,
    thread: threadKey,
    body: text(1, 2000, 'Message'),
    clientId: z.string().max(40).regex(/^[\w-]+$/).optional(),
  })
  .strict();
export const chatThreadBody = z.object({ workspace: objectId, thread: threadKey }).strict();
