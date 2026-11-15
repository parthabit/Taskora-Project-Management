import { Activity } from 'lucide-react';
import { Avatar, EmptyState } from './ui.jsx';
import { relativeTime } from '../utils/date.js';

export default function ActivityFeed({ items, compact = false }) {
  if (!items?.length) return <EmptyState icon={Activity} title="No activity yet">Updates to projects and tasks will appear here.</EmptyState>;
  return (
    <ul className="feed">
      {items.map((a) => (
        <li key={a._id}>
          <Avatar user={a.user} size={compact ? 26 : 30} />
          <div className="grow">
            <div className="small"><strong>{a.user?.name || 'Someone'}</strong> {a.action}</div>
            <div className="faint small">{relativeTime(a.createdAt)}{a.project?.name && !compact ? ` · ${a.project.name}` : ''}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}
