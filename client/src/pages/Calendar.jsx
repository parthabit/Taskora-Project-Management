import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { dashboardService, taskService } from '../services/index.js';
import { useTaskEditor } from '../components/TaskEditor.jsx';
import { Avatar, ErrorState, PriorityBadge } from '../components/ui.jsx';
import { PRIORITY_COLORS } from '../utils/constants.js';
import { dueLabel, formatDate, isOverdue, monthGrid, monthTitle, todayStr } from '../utils/date.js';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function Calendar() {
  const { currentId } = useWorkspace();
  const { openTask } = useTaskEditor();
  const today = todayStr();
  const [cursor, setCursor] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }));
  const [selected, setSelected] = useState(today);

  const grid = useMemo(() => monthGrid(cursor.y, cursor.m), [cursor]);
  const { data, error, reload } = useFetch(
    () => taskService.list({ workspace: currentId, dueFrom: grid[0], dueTo: grid[41], limit: 200, sort: 'dueDate' }),
    [currentId, grid], { enabled: Boolean(currentId) }
  );
  const deadlines = useFetch(() => dashboardService.deadlines({ workspace: currentId, today, days: 14 }), [currentId], { enabled: Boolean(currentId) });

  const byDay = useMemo(() => {
    const map = {};
    for (const t of data?.data || []) (map[t.dueDate.slice(0, 10)] ||= []).push(t);
    return map;
  }, [data]);

  const refresh = () => { reload({ silent: true }); deadlines.reload({ silent: true }); };
  const shift = (n) => setCursor(({ y, m }) => { const d = new Date(Date.UTC(y, m + n, 1)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() }; });
  const goToday = () => { setCursor({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }); setSelected(today); };
  const dayTasks = byDay[selected] || [];

  return (
    <>
      <div className="page-head">
        <div><h1>Calendar</h1><p>Tasks appear on their due dates. Select a day to see or add tasks.</p></div>
        <div className="row">
          <button className="btn" onClick={goToday}>Today</button>
          <button className="icon-btn" style={{ border: '1px solid var(--line-strong)' }} onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft size={18} /></button>
          <strong className="cal-title">{monthTitle(cursor.y, cursor.m)}</strong>
          <button className="icon-btn" style={{ border: '1px solid var(--line-strong)' }} onClick={() => shift(1)} aria-label="Next month"><ChevronRight size={18} /></button>
        </div>
      </div>

      {error ? <ErrorState message={error} onRetry={reload} /> : (
        <div className="cal-layout">
          <section className="card cal">
            <div className="cal-head">{WEEKDAYS.map((d) => <div key={d}>{d}</div>)}</div>
            <div className="cal-grid">
              {grid.map((day) => {
                const items = byDay[day] || [];
                const inMonth = Number(day.slice(5, 7)) - 1 === cursor.m;
                return (
                  <div key={day} role="button" tabIndex={0} aria-label={`${formatDate(day)}, ${items.length} tasks`}
                    className={`cal-cell ${inMonth ? '' : 'out'} ${day === today ? 'today' : ''} ${day === selected ? 'selected' : ''}`}
                    onClick={() => setSelected(day)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setSelected(day))}>
                    <span className="cal-num">{Number(day.slice(8))}</span>
                    {items.slice(0, 3).map((t) => (
                      <button key={t._id} className={`cal-task ${isOverdue(t) ? 'late' : ''} ${t.status === 'Completed' ? 'done' : ''}`} style={{ '--c': PRIORITY_COLORS[t.priority] }}
                        onClick={(e) => { e.stopPropagation(); openTask({ task: t, onSaved: refresh }); }} title={t.title}>{t.title}</button>
                    ))}
                    {items.length > 3 && <span className="cal-more">+{items.length - 3} more</span>}
                  </div>
                );
              })}
            </div>
          </section>

          <div className="stack" style={{ gap: 18 }}>
            <section className="card card-pad">
              <div className="card-head"><h2>{formatDate(selected, { weekday: 'long', day: 'numeric', month: 'short' })}</h2>
                <button className="btn btn-sm btn-primary" onClick={() => openTask({ dueDate: selected, onSaved: refresh })}><Plus size={14} /> Add task</button></div>
              {dayTasks.length === 0 ? <p className="muted small">No tasks due on this day.</p> : (
                <ul className="list">
                  {dayTasks.map((t) => (
                    <li key={t._id}>
                      <button className="list-main" onClick={() => openTask({ task: t, onSaved: refresh })}><span className="truncate" style={{ fontWeight: 600 }}>{t.title}</span><span className="small faint">{t.project?.name} · {t.status}</span></button>
                      <PriorityBadge priority={t.priority} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="card card-pad">
              <div className="card-head"><h2>Upcoming deadlines</h2></div>
              {(deadlines.data?.overdue?.length || 0) + (deadlines.data?.upcoming?.length || 0) === 0 ? <p className="muted small">Nothing due in the next 14 days.</p> : (
                <ul className="list">
                  {[...(deadlines.data?.overdue || []).slice(0, 3), ...(deadlines.data?.upcoming || []).slice(0, 6)].map((t) => (
                    <li key={t._id}>
                      <button className="list-main" onClick={() => openTask({ task: t, onSaved: refresh })}><span className="truncate" style={{ fontWeight: 600 }}>{t.title}</span>
                        <span className={`small ${isOverdue(t) ? 'danger' : 'muted'}`}>{dueLabel(t.dueDate, t.status)}</span></button>
                      {t.assignee && <Avatar user={t.assignee} size={24} />}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </>
  );
}
