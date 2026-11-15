import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, FolderKanban, Plus, Search, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { projectService } from '../services/index.js';
import { Avatar, EmptyState, ErrorState, Pagination, PriorityBadge, ProgressBar, Skeleton, StatusBadge } from '../components/ui.jsx';
import ProjectForm from '../components/ProjectForm.jsx';
import { PROJECT_STATUSES, PRIORITIES } from '../utils/constants.js';
import { formatDate, daysFromToday, toDateInput } from '../utils/date.js';
import { plural } from '../utils/format.js';

function ProjectCard({ p }) {
  const late = p.deadline && p.status !== 'Completed' && daysFromToday(p.deadline) < 0;
  return (
    <Link to={`/projects/${p._id}`} className="card project-card">
      <div className="row-between" style={{ alignItems: 'flex-start' }}>
        <h3 className="truncate">{p.name}</h3>
        <StatusBadge status={p.status} />
      </div>
      <p className="muted small clamp-2">{p.description || 'No description yet.'}</p>
      <div>
        <div className="row-between small" style={{ marginBottom: 6 }}>
          <span className="muted">{p.progress.completed}/{plural(p.progress.total, 'task')} done</span><strong>{p.progress.percent}%</strong>
        </div>
        <ProgressBar value={p.progress.percent} label={`${p.name} progress`} />
      </div>
      <div className="row-between">
        <div className="row" style={{ gap: 8 }}>
          <PriorityBadge priority={p.priority} />
          <span className={`small row ${late ? 'danger' : 'muted'}`} style={{ gap: 5 }}><CalendarDays size={14} /> {p.deadline ? formatDate(p.deadline, { day: 'numeric', month: 'short' }) : 'No deadline'}</span>
        </div>
        <Avatar user={p.owner} size={26} title={`Owner: ${p.owner?.name}`} />
      </div>
    </Link>
  );
}

export default function Projects() {
  const { currentId } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState({ search: '', status: '', priority: '', sort: '-updatedAt' });
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(params.get('new') === '1');
  const search = useDebounce(filters.search);

  useEffect(() => { if (params.get('new')) { params.delete('new'); setParams(params, { replace: true }); } }, []); // eslint-disable-line
  useEffect(() => setPage(1), [search, filters.status, filters.priority, filters.sort, currentId]);

  const { data, loading, error, reload } = useFetch(
    () => projectService.list({ workspace: currentId, search, status: filters.status, priority: filters.priority, sort: filters.sort, page, limit: 12 }),
    [currentId, search, filters.status, filters.priority, filters.sort, page], { enabled: Boolean(currentId) }
  );

  const set = (k, v) => setFilters((f) => ({ ...f, [k]: v }));
  const hasFilters = filters.search || filters.status || filters.priority;
  const projects = data?.data || [];

  return (
    <>
      <div className="page-head">
        <div><h1>Projects</h1><p>Everything your team is working on, with progress calculated from its tasks.</p></div>
        <button className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> New project</button>
      </div>

      <div className="filters">
        <div className="search grow" style={{ minWidth: 220 }}>
          <Search size={16} />
          <input className="input" type="search" placeholder="Search projects" aria-label="Search projects" value={filters.search} onChange={(e) => set('search', e.target.value)} />
        </div>
        <select className="select" aria-label="Filter by status" value={filters.status} onChange={(e) => set('status', e.target.value)}>
          <option value="">All statuses</option>{PROJECT_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select className="select" aria-label="Filter by priority" value={filters.priority} onChange={(e) => set('priority', e.target.value)}>
          <option value="">All priorities</option>{PRIORITIES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select className="select" aria-label="Sort projects" value={filters.sort} onChange={(e) => set('sort', e.target.value)}>
          <option value="-updatedAt">Recently updated</option><option value="name">Name A–Z</option><option value="deadline">Deadline: soonest</option><option value="-createdAt">Newest</option>
        </select>
        {hasFilters && <button className="btn btn-ghost btn-sm" onClick={() => setFilters((f) => ({ ...f, search: '', status: '', priority: '' }))}><X size={14} /> Clear filters</button>}
      </div>

      {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? (
        <div className="grid-cards">{Array.from({ length: 6 }, (_, i) => <div className="card card-pad" key={i}><Skeleton h={130} /></div>)}</div>
      ) : projects.length === 0 ? (
        <div className="card">
          {hasFilters ? (
            <EmptyState icon={Search} title="No projects match those filters" action={<button className="btn" onClick={() => setFilters((f) => ({ ...f, search: '', status: '', priority: '' }))}>Clear filters</button>}>Try a different search or remove a filter.</EmptyState>
          ) : (
            <EmptyState icon={FolderKanban} title="No projects yet" action={<button className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> Create your first project</button>}>
              A project groups related tasks, a deadline and a team in one place.
            </EmptyState>
          )}
        </div>
      ) : (
        <>
          <div className="grid-cards" style={{ opacity: loading ? 0.6 : 1 }}>{projects.map((p) => <ProjectCard key={p._id} p={p} />)}</div>
          <Pagination pagination={data.pagination} onPage={setPage} />
        </>
      )}

      {creating && <ProjectForm workspaceId={currentId} onClose={() => setCreating(false)} onSaved={() => reload({ silent: true })} />}
    </>
  );
}
