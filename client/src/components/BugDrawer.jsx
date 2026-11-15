import { useEffect, useState } from 'react';
import { MessageSquare, Trash2, UserCheck, X } from 'lucide-react';
import { Avatar, ConfirmDialog, ErrorState, PageLoader } from './ui.jsx';
import { SeverityBadge, BugStatusBadge } from './BugBadges.jsx';
import { bugService } from '../services/index.js';
import { getErrorMessage } from '../services/api.js';
import { useRealtimeEvents } from '../context/RealtimeContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { BUG_SEVERITIES, BUG_STATUSES } from '../utils/constants.js';
import { relativeTime } from '../utils/date.js';

export default function BugDrawer({ bugId, onClose, onChanged }) {
  const { user } = useAuth();
  const { members, myRole } = useWorkspace();
  const toast = useToast();
  const [bug, setBug] = useState(null);
  const [error, setError] = useState('');
  const [assignee, setAssignee] = useState('');
  const [note, setNote] = useState('');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = (silent = false) =>
    bugService.get(bugId).then((b) => { setBug(b); if (!silent) setAssignee(b.assignee?._id || ''); }).catch((e) => setError(getErrorMessage(e)));

  useEffect(() => { setBug(null); setError(''); load(); }, [bugId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !confirmDelete && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, confirmDelete]);

  // Someone else changed this bug while the panel is open: pull the fresh copy.
  useRealtimeEvents((type, d) => {
    if (type === 'bug.deleted' && d.bugId === bugId) { toast.error('This bug was deleted.'); onClose(); }
    else if ((d?.bug?._id === bugId) || type === 'bug.refresh') load(true);
  });

  const run = async (key, fn, message) => {
    setBusy(key);
    try { const next = await fn(); setBug(next); setAssignee(next.assignee?._id || ''); onChanged?.(); if (message) toast.success(message); return true; }
    catch (e) { toast.error(getErrorMessage(e)); return false; }
    finally { setBusy(''); }
  };

  const canDelete = bug && (['owner', 'admin'].includes(myRole) || bug.reporter?._id === user._id);
  const currentAssignee = bug?.assignee?._id || '';
  const assignChanged = assignee !== currentAssignee;

  return (
    <div className="drawer-wrap" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Bug details">
        {error ? <div style={{ padding: 24 }}><ErrorState message={error} onRetry={() => { setError(''); load(); }} /></div> : !bug ? <PageLoader /> : (
          <>
            <header className="drawer-head">
              <div className="grow">
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <span className="bug-id">BUG-{bug.number}</span><SeverityBadge severity={bug.severity} /><BugStatusBadge status={bug.status} />
                </div>
                <h2 style={{ marginTop: 8 }}>{bug.title}</h2>
                <p className="small muted" style={{ marginTop: 4 }}>
                  {bug.project?.name} · reported by {bug.reporter?.name} {relativeTime(bug.createdAt)}
                </p>
              </div>
              <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
            </header>

            <div className="drawer-body">
              <section className="assign-box">
                <div className="row" style={{ gap: 8 }}><UserCheck size={16} /><strong>Assigned to</strong></div>
                <div className="assign-row">
                  <select className="select" aria-label="Assign to" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                    <option value="">Unassigned</option>
                    {members.map((m) => <option key={m.user._id} value={m.user._id}>{m.user.name}{m.user._id === user._id ? ' (you)' : ''}</option>)}
                  </select>
                  <button className="btn btn-primary" disabled={!assignChanged || busy === 'assign'}
                    onClick={async () => { if (await run('assign', () => bugService.assign(bugId, { assignee: assignee || null, note }), assignee ? 'Bug assigned.' : 'Bug unassigned.')) setNote(''); }}>
                    {busy === 'assign' ? 'Saving…' : assignee && currentAssignee ? 'Hand over' : assignee ? 'Assign' : 'Unassign'}
                  </button>
                </div>
                {assignChanged && (
                  <input className="input" style={{ marginTop: 8 }} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)}
                    placeholder="Add a note for them (optional) — what you found, where to look" aria-label="Hand-over note" />
                )}
                {!assignChanged && bug.assignee && <div className="row small muted" style={{ marginTop: 8, gap: 8 }}><Avatar user={bug.assignee} size={22} /> {bug.assignee._id === user._id ? 'You are working on this' : `${bug.assignee.name} is working on this`}</div>}
              </section>

              <div className="form-grid">
                <div className="field"><label htmlFor="d-status">Status</label>
                  <select id="d-status" className="select" value={bug.status} disabled={busy === 'status'} onChange={(e) => run('status', () => bugService.update(bugId, { status: e.target.value }), `Marked ${e.target.value}.`)}>
                    {BUG_STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </select></div>
                <div className="field"><label htmlFor="d-sev">Severity</label>
                  <select id="d-sev" className="select" value={bug.severity} disabled={busy === 'severity'} onChange={(e) => run('severity', () => bugService.update(bugId, { severity: e.target.value }), 'Severity updated.')}>
                    {BUG_SEVERITIES.map((s) => <option key={s}>{s}</option>)}
                  </select></div>
              </div>

              {bug.description && <section><h3>Description</h3><p className="prewrap">{bug.description}</p></section>}
              {bug.steps && <section><h3>Steps to reproduce</h3><p className="prewrap steps">{bug.steps}</p></section>}

              <section>
                <h3 style={{ marginBottom: 12 }}>Timeline</h3>
                <ul className="timeline">
                  {[...bug.timeline].reverse().map((t) => (
                    <li key={t._id} className={t.type}>
                      <Avatar user={t.user} size={26} />
                      <div className="grow">
                        {t.type === 'comment'
                          ? <><div className="small"><strong>{t.user?.name}</strong> <span className="faint">commented · {relativeTime(t.at)}</span></div><p className="comment">{t.message}</p></>
                          : <div className="small"><strong>{t.user?.name}</strong> {t.message} <span className="faint">· {relativeTime(t.at)}</span></div>}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            <footer className="drawer-foot">
              <div className="row" style={{ alignItems: 'flex-start' }}>
                <textarea className="textarea" style={{ minHeight: 44, height: 44 }} rows={1} value={comment} maxLength={1000} aria-label="Add a comment" placeholder="Write a comment…"
                  onChange={(e) => setComment(e.target.value)} />
                <button className="btn" disabled={!comment.trim() || busy === 'comment'}
                  onClick={async () => { if (await run('comment', () => bugService.comment(bugId, comment.trim()))) setComment(''); }}><MessageSquare size={16} /> Comment</button>
              </div>
              {canDelete && <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)', alignSelf: 'flex-start' }} onClick={() => setConfirmDelete(true)}><Trash2 size={15} /> Delete bug</button>}
            </footer>
          </>
        )}
      </aside>
      {confirmDelete && (
        <ConfirmDialog title="Delete this bug?" message={`BUG-${bug.number} and its timeline will be removed for everyone.`} busy={busy === 'delete'}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={async () => {
            setBusy('delete');
            try { await bugService.remove(bugId); toast.success('Bug deleted.'); onChanged?.(); onClose(); }
            catch (e) { toast.error(getErrorMessage(e)); setBusy(''); setConfirmDelete(false); }
          }} />
      )}
    </div>
  );
}
