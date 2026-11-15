import { Avatar, PriorityBadge, EmptyState } from './ui.jsx';
import { ListChecks } from 'lucide-react';
import { TASK_STATUSES, STATUS_COLORS } from '../utils/constants.js';
import { dueLabel, isOverdue } from '../utils/date.js';

export default function TaskTable({ tasks, onOpen, onStatus, showProject = true, empty }) {
  if (!tasks.length) return empty || <EmptyState icon={ListChecks} title="No tasks here yet">Tasks you create will show up in this list.</EmptyState>;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Task</th>{showProject && <th>Project</th>}<th>Status</th><th>Priority</th><th>Assignee</th><th>Due</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((t) => {
            const overdue = isOverdue(t);
            return (
              <tr key={t._id}>
                <td style={{ minWidth: 220 }}>
                  <button className="link-btn" onClick={() => onOpen(t)}>{t.title}</button>
                  {t.labels?.length > 0 && <div className="row" style={{ gap: 6, marginTop: 4, flexWrap: 'wrap' }}>{t.labels.map((l) => <span className="chip" key={l}>{l}</span>)}</div>}
                </td>
                {showProject && <td className="muted">{t.project?.name}</td>}
                <td>
                  <select className="select status-select" style={{ '--c': STATUS_COLORS[t.status] }} aria-label={`Status of ${t.title}`} value={t.status} onChange={(e) => onStatus(t, e.target.value)}>
                    {TASK_STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </td>
                <td><PriorityBadge priority={t.priority} /></td>
                <td>
                  {t.assignee ? <div className="row" style={{ gap: 8 }}><Avatar user={t.assignee} size={24} /><span className="small">{t.assignee.name}</span></div> : <span className="faint small">Unassigned</span>}
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {overdue ? <span className="badge badge-flag badge-plain">{dueLabel(t.dueDate, t.status)}</span> : <span className="small muted">{dueLabel(t.dueDate, t.status)}</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
