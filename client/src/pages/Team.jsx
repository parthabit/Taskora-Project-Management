import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Plus, UserMinus, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { taskService, workspaceService } from '../services/index.js';
import { getErrorMessage, getFieldErrors } from '../services/api.js';
import { Avatar, ConfirmDialog, Field, Modal, PageLoader } from '../components/ui.jsx';
import { plural } from '../utils/format.js';

function NameModal({ title, initial = '', label, cta, onSubmit, onClose }) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError('Enter at least 2 characters.');
    setBusy(true);
    try { await onSubmit(name.trim()); onClose(); } catch (err) { setError(getErrorMessage(err)); setBusy(false); }
  };
  return (
    <Modal title={title} onClose={onClose} size="modal-sm"
      footer={<div className="modal-foot" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Cancel</button><button type="submit" form="name-form" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : cta}</button></div>}>
      <form id="name-form" className="modal-body" onSubmit={submit} noValidate>
        <Field label={label} error={error} htmlFor="ws-name"><input id="ws-name" className={`input ${error ? 'has-error' : ''}`} value={name} maxLength={60} onChange={(e) => { setName(e.target.value); setError(''); }} autoFocus /></Field>
      </form>
    </Modal>
  );
}

export default function Team() {
  const { user } = useAuth();
  const { detail, currentId, setCurrentId, refresh, myRole } = useWorkspace();
  const toast = useToast();
  const { online } = useRealtime();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('member');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(null);
  const [removing, setRemoving] = useState(null);
  const manager = myRole === 'owner' || myRole === 'admin';

  // Task counts per member, from the workspace's open tasks.
  const tasks = useFetch(() => taskService.list({ workspace: currentId, limit: 200 }), [currentId, detail?.members?.length], { enabled: Boolean(currentId) });
  const counts = {};
  for (const t of tasks.data?.data || []) {
    if (!t.assignee) continue;
    const c = (counts[t.assignee._id] ||= { open: 0, done: 0 });
    t.status === 'Completed' ? (c.done += 1) : (c.open += 1);
  }

  if (!detail) return <PageLoader />;

  const add = async (e) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setErrors({ email: 'Enter a valid email address.' });
    setBusy(true); setErrors({});
    try {
      await workspaceService.addMember(currentId, { email, role });
      toast.success('Member added.'); setEmail(''); await refresh();
    } catch (err) { setErrors({ email: getFieldErrors(err).email || getErrorMessage(err) }); }
    setBusy(false);
  };

  const remove = async () => {
    setBusy(true);
    try {
      await workspaceService.removeMember(currentId, removing.user._id);
      toast.success(removing.user._id === user._id ? 'You left the workspace.' : 'Member removed.');
      setRemoving(null);
      await refresh();
    } catch (err) { toast.error(getErrorMessage(err)); setRemoving(null); }
    setBusy(false);
  };

  return (
    <>
      <div className="page-head">
        <div><h1>Team</h1><p>People in <strong>{detail.name}</strong> can see its projects and be assigned tasks.</p></div>
        <div className="row">
          {manager && <button className="btn" onClick={() => setModal('rename')}><Pencil size={15} /> Rename</button>}
          <button className="btn" onClick={() => setModal('create')}><Plus size={16} /> New workspace</button>
        </div>
      </div>

      <div className="grid-detail">
        <section className="card">
          <div className="card-pad" style={{ paddingBottom: 6 }}><h2>{plural(detail.members.length, 'member')}</h2></div>
          <ul className="list members">
            {detail.members.map((m) => {
              const c = counts[m.user._id] || { open: 0, done: 0 };
              return (
                <li key={m.user._id}>
                  <Avatar user={m.user} size={40} online={online.has(m.user._id)} />
                  <div className="list-main">
                    <span style={{ fontWeight: 600 }}>{m.user.name}{m.user._id === user._id && <span className="faint"> (you)</span>}</span>
                    <span className="small faint truncate">{m.user.profile?.jobTitle || m.user.email}</span>
                  </div>
                  <span className="chip" style={{ textTransform: 'capitalize' }}>{m.role}</span>
                  <Link className="small hide-sm" to={`/tasks?assignee=${m.user._id}`}>{c.open} open · {c.done} done</Link>
                  {((manager && m.role !== 'owner' && !(myRole === 'admin' && m.role === 'admin')) || (m.user._id === user._id && m.role !== 'owner')) && (
                    <button className="icon-btn" aria-label={m.user._id === user._id ? 'Leave workspace' : `Remove ${m.user.name}`} onClick={() => setRemoving(m)}><UserMinus size={17} /></button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="card card-pad">
          <h2 style={{ marginBottom: 4 }}>Add a teammate</h2>
          <p className="muted small" style={{ marginBottom: 14 }}>They need a Taskora account first. Add them by the email they signed up with.</p>
          {manager ? (
            <form className="stack" onSubmit={add} noValidate>
              <Field label="Email" error={errors.email} htmlFor="m-email"><input id="m-email" type="email" className={`input ${errors.email ? 'has-error' : ''}`} value={email} onChange={(e) => { setEmail(e.target.value); setErrors({}); }} placeholder="teammate@company.com" /></Field>
              <Field label="Role" htmlFor="m-role" hint="Admins can manage members and any project.">
                <select id="m-role" className="select" value={role} onChange={(e) => setRole(e.target.value)}><option value="member">Member</option><option value="admin">Admin</option></select>
              </Field>
              <button className="btn btn-primary" disabled={busy}><UserPlus size={16} /> Add to workspace</button>
            </form>
          ) : <p className="muted small">Only workspace owners and admins can add members.</p>}
        </aside>
      </div>

      {modal === 'create' && <NameModal title="New workspace" label="Workspace name" cta="Create workspace" onClose={() => setModal(null)}
        onSubmit={async (name) => { const w = await workspaceService.create(name); await refresh(); setCurrentId(w._id); toast.success('Workspace created.'); }} />}
      {modal === 'rename' && <NameModal title="Rename workspace" label="Workspace name" initial={detail.name} cta="Save" onClose={() => setModal(null)}
        onSubmit={async (name) => { await workspaceService.rename(currentId, name); await refresh(); toast.success('Workspace renamed.'); }} />}
      {removing && <ConfirmDialog title={removing.user._id === user._id ? 'Leave this workspace?' : `Remove ${removing.user.name}?`} confirmLabel={removing.user._id === user._id ? 'Leave' : 'Remove'} busy={busy}
        message={removing.user._id === user._id ? 'You will lose access to its projects and tasks.' : 'They will lose access to this workspace and their tasks will become unassigned.'} onConfirm={remove} onCancel={() => setRemoving(null)} />}
    </>
  );
}
