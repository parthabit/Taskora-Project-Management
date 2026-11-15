import { Search, X } from 'lucide-react';
import { TASK_STATUSES, PRIORITIES } from '../utils/constants.js';

export const EMPTY_FILTERS = { search: '', project: '', status: '', priority: '', assignee: '', sort: '-createdAt', overdue: false };

export default function TaskFilters({ filters, onChange, projects = [], members = [], hideProject = false }) {
  const set = (k, v) => onChange({ ...filters, [k]: v });
  const active = Object.keys(EMPTY_FILTERS).some((k) => (k === 'sort' ? false : filters[k] !== EMPTY_FILTERS[k]));
  return (
    <div className="filters">
      <div className="search grow" style={{ minWidth: 200 }}>
        <Search size={16} />
        <input className="input" type="search" placeholder="Search tasks by title" aria-label="Search tasks" value={filters.search} onChange={(e) => set('search', e.target.value)} />
      </div>
      {!hideProject && (
        <select className="select" aria-label="Filter by project" value={filters.project} onChange={(e) => set('project', e.target.value)}>
          <option value="">All projects</option>
          {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
        </select>
      )}
      <select className="select" aria-label="Filter by status" value={filters.status} onChange={(e) => set('status', e.target.value)}>
        <option value="">All statuses</option>{TASK_STATUSES.map((s) => <option key={s}>{s}</option>)}
      </select>
      <select className="select" aria-label="Filter by priority" value={filters.priority} onChange={(e) => set('priority', e.target.value)}>
        <option value="">All priorities</option>{PRIORITIES.map((s) => <option key={s}>{s}</option>)}
      </select>
      <select className="select" aria-label="Filter by assignee" value={filters.assignee} onChange={(e) => set('assignee', e.target.value)}>
        <option value="">Anyone</option><option value="me">Assigned to me</option><option value="unassigned">Unassigned</option>
        {members.map((m) => <option key={m.user._id} value={m.user._id}>{m.user.name}</option>)}
      </select>
      <select className="select" aria-label="Sort tasks" value={filters.sort} onChange={(e) => set('sort', e.target.value)}>
        <option value="-createdAt">Newest first</option><option value="createdAt">Oldest first</option>
        <option value="dueDate">Deadline: soonest</option><option value="-dueDate">Deadline: latest</option>
      </select>
      <label className={`toggle-chip ${filters.overdue ? 'on' : ''}`}>
        <input type="checkbox" checked={filters.overdue} onChange={(e) => set('overdue', e.target.checked)} /> Overdue only
      </label>
      {active && <button className="btn btn-ghost btn-sm" onClick={() => onChange({ ...EMPTY_FILTERS, sort: filters.sort })}><X size={14} /> Clear filters</button>}
    </div>
  );
}
