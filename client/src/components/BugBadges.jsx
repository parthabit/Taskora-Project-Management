import { SEVERITY_COLORS, BUG_STATUS_COLORS } from '../utils/constants.js';

export const SeverityBadge = ({ severity }) => (
  <span className="badge" style={{ '--c': SEVERITY_COLORS[severity] || '#64748B' }}>{severity}</span>
);
export const BugStatusBadge = ({ status }) => (
  <span className="badge badge-plain" style={{ '--c': BUG_STATUS_COLORS[status] || '#64748B' }}>{status}</span>
);
