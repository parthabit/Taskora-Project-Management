import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { getErrorMessage, getFieldErrors } from '../services/api.js';
import { authService, projectService } from '../services/index.js';
import { Field, Logo } from '../components/ui.jsx';

function Showcase() {
  const cols = [
    { name: 'To Do', c: '#64748B', cards: [['Draft launch email', 'Medium'], ['Review pricing copy', 'Low']] },
    { name: 'In Progress', c: '#2F7DF6', cards: [['Build onboarding flow', 'High']] },
    { name: 'Completed', c: '#17A36B', cards: [['Brand refresh', 'Done'], ['Set up analytics', 'Done']] },
  ];
  return (
    <aside className="auth-aside" aria-hidden="true">
      <div className="row" style={{ gap: 11 }}><Logo size={36} /><span className="brand-name">Taskora</span></div>
      <div>
        <h2 className="auth-tag">Plan Smarter.<br />Work Better.<br />Achieve More.</h2>
        <p className="auth-sub">Projects, tasks, deadlines and teammates in one calm workspace.</p>
      </div>
      <div className="mini-board">
        {cols.map((col) => (
          <div className="mini-col" key={col.name}>
            <div className="mini-head"><i style={{ background: col.c }} />{col.name}</div>
            {col.cards.map(([t, p]) => (
              <div className="mini-card" key={t}>
                <span>{t}</span>
                <small style={{ color: p === 'Done' ? '#6fe3b2' : p === 'High' ? '#ffb27a' : '#aeb7d4' }}>{p === 'Done' ? <><Check size={11} /> Done</> : p}</small>
              </div>
            ))}
          </div>
        ))}
      </div>
    </aside>
  );
}

function PasswordInput({ id, value, onChange, error, autoComplete, placeholder }) {
  const [show, setShow] = useState(false);
  return (
    <div className="input-wrap">
      <input id={id} className={`input ${error ? 'has-error' : ''}`} type={show ? 'text' : 'password'} value={value} onChange={onChange} autoComplete={autoComplete} placeholder={placeholder} />
      <button type="button" className="icon-btn" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
    </div>
  );
}

const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!emailOk(form.email.trim())) next.email = 'Enter a valid email address.';
    if (!form.password) next.password = 'Enter your password.';
    if (Object.keys(next).length) return setErrors(next);
    setBusy(true); setFormError('');
    try {
      await login({ email: form.email, password: form.password });
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      setErrors(getFieldErrors(err)); setFormError(getErrorMessage(err)); setBusy(false);
    }
  };

  return (
    <div className="auth">
      <Showcase />
      <main className="auth-main">
        <form className="auth-form" onSubmit={submit} noValidate>
          <div className="auth-logo-mobile"><Logo /><span className="brand-name">Taskora</span></div>
          <h1>Welcome back</h1>
          <p className="muted">Sign in to pick up where you left off.</p>
          {formError && <div className="alert alert-error" role="alert">{formError}</div>}
          <Field label="Email" error={errors.email} htmlFor="email">
            <input id="email" className={`input ${errors.email ? 'has-error' : ''}`} type="email" value={form.email} onChange={set('email')} autoComplete="email" placeholder="you@company.com" autoFocus />
          </Field>
          <Field label="Password" error={errors.password} htmlFor="password">
            <PasswordInput id="password" value={form.password} onChange={set('password')} error={errors.password} autoComplete="current-password" />
          </Field>
          <p className="small" style={{ textAlign: 'right', marginTop: '-10px' }}><Link to="/forgot-password">Forgot password?</Link></p>
          <button className="btn btn-primary btn-block" style={{ height: 44 }} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <p className="muted small" style={{ textAlign: 'center' }}>New to Taskora? <Link to="/register">Create an account</Link></p>
        </form>
      </main>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const invitationToken = searchParams.get('invitation') || '';
  const invitedProject = searchParams.get('project') || '';
  const invitedEmail = searchParams.get('email') || '';
  const [form, setForm] = useState({ name: '', email: invitedEmail, password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };

  const rules = [
    ['At least 8 characters', form.password.length >= 8],
    ['Includes a letter', /[A-Za-z]/.test(form.password)],
    ['Includes a number', /\d/.test(form.password)],
  ];

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (form.name.trim().length < 2) next.name = 'Enter your name (at least 2 characters).';
    if (!emailOk(form.email.trim())) next.email = 'Enter a valid email address.';
    if (!rules.every(([, ok]) => ok)) next.password = 'Choose a password that meets all three rules.';
    if (!form.confirmPassword) next.confirmPassword = 'Re-enter your password.';
    else if (form.password !== form.confirmPassword) next.confirmPassword = 'Passwords do not match.';
    if (Object.keys(next).length) return setErrors(next);
    setBusy(true); setFormError('');
    try {
      await register({ name: form.name, email: form.email, password: form.password });
      if (invitationToken) {
        try {
          const accepted = await projectService.acceptInvitation(invitationToken);
          navigate(`/projects/${accepted.projectId}?workspace=${accepted.workspaceId}`, { replace: true });
        } catch {
          navigate(invitedProject ? `/projects/${invitedProject}` : '/', { replace: true });
        }
      } else {
        navigate('/', { replace: true });
      }
    } catch (err) {
      setErrors(getFieldErrors(err)); setFormError(getErrorMessage(err)); setBusy(false);
    }
  };

  return (
    <div className="auth">
      <Showcase />
      <main className="auth-main">
        <form className="auth-form" onSubmit={submit} noValidate>
          <div className="auth-logo-mobile"><Logo /><span className="brand-name">Taskora</span></div>
          <h1>Create your account</h1>
          <p className="muted">Start organising projects in under a minute.</p>
          {formError && <div className="alert alert-error" role="alert">{formError}</div>}
          <Field label="Full name" error={errors.name} htmlFor="name">
            <input id="name" className={`input ${errors.name ? 'has-error' : ''}`} value={form.name} onChange={set('name')} autoComplete="name" placeholder="Aarav Sen" autoFocus />
          </Field>
          <Field label="Work email" error={errors.email} htmlFor="email">
            <input id="email" className={`input ${errors.email ? 'has-error' : ''}`} type="email" value={form.email} onChange={set('email')} autoComplete="email" placeholder="you@company.com" />
          </Field>
          <Field label="Password" error={errors.password} htmlFor="password">
            <PasswordInput id="password" value={form.password} onChange={set('password')} error={errors.password} autoComplete="new-password" />
          </Field>
          <Field label="Re-enter password" error={errors.confirmPassword} htmlFor="confirmPassword">
            <PasswordInput id="confirmPassword" value={form.confirmPassword} onChange={set('confirmPassword')} error={errors.confirmPassword} autoComplete="new-password" />
          </Field>
          <ul className="rules">
            {rules.map(([t, ok]) => <li key={t} className={ok ? 'ok' : ''}><Check size={13} /> {t}</li>)}
          </ul>
          <button className="btn btn-primary btn-block" style={{ height: 44 }} disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
          <p className="muted small" style={{ textAlign: 'center' }}>Already have an account? <Link to="/login">Sign in</Link></p>
        </form>
      </main>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!emailOk(email.trim())) {
      setFieldError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    setError('');
    setFieldError('');
    try {
      await authService.forgotPassword({ email });
      setSent(true);
    } catch (err) {
      setFieldError(getFieldErrors(err).email || '');
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <Showcase />
      <main className="auth-main">
        <form className="auth-form" onSubmit={submit} noValidate>
          <div className="auth-logo-mobile"><Logo /><span className="brand-name">Taskora</span></div>
          <h1>Forgot password?</h1>
          <p className="muted">Enter your email and we’ll send a link to reset your password.</p>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          {sent ? (
            <div className="alert alert-info" role="status">If an account exists for that email, a password reset link has been sent.</div>
          ) : (
            <>
              <Field label="Email" error={fieldError} htmlFor="reset-email">
                <input id="reset-email" className={`input ${fieldError ? 'has-error' : ''}`} type="email" value={email} onChange={(e) => { setEmail(e.target.value); setFieldError(''); }} autoComplete="email" placeholder="you@company.com" autoFocus />
              </Field>
              <button className="btn btn-primary btn-block" style={{ height: 44 }} disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
            </>
          )}
          <p className="muted small" style={{ textAlign: 'center' }}><Link to="/login">Back to sign in</Link></p>
        </form>
      </main>
    </div>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const token = new URLSearchParams(window.location.search).get('token') || '';
  const [form, setForm] = useState({ password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => {
    setForm((current) => ({ ...current, [key]: e.target.value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const rules = [
    ['At least 8 characters', form.password.length >= 8],
    ['Includes a letter', /[A-Za-z]/.test(form.password)],
    ['Includes a number', /\d/.test(form.password)],
  ];

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!token) next.token = 'This reset link is invalid or has expired.';
    if (!rules.every(([, ok]) => ok)) next.password = 'Choose a password that meets all three rules.';
    if (!form.confirmPassword) next.confirmPassword = 'Re-enter your password.';
    else if (form.password !== form.confirmPassword) next.confirmPassword = 'Passwords do not match.';
    if (Object.keys(next).length) return setErrors(next);
    setBusy(true);
    setFormError('');
    try {
      await authService.resetPassword({ token, ...form });
      setDone(true);
    } catch (err) {
      setErrors(getFieldErrors(err));
      setFormError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <Showcase />
      <main className="auth-main">
        <form className="auth-form" onSubmit={submit} noValidate>
          <div className="auth-logo-mobile"><Logo /><span className="brand-name">Taskora</span></div>
          <h1>Reset your password</h1>
          <p className="muted">Choose a new password for your Taskora account.</p>
          {formError && <div className="alert alert-error" role="alert">{formError}</div>}
          {errors.token && <div className="alert alert-error" role="alert">{errors.token}</div>}
          {done ? (
            <>
              <div className="alert alert-info" role="status">Your password has been reset. Sign in with your new password.</div>
              <button type="button" className="btn btn-primary btn-block" onClick={() => navigate('/login', { replace: true })}>Go to sign in</button>
            </>
          ) : token ? (
            <>
              <Field label="New password" error={errors.password} htmlFor="new-password">
                <PasswordInput id="new-password" value={form.password} onChange={set('password')} error={errors.password} autoComplete="new-password" />
              </Field>
              <ul className="rules">
                {rules.map(([text, ok]) => <li key={text} className={ok ? 'ok' : ''}><Check size={13} /> {text}</li>)}
              </ul>
              <Field label="Re-enter new password" error={errors.confirmPassword} htmlFor="confirm-new-password">
                <PasswordInput id="confirm-new-password" value={form.confirmPassword} onChange={set('confirmPassword')} error={errors.confirmPassword} autoComplete="new-password" />
              </Field>
              <button className="btn btn-primary btn-block" style={{ height: 44 }} disabled={busy}>{busy ? 'Updating…' : 'Reset password'}</button>
            </>
          ) : (
            <p className="muted">This reset link is missing or invalid. <Link to="/forgot-password">Request another link</Link>.</p>
          )}
          {!done && <p className="muted small" style={{ textAlign: 'center' }}><Link to="/login">Back to sign in</Link></p>}
        </form>
      </main>
    </div>
  );
}
