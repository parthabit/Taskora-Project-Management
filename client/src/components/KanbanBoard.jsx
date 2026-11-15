import { useState } from 'react';
import { CalendarDays, FolderKanban } from 'lucide-react';
import { Avatar, PriorityBadge } from './ui.jsx';
import { TASK_STATUSES, STATUS_COLORS } from '../utils/constants.js';
import { dueLabel, isOverdue } from '../utils/date.js';

function TaskCard({ task, onOpen, onMove, showProject }) {
  const overdue = isOverdue(task);
  const doneSubs = task.subtasks?.filter((s) => s.done).length || 0;
  return (
    <article
      className={`k-card ${overdue ? 'is-overdue' : ''}`}
      draggable
      onDragStart={(e) => { e.dataTransfer.setData('text/plain', task._id); e.dataTransfer.effectAllowed = 'move'; e.currentTarget.classList.add('dragging'); }}
      onDragEnd={(e) => e.currentTarget.classList.remove('dragging')}
    >
      <button className="k-title" onClick={() => onOpen(task)}>{task.title}</button>
      {showProject && task.project && <div className="k-meta"><FolderKanban size={13} /> <span className="truncate">{task.project.name}</span></div>}
      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
        <PriorityBadge priority={task.priority} />
        {task.labels?.slice(0, 2).map((l) => <span className="chip" key={l}>{l}</span>)}
        {task.subtasks?.length > 0 && <span className="chip">{doneSubs}/{task.subtasks.length}</span>}
      </div>
      <div className="row-between">
        <span className={`k-meta ${overdue ? 'danger' : ''}`}><CalendarDays size={13} /> {dueLabel(task.dueDate, task.status)}</span>
        <div className="row" style={{ gap: 6 }}>
          <select className="k-move" aria-label={`Move “${task.title}” to another column`} value={task.status} onChange={(e) => onMove(task, e.target.value)}>
            {TASK_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
          {task.assignee ? <Avatar user={task.assignee} size={26} /> : <span className="avatar unassigned" style={{ width: 26, height: 26 }} title="Unassigned" />}
        </div>
      </div>
    </article>
  );
}

export default function KanbanBoard({ tasks, onMove, onOpen, onAdd, showProject = true }) {
  const [over, setOver] = useState('');
  const byId = new Map(tasks.map((t) => [t._id, t]));

  const drop = (e, status) => {
    e.preventDefault();
    setOver('');
    const task = byId.get(e.dataTransfer.getData('text/plain'));
    if (task && task.status !== status) onMove(task, status);
  };

  return (
    <div className="kanban">
      {TASK_STATUSES.map((status) => {
        const items = tasks.filter((t) => t.status === status);
        return (
          <section
            key={status}
            className={`k-col ${over === status ? 'over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setOver(status); }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(''); }}
            onDrop={(e) => drop(e, status)}
            aria-label={`${status} column`}
          >
            <header className="k-head">
              <span className="k-dot" style={{ background: STATUS_COLORS[status] }} />
              <h3>{status}</h3>
              <span className="k-count">{items.length}</span>
              {onAdd && <button className="icon-btn k-add" aria-label={`Add task to ${status}`} onClick={() => onAdd(status)}>+</button>}
            </header>
            <div className="k-list">
              {items.map((t) => <TaskCard key={t._id} task={t} onOpen={onOpen} onMove={onMove} showProject={showProject} />)}
              {items.length === 0 && <div className="k-empty">Drop tasks here</div>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
