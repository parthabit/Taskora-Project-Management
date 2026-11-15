import crypto from 'node:crypto';

export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const FAR_FUTURE = new Date('9999-12-31T00:00:00Z');

/** Date-only helpers. Due dates are calendar dates, stored as UTC midnight. */
export const toDateOnly = (str) => new Date(`${str}T00:00:00Z`);
export const dateKey = (d) => d.toISOString().slice(0, 10);
export const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
export const todayUTC = () => toDateOnly(new Date().toISOString().slice(0, 10));

const AVATAR_COLORS = ['#6D4AFF', '#2F7DF6', '#0EA5A4', '#E0527A', '#E8890C', '#1FA971', '#8B5CF6', '#3B82F6'];
export const pickAvatarColor = () => AVATAR_COLORS[crypto.randomInt(AVATAR_COLORS.length)];

export function timingSafeEqualStr(a = '', b = '') {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

export function paginate({ page = 1, limit = 20 }) {
  return { skip: (page - 1) * limit, limit, page };
}

export function pageMeta(total, { page, limit }) {
  return { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}
