import { useState } from 'react';
import { Modal, Field } from './ui.jsx';
import { projectService } from '../services/index.js';
import { getErrorMessage, getFieldErrors } from '../services/api.js';
import { PROJECT_STATUSES, PRIORITIES } from '../utils/constants.js';
import { toDateInput } from '../utils/date.js';
import { useToast } from '../context/ToastContext.jsx';

export default function ProjectForm({ project, workspaceId, onSaved, onClose }) {
  const editing = Boolean(project?._id);
  const toast = useToast();
  const [form, setForm] = useState({
    name: project?.name || '', description: project?.description || '', status: project?.status || 'Planning',
    priority: project?.priority || 'Medium', startDate: toDateInput(project?.startDate), deadline: toDateInput(project?.deadline),
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (form.name.trim().length < 2) next.name = 'Project name must be at least 2 characters.';
    if (form.startDate && form.deadline && form.deadline < form.startDate) next.deadline = 'The deadline cannot be before the start date.';
    if (Object.keys(next).length) return setErrors(next);

    setBusy(true); setFormError('');
    const body = { ...form, startDate: form.startDate || null, deadline: form.deadline || null };
    try {
      const saved = editing ? await projectService.update(project._id, body) : await projectService.create({ ...body, workspace: workspaceId });
      toast.success(editing ? 'Project updated.' : 'Project created.');
      onSaved(saved);
      onClose();
    } catch (err) {
      setErrors(getFieldErrors(err)); setFormError(getErrorMessage(err)); setBusy(false);
    }
  };

  return (
    <Modal title={editing ? 'Edit project' : 'New project'} onClose={onClose}
      footer={
        <div className="modal-foot" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" form="project-form" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create project'}</button>
        </div>
      }>
      <form id="project-form" className="modal-body" onSubmit={submit} noValidate>
        {formError && <div className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{formError}</div>}
        <div className="form-grid">
          <Field label="Project name" error={errors.name} className="full" htmlFor="p-name">
            <input id="p-name" className={`input ${errors.name ? 'has-error' : ''}`} value={form.name} maxLength={80} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Website relaunch" autoFocus />
          </Field>
          <Field label="Description" error={errors.description} className="full" htmlFor="p-desc">
            <textarea id="p-desc" className="textarea" value={form.description} maxLength={2000} onChange={(e) => set('description', e.target.value)} placeholder="What is this project about?" />
          </Field>
          <Field label="Status" htmlFor="p-status">
            <select id="p-status" className="select" value={form.status} onChange={(e) => set('status', e.target.value)}>{PROJECT_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
          </Field>
          <Field label="Priority" htmlFor="p-priority">
            <select id="p-priority" className="select" value={form.priority} onChange={(e) => set('priority', e.target.value)}>{PRIORITIES.map((s) => <option key={s}>{s}</option>)}</select>
          </Field>
          <Field label="Start date" error={errors.startDate} htmlFor="p-start">
            <input id="p-start" type="date" className="input" value={form.startDate} onChange={(e) => set('startDate', e.target.value)} />
          </Field>
          <Field label="Deadline" error={errors.deadline} htmlFor="p-deadline">
            <input id="p-deadline" type="date" className={`input ${errors.deadline ? 'has-error' : ''}`} value={form.deadline} min={form.startDate || undefined} onChange={(e) => set('deadline', e.target.value)} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
