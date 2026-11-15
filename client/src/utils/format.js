export const initials = (name = '') =>
  name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || '?';

const PALETTE = ['#6D4AFF', '#2F7DF6', '#0EA5A4', '#E0527A', '#E8890C', '#1FA971'];
export function colorFromId(id = '') {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
