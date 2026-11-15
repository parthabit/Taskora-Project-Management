import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { Modal, Field, ConfirmDialog } from './ui.jsx';
import { projectService, taskService } from '../services/index.js';
import { getErrorMessage, getFieldErrors } from '../services/api.js';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { TASK_STATUSES, PRIORITIES } from '../utils/constants.js';
import { toDateInput } from '../utils/date.js';

const TaskEditorContext = createContext(null);
export const useTaskEditor = () => useContext(TaskEditorContext);

/** One shared task modal: create or edit a task from any page. */
export function TaskEditorProvider({ children }) {
  const [state, setState] = useState(null);
  const openTask = useCallback((opts = {}) => setState(opts), []);
  const close = useCallback(() => setState(null), []);
  const value = useMemo(() => ({ openTask }), [openTask]);
  return (
    <TaskEditorContext.Provider value={value}>
      {children}
      {state && <TaskForm {...state} onClose={close} />}
    </TaskEditorContext.Provider>
  );
}

function blank({ project, status, dueDate }) {
  return { title: '', description: '', project: project || '', assignee: '', status: status || 'To Do', priority: 'Medium', dueDate: dueDate || '', labels: [], subtasks: [] };
}

function TaskForm({ task, project, status, dueDate, onSaved, onClose }) {
  const editing = Boolean(task?._id);
  const { currentId, members } = useWorkspace();
  const toast = useToast();
  const [projects, setProjects] = useState([]);
  const [form, setForm] = useState(() =>
    editing
      ? {
          title: task.title, description: task.description || '', project: task.project?._id || task.project || '',
          assignee: task.assignee?._id || '', status: task.status, priority: task.priority, dueDate: toDateInput(task.dueDate),
          labels: task.labels || [], subtasks: (task.subtasks || []).map((s) => ({ title: s.title, done: s.done })),
        }
      : blank({ project, status, dueDate })
  );
  const [labelText, setLabelText] = useState('');
  const [subText, setSubText] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    projectService.list({ workspace: currentId, limit: 100, sort: 'name' }).then((r) => {
      setProjects(r.data);
      setForm((f) => (f.project || !r.data.length ? f : { ...f, project: r.data[0]._id }));
    }).catch(() => setFormError('Could not load projects.'));
  }, [currentId]);

  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };

  const addLabel = () => {
    const parts = labelText.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length) set('labels', [...new Set([...form.labels, ...parts])].slice(0, 10));
    setLabelText('');
  };
  const addSubtask = () => {
    const t = subText.trim();
    if (t) set('subtasks', [...form.subtasks, { title: t, done: false }]);
    setSubText('');
  };

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.title.trim()) next.title = 'Task title is required.';
    if (!form.project) next.project = 'Choose a project for this task.';
    if (Object.keys(next).length) return setErrors(next);

    setBusy(true); setFormError('');
    const body = {
      title: form.title, description: form.description, assignee: form.assignee || null, status: form.status,
      priority: form.priority, dueDate: form.dueDate || null, labels: form.labels, subtasks: form.subtasks,
    };
    try {
      const saved = editing ? await taskService.update(task._id, body) : await taskService.create({ ...body, project: form.project });
      toast.success(editing ? 'Task updated.' : 'Task created.');
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setErrors(getFieldErrors(err));
      setFormError(getErrorMessage(err));
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await taskService.remove(task._id);
      toast.success('Task deleted.');
      onSaved?.(null, { deleted: true });
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
      setBusy(false); setConfirmDelete(false);
    }
  };

  if (!currentId) return null;
  const noProjects = projects.length === 0;

  return (
    <>
      <Modal title={editing ? 'Edit task' : 'New task'} onClose={onClose}
        footer={
          <div className="modal-foot">
            <div>{editing && <button type="button" className="btn btn-ghost" style={{ color: 'var(--danger)' }} onClick={() => setConfirmDelete(true)}><Trash2 size={16} /> Delete</button>}</div>
            <div className="row">
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
              <button type="submit" form="task-form" className="btn btn-primary" disabled={busy || noProjects}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create task'}</button>
            </div>
          </div>
        }>
        <form id="task-form" className="modal-body" onSubmit={submit} noValidate>
          {formError && <div className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{formError}</div>}
          {noProjects && <div className="alert alert-info" style={{ marginBottom: 14 }}>Create a project first — every task belongs to a project.</div>}
          <div className="form-grid">
            <Field label="Title" error={errors.title} className="full" htmlFor="t-title">
              <input id="t-title" className={`input ${errors.title ? 'has-error' : ''}`} value={form.title} maxLength={140} onChange={(e) => set('title', e.target.value)} placeholder="What needs to be done?" autoFocus />
            </Field>
            <Field label="Project" error={errors.project} htmlFor="t-project">
              <select id="t-project" className={`select ${errors.project ? 'has-error' : ''}`} value={form.project} onChange={(e) => set('project', e.target.value)} disabled={editing}>
                <option value="">Select a project</option>
                {editing && !projects.some((p) => p._id === form.project) && <option value={form.project}>{task.project?.name}</option>}
                {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
            </Field>
            <Field label="Assignee" error={errors.assignee} htmlFor="t-assignee">
              <select id="t-assignee" className="select" value={form.assignee} onChange={(e) => set('assignee', e.target.value)}>
                <option value="">Unassigned</option>
                {members.map((m) => <option key={m.user._id} value={m.user._id}>{m.user.name}</option>)}
              </select>
            </Field>
            <Field label="Status" htmlFor="t-status">
              <select id="t-status" className="select" value={form.status} onChange={(e) => set('status', e.target.value)}>
                {TASK_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Priority" htmlFor="t-priority">
              <select id="t-priority" className="select" value={form.priority} onChange={(e) => set('priority', e.target.value)}>
                {PRIORITIES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Due date" error={errors.dueDate} htmlFor="t-due">
              <input id="t-due" type="date" className={`input ${errors.dueDate ? 'has-error' : ''}`} value={form.dueDate} onChange={(e) => set('dueDate', e.target.value)} />
            </Field>
            <Field label="Labels" hint="Press Enter or comma to add" error={errors.labels} htmlFor="t-label">
              <div className="stack" style={{ gap: 8 }}>
                <input id="t-label" className="input" value={labelText} maxLength={24} placeholder="design, bug, urgent…"
                  onChange={(e) => setLabelText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addLabel(); } }} onBlur={addLabel} />
                {form.labels.length > 0 && (
                  <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                    {form.labels.map((l) => (
                      <span className="chip" key={l}>{l}<button type="button" aria-label={`Remove label ${l}`} onClick={() => set('labels', form.labels.filter((x) => x !== l))}><X size={12} /></button></span>
                    ))}
                  </div>
                )}
              </div>
            </Field>
            <Field label="Description" error={errors.description} className="full" htmlFor="t-desc">
              <textarea id="t-desc" className="textarea" value={form.description} maxLength={4000} onChange={(e) => set('description', e.target.value)} placeholder="Add context, links or acceptance criteria" />
            </Field>
            <Field label="Subtasks (optional)" error={errors.subtasks} className="full" htmlFor="t-sub">
              <div className="stack" style={{ gap: 8 }}>
                {form.subtasks.map((s, i) => (
                  <div className="row" key={i}>
                    <input type="checkbox" checked={s.done} aria-label={`Mark "${s.title}" done`} onChange={(e) => set('subtasks', form.subtasks.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)))} />
                    <span className="grow" style={{ textDecoration: s.done ? 'line-through' : 'none', color: s.done ? 'var(--ink-3)' : undefined }}>{s.title}</span>
                    <button type="button" className="icon-btn" aria-label="Remove subtask" onClick={() => set('subtasks', form.subtasks.filter((_, j) => j !== i))}><X size={15} /></button>
                  </div>
                ))}
                <div className="row">
                  <input id="t-sub" className="input" value={subText} maxLength={140} placeholder="Add a subtask" onChange={(e) => setSubText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSubtask(); } }} />
                  <button type="button" className="btn" onClick={addSubtask}><Plus size={16} /> Add</button>
                </div>
              </div>
            </Field>
          </div>
        </form>
      </Modal>
      {confirmDelete && (
        <ConfirmDialog title="Delete this task?" message={`“${task.title}” will be removed permanently.`} busy={busy} onConfirm={remove} onCancel={() => setConfirmDelete(false)} />
      )}
    </>
  );
}
