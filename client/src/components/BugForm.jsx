import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Modal, Field } from './ui.jsx';
import { bugService, projectService } from '../services/index.js';
import { getErrorMessage, getFieldErrors } from '../services/api.js';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { BUG_SEVERITIES } from '../utils/constants.js';

const BugEditorContext = createContext(null);
export const useBugEditor = () => useContext(BugEditorContext);

export function BugEditorProvider({ children }) {
  const [state, setState] = useState(null);
  const openBug = useCallback((opts = {}) => setState(opts), []);
  const close = useCallback(() => setState(null), []);
  const value = useMemo(() => ({ openBug }), [openBug]);
  return (
    <BugEditorContext.Provider value={value}>
      {children}
      {state && <BugForm {...state} onClose={close} />}
    </BugEditorContext.Provider>
  );
}

function BugForm({ project, onSaved, onClose }) {
  const { currentId, members } = useWorkspace();
  const toast = useToast();
  const [projects, setProjects] = useState([]);
  const [form, setForm] = useState({ title: '', project: project || '', severity: 'Medium', assignee: '', description: '', steps: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    projectService.list({ workspace: currentId, limit: 100, sort: 'name' }).then((r) => {
      setProjects(r.data);
      setForm((f) => (f.project || !r.data.length ? f : { ...f, project: r.data[0]._id }));
    }).catch(() => setFormError('Could not load projects.'));
  }, [currentId]);

  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (form.title.trim().length < 3) next.title = 'Give the bug a short title (at least 3 characters).';
    if (!form.project) next.project = 'Choose the project this bug belongs to.';
    if (Object.keys(next).length) return setErrors(next);
    setBusy(true); setFormError('');
    try {
      const bug = await bugService.create({ ...form, assignee: form.assignee || null });
      toast.success(`BUG-${bug.number} reported${bug.assignee ? ` and assigned to ${bug.assignee.name}` : ''}.`);
      onSaved?.(bug);
      onClose();
    } catch (err) {
      setErrors(getFieldErrors(err)); setFormError(getErrorMessage(err)); setBusy(false);
    }
  };

  return (
    <Modal title="Report a bug" onClose={onClose}
      footer={
        <div className="modal-foot" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" form="bug-form" className="btn btn-primary" disabled={busy || projects.length === 0}>{busy ? 'Reporting…' : 'Report bug'}</button>
        </div>
      }>
      <form id="bug-form" className="modal-body" onSubmit={submit} noValidate>
        {formError && <div className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{formError}</div>}
        {projects.length === 0 && <div className="alert alert-info" style={{ marginBottom: 14 }}>Create a project first — bugs are reported against a project.</div>}
        <div className="form-grid">
          <Field label="What’s wrong?" error={errors.title} className="full" htmlFor="b-title">
            <input id="b-title" className={`input ${errors.title ? 'has-error' : ''}`} value={form.title} maxLength={140} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Checkout total ignores coupon codes" autoFocus />
          </Field>
          <Field label="Project" error={errors.project} htmlFor="b-project">
            <select id="b-project" className={`select ${errors.project ? 'has-error' : ''}`} value={form.project} onChange={(e) => set('project', e.target.value)}>
              <option value="">Select a project</option>{projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Severity" htmlFor="b-sev">
            <select id="b-sev" className="select" value={form.severity} onChange={(e) => set('severity', e.target.value)}>{BUG_SEVERITIES.map((s) => <option key={s}>{s}</option>)}</select>
          </Field>
          <Field label="Assign to" error={errors.assignee} className="full" htmlFor="b-assignee" hint="Optional. Anyone on the team can assign or hand it over later.">
            <select id="b-assignee" className="select" value={form.assignee} onChange={(e) => set('assignee', e.target.value)}>
              <option value="">Unassigned — let the team pick it up</option>{members.map((m) => <option key={m.user._id} value={m.user._id}>{m.user.name}</option>)}
            </select>
          </Field>
          <Field label="Description" error={errors.description} className="full" htmlFor="b-desc">
            <textarea id="b-desc" className="textarea" value={form.description} maxLength={4000} onChange={(e) => set('description', e.target.value)} placeholder="What did you expect, and what happened instead?" />
          </Field>
          <Field label="Steps to reproduce" error={errors.steps} className="full" htmlFor="b-steps">
            <textarea id="b-steps" className="textarea" value={form.steps} maxLength={4000} onChange={(e) => set('steps', e.target.value)} placeholder={'1. Add an item to the cart\n2. Apply a coupon\n3. Look at the total'} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
