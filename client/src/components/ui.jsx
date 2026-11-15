import { useEffect, useRef } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { STATUS_COLORS, PRIORITY_COLORS } from '../utils/constants.js';
import { initials, colorFromId } from '../utils/format.js';

export function Logo({ size = 34 }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#6D4AFF" />
      <path d="M19 22h26M32 22v22" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      <path d="M38 40l4 4 8-9" stroke="#8CF0C2" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export function Avatar({ user, size = 30, title, online }) {
  if (!user) return null;
  const name = user.name || '';
  const face = (
    <span
      className="avatar"
      title={title ?? name}
      style={{ width: size, height: size, fontSize: size * 0.4, background: user.avatarColor || colorFromId(user._id) }}
      aria-label={name}
    >
      {initials(name)}
    </span>
  );
  if (online === undefined) return face;
  const dot = Math.max(9, Math.round(size * 0.3));
  return (
    <span className="avatar-wrap">
      {face}
      <i className={`presence ${online ? 'on' : ''}`} style={{ width: dot, height: dot }} title={online ? 'Online' : 'Offline'} />
    </span>
  );
}

export const StatusBadge = ({ status }) => (
  <span className="badge" style={{ '--c': STATUS_COLORS[status] || '#64748B' }}>{status}</span>
);
export const PriorityBadge = ({ priority }) => (
  <span className="badge badge-plain" style={{ '--c': PRIORITY_COLORS[priority] || '#64748B' }}>{priority}</span>
);

export function ProgressBar({ value = 0, label }) {
  return (
    <div className={`progress ${value === 100 ? 'done' : ''}`} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label || 'Progress'}>
      <i style={{ width: `${value}%` }} />
    </div>
  );
}

export function Spinner() { return <span className="spinner" role="status" aria-label="Loading" />; }
export const PageLoader = () => <div className="page-loader"><Spinner /></div>;

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="empty">
      {Icon && <div className="empty-icon"><Icon size={26} /></div>}
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="empty">
      <div className="empty-icon" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}><AlertTriangle size={26} /></div>
      <h3>We couldn’t load this</h3>
      <p>{message}</p>
      {onRetry && <button className="btn" onClick={() => onRetry()}>Try again</button>}
    </div>
  );
}

export function Field({ label, error, hint, children, className = '', htmlFor }) {
  return (
    <div className={`field ${className}`}>
      {label && <label htmlFor={htmlFor}>{label}</label>}
      {children}
      {error ? <span className="field-error" role="alert">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </div>
  );
}

export function Modal({ title, onClose, children, footer, size = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.querySelector('input, select, textarea, button')?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${size}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
        {footer}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel = 'Delete', busy, onConfirm, onCancel }) {
  return (
    <Modal title={title} onClose={onCancel} size="modal-sm"
      footer={
        <div className="modal-foot" style={{ justifyContent: 'flex-end' }}>
          <button className="btn" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className="btn btn-danger" onClick={onConfirm} disabled={busy}>{busy ? 'Working…' : confirmLabel}</button>
        </div>
      }>
      <div className="modal-body"><p className="muted">{message}</p></div>
    </Modal>
  );
}

export function Skeleton({ h = 16, w = '100%', style }) {
  return <div className="skeleton" style={{ height: h, width: w, ...style }} />;
}

export function Pagination({ pagination, onPage }) {
  if (!pagination || pagination.pages <= 1) return null;
  return (
    <div className="row-between" style={{ marginTop: 16 }}>
      <span className="muted small">Page {pagination.page} of {pagination.pages} · {pagination.total} total</span>
      <div className="row">
        <button className="btn btn-sm" disabled={pagination.page <= 1} onClick={() => onPage(pagination.page - 1)}>Previous</button>
        <button className="btn btn-sm" disabled={pagination.page >= pagination.pages} onClick={() => onPage(pagination.page + 1)}>Next</button>
      </div>
    </div>
  );
}
