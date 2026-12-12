import { Link, useNavigate } from 'react-router-dom';
import { FolderKanban, Activity as ActivityIcon, CheckCircle2, ListChecks, Clock, AlertTriangle, Plus, Rocket } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { dashboardService } from '../services/index.js';
import { useTaskEditor } from '../components/TaskEditor.jsx';
import { Avatar, EmptyState, ErrorState, PriorityBadge, ProgressBar, StatusBadge, Skeleton } from '../components/ui.jsx';
import ActivityFeed from '../components/ActivityFeed.jsx';
import { ProgressRing, ProjectProgressChart, TaskStatusChart } from '../components/Charts.jsx';
import { dueLabel, formatDate, isOverdue, todayStr } from '../utils/date.js';
import { plural } from '../utils/format.js';

const greeting = () => {
  const hour = new Date().getHours();

  if (hour >= 5 && hour < 12) {
    return 'Good morning';
  }

  if (hour >= 12 && hour < 17) {
    return 'Good afternoon';
  }

  if (hour >= 17 && hour < 21) {
    return 'Good evening';
  }

  return 'Good night';
};

function Stat({ icon: Icon, label, value, tone, to }) {
  const body = (
    <>
      <span className="stat-icon" style={{ '--c': tone }}><Icon size={18} /></span>
      <div><div className="stat-value">{value}</div><div className="stat-label">{label}</div></div>
    </>
  );
  return to ? <Link to={to} className="card stat">{body}</Link> : <div className="card stat">{body}</div>;
}

export default function Dashboard() {
  const { user } = useAuth();
  const { currentId } = useWorkspace();
  const navigate = useNavigate();
  const { openTask } = useTaskEditor();
  const today = todayStr();

  const stats = useFetch(() => dashboardService.stats({ workspace: currentId, today }), [currentId], { enabled: Boolean(currentId) });
  const deadlines = useFetch(() => dashboardService.deadlines({ workspace: currentId, today, days: 14 }), [currentId], { enabled: Boolean(currentId) });
  const activity = useFetch(() => dashboardService.activity({ workspace: currentId, limit: 8 }), [currentId], { enabled: Boolean(currentId) });
  const reloadAll = () => { stats.reload({ silent: true }); deadlines.reload({ silent: true }); activity.reload({ silent: true }); };

  if (stats.error) return <ErrorState message={stats.error} onRetry={stats.reload} />;
  const d = stats.data;

  const header = (
    <div className="page-head">
      <div>
        <h1>{greeting()}, {user.name.split(' ')[0]}</h1>
        <p>{d ? (d.projects.total === 0 ? 'Let’s get your first project going.' : d.tasks.dueSoon || d.tasks.overdue ? `You have ${plural(d.tasks.dueSoon, 'task')} due this week and ${d.tasks.overdue} overdue.` : 'Nothing urgent on the horizon. Nice.') : 'Here’s where your work stands.'}</p>
      </div>
    </div>
  );

  if (!d) {
    return (
      <>{header}
        <div className="grid-stats">{Array.from({ length: 6 }, (_, i) => <div className="card stat" key={i}><Skeleton h={40} /></div>)}</div>
        <div className="grid-2" style={{ marginTop: 18 }}><div className="card card-pad"><Skeleton h={200} /></div><div className="card card-pad"><Skeleton h={200} /></div></div>
      </>
    );
  }

  if (d.projects.total === 0) {
    return (
      <>{header}
        <div className="card welcome">
          <EmptyState icon={Rocket} title="Let’s set up your first project"
            action={<button className="btn btn-primary" onClick={() => navigate('/projects?new=1')}><Plus size={16} /> Create a project</button>}>
            Projects hold your tasks, deadlines and progress. Create one, add a few tasks, and this dashboard will fill in with live numbers.
          </EmptyState>
        </div>
      </>
    );
  }

  const upcoming = deadlines.data?.upcoming || [];
  const overdue = deadlines.data?.overdue || [];

  return (
    <>
      {header}
      <div className="grid-stats">
        <Stat icon={FolderKanban} label="Total projects" value={d.projects.total} tone="#6D4AFF" to="/projects" />
        <Stat icon={ActivityIcon} label="Active projects" value={d.projects.active} tone="#2F7DF6" to="/projects" />
        <Stat icon={CheckCircle2} label="Completed projects" value={d.projects.completed} tone="#17A36B" to="/projects" />
        <Stat icon={ListChecks} label="Total tasks" value={d.tasks.total} tone="#0EA5A4" to="/tasks" />
        <Stat icon={Clock} label="Due in 7 days" value={d.tasks.dueSoon} tone="#D98A0B" to="/calendar" />
        <Stat icon={AlertTriangle} label="Overdue tasks" value={d.tasks.overdue} tone="#DC3F4D" to="/tasks?overdue=1" />
      </div>

      <div className="grid-3" style={{ marginTop: 18 }}>
        <section className="card card-pad ring-card">
          <h2>Overall completion</h2>
          <ProgressRing value={d.tasks.completionRate} size={150} stroke={14} />
          <p className="muted small" style={{ textAlign: 'center' }}>{d.tasks.completed} of {plural(d.tasks.total, 'task')} completed</p>
        </section>
        <section className="card card-pad">
          <div className="card-head"><h2>Task status</h2></div>
          <TaskStatusChart byStatus={d.tasks.byStatus} total={d.tasks.total} />
        </section>
        <section className="card card-pad">
          <div className="card-head"><h2>Project progress</h2></div>
          {d.projectProgress.length ? <ProjectProgressChart data={d.projectProgress} /> : <p className="muted small">Active projects will appear here.</p>}
        </section>
      </div>

      <div className="grid-2" style={{ marginTop: 18 }}>
        <section className="card card-pad">
          <div className="card-head"><h2>My tasks</h2><Link to="/tasks?assignee=me" className="small">View all</Link></div>
          {d.myTasks.length === 0 ? <p className="muted small">Nothing is assigned to you right now.</p> : (
            <ul className="list">
              {d.myTasks.map((t) => (
                <li key={t._id}>
                  <button className="list-main" onClick={() => openTask({ task: t, onSaved: reloadAll })}>
                    <span className="truncate" style={{ fontWeight: 600 }}>{t.title}</span>
                    <span className="small faint truncate">{t.project?.name}</span>
                  </button>
                  <PriorityBadge priority={t.priority} />
                  <span className={`small ${isOverdue(t) ? 'danger' : 'muted'}`} style={{ minWidth: 92, textAlign: 'right' }}>{dueLabel(t.dueDate, t.status)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card card-pad">
          <div className="card-head"><h2>Upcoming deadlines</h2><Link to="/calendar" className="small">Open calendar</Link></div>
          {upcoming.length + overdue.length === 0 ? (
            <p className="muted small">No deadlines in the next two weeks.</p>
          ) : (
            <ul className="list">
              {overdue.slice(0, 3).map((t) => (
                <li key={t._id}>
                  <span className="date-tile overdue"><b>{formatDate(t.dueDate, { day: 'numeric' })}</b>{formatDate(t.dueDate, { month: 'short' })}</span>
                  <button className="list-main" onClick={() => openTask({ task: t, onSaved: reloadAll })}><span className="truncate" style={{ fontWeight: 600 }}>{t.title}</span><span className="small danger">{dueLabel(t.dueDate, t.status)}</span></button>
                </li>
              ))}
              {upcoming.slice(0, 6).map((t) => (
                <li key={t._id}>
                  <span className="date-tile"><b>{formatDate(t.dueDate, { day: 'numeric' })}</b>{formatDate(t.dueDate, { month: 'short' })}</span>
                  <button className="list-main" onClick={() => openTask({ task: t, onSaved: reloadAll })}><span className="truncate" style={{ fontWeight: 600 }}>{t.title}</span><span className="small faint truncate">{t.project?.name}</span></button>
                  {t.assignee && <Avatar user={t.assignee} size={24} />}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid-2" style={{ marginTop: 18 }}>
        <section className="card card-pad">
          <div className="card-head"><h2>Recent projects</h2><Link to="/projects" className="small">All projects</Link></div>
          <ul className="list">
            {d.recentProjects.map((p) => (
              <li key={p._id}>
                <Link to={`/projects/${p._id}`} className="list-main" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <span className="truncate" style={{ fontWeight: 600 }}>{p.name}</span>
                  <span className="row" style={{ gap: 10 }}><div style={{ width: 120 }}><ProgressBar value={p.progress.percent} label={`${p.name} progress`} /></div><span className="small muted">{p.progress.percent}%</span></span>
                </Link>
                <StatusBadge status={p.status} />
              </li>
            ))}
          </ul>
        </section>
        <section className="card card-pad">
          <div className="card-head"><h2>Recent activity</h2></div>
          {activity.data ? <ActivityFeed items={activity.data} compact /> : <Skeleton h={120} />}
        </section>
      </div>
    </>
  );
}
