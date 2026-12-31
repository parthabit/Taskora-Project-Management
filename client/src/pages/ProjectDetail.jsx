import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Pencil, Plus, Trash2, ListChecks } from 'lucide-react';
import { useFetch } from '../hooks/useFetch.js';
import { useMoveTask } from '../hooks/useMoveTask.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { dashboardService, projectService, taskService } from '../services/index.js';
import { getErrorMessage } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useTaskEditor } from '../components/TaskEditor.jsx';
import ProjectForm from '../components/ProjectForm.jsx';
import KanbanBoard from '../components/KanbanBoard.jsx';
import TaskTable from '../components/TaskTable.jsx';
import TaskFilters, { EMPTY_FILTERS } from '../components/TaskFilters.jsx';
import ActivityFeed from '../components/ActivityFeed.jsx';
import { ProgressRing } from '../components/Charts.jsx';
import { Avatar, ConfirmDialog, EmptyState, ErrorState, Field, Modal, PageLoader, PriorityBadge, ProgressBar, StatusBadge } from '../components/ui.jsx';
import { formatDate, todayStr } from '../utils/date.js';

const TABS = [['overview', 'Overview'], ['tasks', 'Tasks'], ['board', 'Board'], ['activity', 'Activity']];

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { members, setCurrentId, refresh: refreshWorkspace } = useWorkspace();
  const { user } = useAuth();
  const { openTask } = useTaskEditor();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'overview';
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const acceptedInvitation = useRef(false);
  const [filters, setFilters] = useState({ ...EMPTY_FILTERS, sort: 'dueDate' });
  const search = useDebounce(filters.search);

  const project = useFetch(() => projectService.get(id), [id]);
  const tasks = useFetch(() => taskService.list({ project: id, limit: 200, sort: 'dueDate' }), [id]);
  const activity = useFetch(() => dashboardService.activity({ project: id, limit: 25 }), [id]);
  const reloadAll = () => { project.reload({ silent: true }); tasks.reload({ silent: true }); activity.reload({ silent: true }); };

  const taskList = tasks.data?.data || [];
  const setTaskList = (updater) => tasks.setData((d) => ({ ...d, data: typeof updater === 'function' ? updater(d.data) : updater }));
  const move = useMoveTask(taskList, setTaskList, () => { project.reload({ silent: true }); activity.reload({ silent: true }); });

  useEffect(() => {
    const workspaceId = params.get('workspace');
    if (!workspaceId) return;
    setCurrentId(workspaceId);
    refreshWorkspace();
    const next = new URLSearchParams(params);
    next.delete('workspace');
    setParams(next, { replace: true });
  }, [params, refreshWorkspace, setCurrentId, setParams]);

  useEffect(() => {
    const token = params.get('invitation');
    if (!token || acceptedInvitation.current) return;
    acceptedInvitation.current = true;
    projectService.acceptInvitation(token)
      .then((accepted) => {
        toast.success('Project invitation accepted.');
        setCurrentId(accepted.workspaceId);
        refreshWorkspace();
        const next = new URLSearchParams(params);
        next.delete('invitation');
        setParams(next, { replace: true });
        reloadAll();
      })
      .catch((err) => toast.error(getErrorMessage(err)));
  }, [params, refreshWorkspace, reloadAll, setCurrentId, setParams, toast]);

  const filtered = useMemo(() => {
    const today = todayStr();
    let list = taskList.filter((t) =>
      (!search || t.title.toLowerCase().includes(search.toLowerCase())) &&
      (!filters.status || t.status === filters.status) &&
      (!filters.priority || t.priority === filters.priority) &&
      (!filters.overdue || (t.dueDate && t.status !== 'Completed' && t.dueDate.slice(0, 10) < today)) &&
      (!filters.assignee || (filters.assignee === 'unassigned' ? !t.assignee : filters.assignee === 'me' ? t.assignee?._id === user._id : t.assignee?._id === filters.assignee))
    );
    const key = (t) => (t.dueDate ? t.dueDate : '9999');
    if (filters.sort === 'dueDate') list = [...list].sort((a, b) => key(a).localeCompare(key(b)));
    if (filters.sort === '-dueDate') list = [...list].sort((a, b) => key(b).localeCompare(key(a)));
    if (filters.sort === 'createdAt') list = [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    if (filters.sort === '-createdAt') list = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return list;
  }, [taskList, filters, search, user._id]);

  const team = useMemo(() => {
    const map = new Map();
    for (const t of taskList) {
      if (!t.assignee) continue;
      const e = map.get(t.assignee._id) || { user: t.assignee, total: 0, done: 0 };
      e.total += 1; if (t.status === 'Completed') e.done += 1;
      map.set(t.assignee._id, e);
    }
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [taskList]);

  if (project.loading && !project.data) return <PageLoader />;
  if (project.error) {
    return <ErrorState message={project.error.includes('not found') ? 'This project doesn’t exist, or you don’t have access to it.' : project.error} onRetry={project.reload} />;
  }
  const p = project.data;
  const pr = p.progress;
  const setTab = (k) => setParams(k === 'overview' ? {} : { tab: k }, { replace: true });

  const del = async () => {
    setDeleting(true);
    try { await projectService.remove(id); toast.success('Project deleted.'); navigate('/projects', { replace: true }); }
    catch (err) { toast.error(getErrorMessage(err)); setDeleting(false); setConfirmDelete(false); }
  };
  const addTask = (extra = {}) => openTask({ project: id, onSaved: reloadAll, ...extra });
  const submitInvite = async (e) => {
    e.preventDefault();
    setInviteError('');
    setInviteBusy(true);
    try {
      await projectService.invite(id, { email: inviteEmail.trim(), role: inviteRole });
      toast.success('Project invitation sent.');
      setInviteEmail('');
      setInviting(false);
    } catch (err) {
      setInviteError(getErrorMessage(err));
    } finally {
      setInviteBusy(false);
    }
  };

  return (
    <>
      <Link to="/projects" className="back-link"><ArrowLeft size={15} /> All projects</Link>
      <div className="page-head" style={{ marginTop: 10 }}>
        <div className="grow">
          <div className="row" style={{ flexWrap: 'wrap' }}><h1>{p.name}</h1><StatusBadge status={p.status} /><PriorityBadge priority={p.priority} /></div>
          <p className="row" style={{ gap: 16, flexWrap: 'wrap' }}>
            <span className="row" style={{ gap: 6 }}><CalendarDays size={15} /> {p.startDate ? formatDate(p.startDate) : 'No start date'} → {p.deadline ? formatDate(p.deadline) : 'no deadline'}</span>
            <span className="row" style={{ gap: 6 }}><Avatar user={p.owner} size={20} /> {p.owner?.name}</span>
          </p>
        </div>
        <div className="row">
          <button className="btn btn-primary" onClick={() => addTask()}><Plus size={16} /> Add task</button>
          {p.canManage && <>
            <button className="btn" onClick={() => { setInviteError(''); setInviting(true); }}>Invite</button>
            <button className="btn" onClick={() => setEditing(true)}><Pencil size={15} /> Edit</button>
            <button className="btn btn-ghost" style={{ color: 'var(--danger)' }} onClick={() => setConfirmDelete(true)} aria-label="Delete project"><Trash2 size={16} /></button>
          </>}
        </div>
      </div>

      <div className="tabs" role="tablist">
        {TABS.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{label}</button>)}
      </div>

      {tab === 'overview' && (
        <div className="grid-detail">
          <div className="stack" style={{ gap: 18 }}>
            <section className="card card-pad">
              <h2 style={{ marginBottom: 8 }}>About this project</h2>
              <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>{p.description || 'No description yet. Edit the project to add one.'}</p>
            </section>
            <section className="card card-pad">
              <div className="card-head"><h2>Team assignments</h2></div>
              {team.length === 0 ? <p className="muted small">Assign tasks to teammates and they’ll show up here.</p> : (
                <ul className="list">
                  {team.map((m) => (
                    <li key={m.user._id}>
                      <Avatar user={m.user} size={32} />
                      <div className="list-main"><span style={{ fontWeight: 600 }}>{m.user.name}</span><span className="small faint">{m.done} of {m.total} tasks done</span></div>
                      <div style={{ width: 120 }}><ProgressBar value={Math.round((m.done / m.total) * 100)} label={`${m.user.name} progress`} /></div>
                    </li>
                  ))}
                </ul>
              )}
              {members.length > 0 && <p className="faint small" style={{ marginTop: 12 }}>{members.length === 1 ? '1 person is' : `${members.length} people are`} in this workspace and can be assigned tasks.</p>}
            </section>
            <section className="card card-pad">
              <div className="card-head"><h2>Recent activity</h2><button className="btn btn-ghost btn-sm" onClick={() => setTab('activity')}>See all</button></div>
              <ActivityFeed items={activity.data?.slice(0, 5)} compact />
            </section>
          </div>
          <aside className="card card-pad ring-card">
            <h2>Completion</h2>
            <ProgressRing value={pr.percent} size={150} stroke={14} />
            <p className="faint small" style={{ textAlign: 'center' }}>Calculated from tasks</p>
            <div className="mini-stats">
              <div><b>{pr.total}</b><span>Total</span></div>
              <div><b>{pr.completed}</b><span>Completed</span></div>
              <div><b>{pr.pending}</b><span>Pending</span></div>
            </div>
          </aside>
        </div>
      )}

      {tab === 'tasks' && (
        <div className="stack" style={{ gap: 14 }}>
          <TaskFilters filters={filters} onChange={setFilters} members={members} hideProject />
          <section className="card">
            {tasks.error ? <ErrorState message={tasks.error} onRetry={tasks.reload} /> : (
              <TaskTable tasks={filtered} showProject={false} onOpen={(t) => openTask({ task: t, onSaved: reloadAll })} onStatus={move}
                empty={<EmptyState icon={ListChecks} title={taskList.length ? 'No tasks match those filters' : 'No tasks in this project yet'}
                  action={!taskList.length && <button className="btn btn-primary" onClick={() => addTask()}><Plus size={16} /> Add the first task</button>}>
                  {taskList.length ? 'Clear a filter to see more.' : 'Break the work into tasks to start tracking progress.'}</EmptyState>} />
            )}
          </section>
        </div>
      )}

      {tab === 'board' && <KanbanBoard tasks={taskList} showProject={false} onMove={move} onOpen={(t) => openTask({ task: t, onSaved: reloadAll })} onAdd={(status) => addTask({ status })} />}

      {tab === 'activity' && <section className="card card-pad"><ActivityFeed items={activity.data} /></section>}

      {inviting && (
        <Modal title="Invite to project" onClose={() => setInviting(false)}
          footer={
            <div className="modal-foot" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={() => setInviting(false)}>Cancel</button>
              <button type="submit" form="project-invite-form" className="btn btn-primary" disabled={inviteBusy || !inviteEmail.trim()}>{inviteBusy ? 'Sending…' : 'Send invitation'}</button>
            </div>
          }>
          <form id="project-invite-form" className="modal-body" onSubmit={submitInvite} noValidate>
            {inviteError && <div className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{inviteError}</div>}
            <div className="form-grid">
              <Field label="Email" className="full" htmlFor="invite-email">
                <input id="invite-email" type="email" className="input" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="teammate@company.com" autoFocus />
              </Field>
              <Field label="Workspace role" className="full" htmlFor="invite-role">
                <select id="invite-role" className="select" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                </select>
              </Field>
            </div>
          </form>
        </Modal>
      )}
      {editing && <ProjectForm project={p} onClose={() => setEditing(false)} onSaved={reloadAll} />}
      {confirmDelete && (
        <ConfirmDialog title="Delete this project?" busy={deleting} onConfirm={del} onCancel={() => setConfirmDelete(false)}
          message={`“${p.name}” and its ${pr.total} task${pr.total === 1 ? '' : 's'} will be permanently deleted. This can’t be undone.`} />
      )}
    </>
  );
}
