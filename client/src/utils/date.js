// Due dates are calendar dates. The API returns them as UTC-midnight ISO strings,
// so we always read the YYYY-MM-DD part and never let the viewer's timezone shift the day.
const pad = (n) => String(n).padStart(2, '0');

export const toDateInput = (iso) => (iso ? String(iso).slice(0, 10) : '');
export const localDateStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = () => localDateStr(new Date());

const utcDate = (str) => new Date(`${str}T00:00:00Z`);

export function formatDate(iso, opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!iso) return '';
  return utcDate(toDateInput(iso)).toLocaleDateString(undefined, { ...opts, timeZone: 'UTC' });
}

export const daysFromToday = (iso) => Math.round((utcDate(toDateInput(iso)) - utcDate(todayStr())) / 86400000);

export const isOverdue = (item) =>
  Boolean(item?.dueDate) && item.status !== 'Completed' && toDateInput(item.dueDate) < todayStr();

export function dueLabel(iso, status) {
  if (!iso) return 'No due date';
  const d = daysFromToday(iso);
  if (status === 'Completed') return formatDate(iso, { day: 'numeric', month: 'short' });
  if (d < -1) return `${-d} days overdue`;
  if (d === -1) return '1 day overdue';
  if (d === 0) return 'Due today';
  if (d === 1) return 'Due tomorrow';
  if (d < 7) return `Due in ${d} days`;
  return formatDate(iso, { day: 'numeric', month: 'short' });
}

export function relativeTime(iso) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 7 * 86400) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** 6-week grid (Sunday first) for a month; returns date strings. */
export function monthGrid(year, month) {
  const first = new Date(Date.UTC(year, month, 1));
  const start = new Date(first);
  start.setUTCDate(1 - first.getUTCDay());
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
}

export const monthTitle = (year, month) =>
  new Date(Date.UTC(year, month, 1)).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
