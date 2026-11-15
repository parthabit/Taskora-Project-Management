import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bug, Plus, Search } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useRealtime, useRealtimeEvents } from '../context/RealtimeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { bugService, projectService } from '../services/index.js';
import { getErrorMessage } from '../services/api.js';
import { useBugEditor } from '../components/BugForm.jsx';
import BugDrawer from '../components/BugDrawer.jsx';
import LivePill from '../components/LivePill.jsx';
import { SeverityBadge, BugStatusBadge } from '../components/BugBadges.jsx';
import { Avatar, EmptyState, ErrorState, Pagination, Skeleton } from '../components/ui.jsx';
import { BUG_SEVERITIES } from '../utils/constants.js';
import { relativeTime } from '../utils/date.js';

const VIEWS = {
  active: { label: 'Active', query: { active: 'true' }, count: 'open' },
  mine: { label: 'Assigned to me', query: { assignee: 'me', active: 'true' }, count: 'assignedToMe' },
  unassigned: { label: 'Unassigned', query: { assignee: 'unassigned', active: 'true' }, count: 'unassigned' },
  resolved: { label: 'Resolved', query: { status: 'Resolved' } },
  all: { label: 'All', query: {} },
};

export default function Bugs() {
  const { currentId, members } = useWorkspace();
  const { status, summary, refreshSummary } = useRealtime();
  const { openBug } = useBugEditor();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState('active');
  const [text, setText] = useState('');
  const [severity, setSeverity] = useState('');
  const [project, setProject] = useState('');
  const [page, setPage] = useState(1);
  const [fresh, setFresh] = useState(() => new Set());
  const timers = useRef([]);
  const search = useDebounce(text);
  const openId = params.get('bug');

  useEffect(() => setPage(1), [view, search, severity, project, currentId]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const projects = useFetch(() => projectService.list({ workspace: currentId, limit: 100, sort: 'name' }), [currentId], { enabled: Boolean(currentId) });
  const { data, loading, error, reload, setData } = useFetch(
    () => bugService.list({ workspace: currentId, ...VIEWS[view].query, search, severity, project, page, limit: 25 }),
    [currentId, view, search, severity, project, page], { enabled: Boolean(currentId) }
  );
  const bugs = data?.data || [];

  const flash = useCallback((id) => {
    setFresh((s) => new Set(s).add(id));
    timers.current.push(setTimeout(() => setFresh((s) => { const n = new Set(s); n.delete(id); return n; }), 6000));
  }, []);

  // Live updates: a teammate reported, assigned, or changed a bug.
  useRealtimeEvents((type, d) => {
    if (type === 'bug.refresh' || type === 'bug.deleted' || d?.bug?.workspace === currentId) {
      reload({ silent: true });
      if (d?.bug?._id) flash(d.bug._id);
    }
  });

  const changed = () => { reload({ silent: true }); refreshSummary(); };
  const openDrawer = (id) => setParams(id ? { bug: id } : {}, { replace: true });

  // Assign (or hand over) straight from the list.
  const assign = async (bug, assigneeId) => {
    const prev = data;
    const member = members.find((m) => m.user._id === assigneeId)?.user || null;
    setData((d) => ({ ...d, data: d.data.map((b) => (b._id === bug._id ? { ...b, assignee: member } : b)) }));
    try {
      await bugService.assign(bug._id, { assignee: assigneeId || null });
      toast.success(assigneeId ? `BUG-${bug.number} assigned to ${member.name}.` : `BUG-${bug.number} unassigned.`);
      refreshSummary();
    } catch (err) {
      setData(prev);
      toast.error(getErrorMessage(err));
    }
  };

  const filtered = Boolean(search || severity || project);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}><h1>Bugs</h1><LivePill status={status} /></div>
          <p>Report problems the moment you find them. Anyone on the team can assign a bug or hand it to someone else.</p>
        </div>
        <button className="btn btn-primary" onClick={() => openBug({ onSaved: changed })}><Plus size={16} /> Report a bug</button>
      </div>

      <div className="seg" role="tablist" aria-label="Bug views">
        {Object.entries(VIEWS).map(([key, v]) => (
          <button key={key} role="tab" aria-selected={view === key} className={view === key ? 'on' : ''} onClick={() => setView(key)}>
            {v.label}{v.count && summary[v.count] > 0 && <span className="seg-count">{summary[v.count]}</span>}
          </button>
        ))}
      </div>

      <div className="filters">
        <div className="search grow" style={{ minWidth: 200 }}>
          <Search size={16} />
          <input className="input" type="search" placeholder="Search bugs by title" aria-label="Search bugs" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <select className="select" aria-label="Filter by severity" value={severity} onChange={(e) => setSeverity(e.target.value)}>
          <option value="">All severities</option>{BUG_SEVERITIES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select className="select" aria-label="Filter by project" value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="">All projects</option>{(projects.data?.data || []).map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
        </select>
      </div>

      {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? (
        <div className="stack">{Array.from({ length: 4 }, (_, i) => <div className="card card-pad" key={i}><Skeleton h={44} /></div>)}</div>
      ) : bugs.length === 0 ? (
        <div className="card">
          <EmptyState icon={Bug} title={filtered ? 'No bugs match those filters' : view === 'mine' ? 'Nothing assigned to you' : view === 'active' ? 'No open bugs. Nice.' : 'Nothing here'}
            action={<button className="btn btn-primary" onClick={() => openBug({ onSaved: changed })}><Plus size={16} /> Report a bug</button>}>
            {view === 'mine' ? 'When a teammate assigns a bug to you it will appear here instantly.' : 'Found something broken? Report it and the team sees it right away.'}
          </EmptyState>
        </div>
      ) : (
        <ul className="bug-list" style={{ opacity: loading ? 0.6 : 1 }}>
          {bugs.map((b) => (
            <li key={b._id} className={`card bug-row sev-${b.severity.toLowerCase()} ${fresh.has(b._id) ? 'fresh' : ''}`}>
              <button className="bug-main" onClick={() => openDrawer(b._id)}>
                <span className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <span className="bug-id">BUG-{b.number}</span>
                  <span className="bug-title">{b.title}</span>
                  {fresh.has(b._id) && <span className="new-tag">Updated</span>}
                </span>
                <span className="small faint">{b.project?.name} · reported by {b.reporter?.name} · {relativeTime(b.createdAt)}</span>
              </button>
              <div className="bug-meta">
                <SeverityBadge severity={b.severity} />
                <BugStatusBadge status={b.status} />
                <div className="assign-inline">
                  {b.assignee ? <Avatar user={b.assignee} size={26} /> : <span className="avatar unassigned" style={{ width: 26, height: 26 }} />}
                  <select className="select" aria-label={`Assign BUG-${b.number}`} value={b.assignee?._id || ''} onChange={(e) => assign(b, e.target.value)}>
                    <option value="">Unassigned</option>
                    {members.map((m) => <option key={m.user._id} value={m.user._id}>{m.user.name}</option>)}
                  </select>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {data && <Pagination pagination={data.pagination} onPage={setPage} />}

      {openId && <BugDrawer bugId={openId} onClose={() => openDrawer(null)} onChanged={changed} />}
    </>
  );
}
