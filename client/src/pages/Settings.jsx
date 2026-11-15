import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, KeyRound, LogOut, Palette, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { authService } from '../services/index.js';
import { getErrorMessage, getFieldErrors } from '../services/api.js';
import { Avatar, Field } from '../components/ui.jsx';

function Section({ icon: Icon, title, desc, children }) {
  return (
    <section className="card card-pad settings-section">
      <div className="settings-intro"><span className="stat-icon" style={{ '--c': '#6D4AFF' }}><Icon size={18} /></span><div><h2>{title}</h2><p className="muted small">{desc}</p></div></div>
      <div>{children}</div>
    </section>
  );
}

function ProfileForm() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ name: user.name, jobTitle: user.profile?.jobTitle || '', location: user.profile?.location || '', bio: user.profile?.bio || '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };
  const submit = async (e) => {
    e.preventDefault();
    if (form.name.trim().length < 2) return setErrors({ name: 'Name must be at least 2 characters.' });
    setBusy(true);
    try {
      const d = await authService.updateProfile({ name: form.name, profile: { jobTitle: form.jobTitle, location: form.location, bio: form.bio } });
      setUser(d.user); toast.success('Profile saved.');
    } catch (err) { const f = getFieldErrors(err); setErrors({ name: f.name, jobTitle: f['profile.jobTitle'], location: f['profile.location'], bio: f['profile.bio'] }); toast.error(getErrorMessage(err)); }
    setBusy(false);
  };
  return (
    <form onSubmit={submit} noValidate className="stack" style={{ gap: 14 }}>
      <div className="row" style={{ gap: 14 }}><Avatar user={user} size={56} /><div><div style={{ fontWeight: 600 }}>{user.email}</div><div className="small faint">Email can’t be changed here.</div></div></div>
      <div className="form-grid">
        <Field label="Full name" error={errors.name} htmlFor="s-name"><input id="s-name" className={`input ${errors.name ? 'has-error' : ''}`} value={form.name} maxLength={60} onChange={set('name')} /></Field>
        <Field label="Job title" error={errors.jobTitle} htmlFor="s-job"><input id="s-job" className="input" value={form.jobTitle} maxLength={80} onChange={set('jobTitle')} placeholder="Product manager" /></Field>
        <Field label="Location" error={errors.location} htmlFor="s-loc" className="full"><input id="s-loc" className="input" value={form.location} maxLength={80} onChange={set('location')} placeholder="Kolkata, India" /></Field>
        <Field label="About you" error={errors.bio} htmlFor="s-bio" className="full"><textarea id="s-bio" className="textarea" value={form.bio} maxLength={400} onChange={set('bio')} /></Field>
      </div>
      <div><button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button></div>
    </form>
  );
}

function PasswordForm() {
  const { setUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };
  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.currentPassword) next.currentPassword = 'Enter your current password.';
    if (form.newPassword.length < 8 || !/[A-Za-z]/.test(form.newPassword) || !/\d/.test(form.newPassword)) next.newPassword = 'Use 8+ characters with at least one letter and one number.';
    if (form.confirm !== form.newPassword) next.confirm = 'Passwords don’t match.';
    if (Object.keys(next).length) return setErrors(next);
    setBusy(true);
    try {
      const d = await authService.changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword });
      setUser(d.user); setForm({ currentPassword: '', newPassword: '', confirm: '' }); toast.success('Password updated. Other devices were signed out.');
    } catch (err) { setErrors(getFieldErrors(err)); toast.error(getErrorMessage(err)); }
    setBusy(false);
  };
  return (
    <form onSubmit={submit} noValidate className="stack" style={{ gap: 14, maxWidth: 420 }}>
      <Field label="Current password" error={errors.currentPassword} htmlFor="pw-cur"><input id="pw-cur" type="password" autoComplete="current-password" className={`input ${errors.currentPassword ? 'has-error' : ''}`} value={form.currentPassword} onChange={set('currentPassword')} /></Field>
      <Field label="New password" error={errors.newPassword} htmlFor="pw-new"><input id="pw-new" type="password" autoComplete="new-password" className={`input ${errors.newPassword ? 'has-error' : ''}`} value={form.newPassword} onChange={set('newPassword')} /></Field>
      <Field label="Confirm new password" error={errors.confirm} htmlFor="pw-conf"><input id="pw-conf" type="password" autoComplete="new-password" className={`input ${errors.confirm ? 'has-error' : ''}`} value={form.confirm} onChange={set('confirm')} /></Field>
      <div><button className="btn btn-primary" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button></div>
    </form>
  );
}

const NOTIFS = [
  ['assignments', 'Task assignments', 'When someone assigns a task to you'],
  ['deadlines', 'Deadline reminders', 'When your tasks are due soon or overdue'],
  ['weeklyDigest', 'Weekly digest', 'A summary of your projects every Monday'],
];

export default function Settings() {
  const { user, setUser, logout } = useAuth();
  const { preference, setPreference } = useTheme();
  const toast = useToast();
  const navigate = useNavigate();
  const prefs = user.preferences || {};

  const save = async (patch, message) => {
    try { const d = await authService.updateProfile({ preferences: patch }); setUser(d.user); toast.success(message); }
    catch (err) { toast.error(getErrorMessage(err)); }
  };
  const chooseTheme = (t) => { setPreference(t); save({ theme: t }, 'Theme saved.'); };

  return (
    <>
      <div className="page-head"><div><h1>Settings</h1><p>Manage your profile, appearance and security.</p></div></div>
      <div className="stack" style={{ gap: 18, maxWidth: 900 }}>
        <Section icon={UserRound} title="Profile" desc="How you appear to teammates."><ProfileForm /></Section>
        <Section icon={Palette} title="Appearance" desc="Choose how Taskora looks on this device.">
          <div className="theme-options" role="radiogroup" aria-label="Theme">
            {[['light', 'Light'], ['dark', 'Dark'], ['system', 'Match system']].map(([k, label]) => (
              <button key={k} role="radio" aria-checked={preference === k} className={`theme-opt ${preference === k ? 'on' : ''}`} onClick={() => chooseTheme(k)}>
                <span className={`theme-preview ${k}`} /><span>{label}</span>
              </button>
            ))}
          </div>
        </Section>
        <Section icon={Bell} title="Notifications" desc="Choose what Taskora should tell you about.">
          <ul className="list">
            {NOTIFS.map(([k, title, desc]) => (
              <li key={k}>
                <div className="list-main"><span style={{ fontWeight: 600 }}>{title}</span><span className="small faint">{desc}</span></div>
                <label className="switch"><input type="checkbox" role="switch" aria-label={title} checked={Boolean(prefs.notifications?.[k])} onChange={(e) => save({ notifications: { [k]: e.target.checked } }, 'Preference saved.')} /><span /></label>
              </li>
            ))}
          </ul>
        </Section>
        <Section icon={KeyRound} title="Password" desc="Changing it signs you out everywhere else."><PasswordForm /></Section>
        <Section icon={LogOut} title="Sign out" desc="End your session on this device.">
          <button className="btn" onClick={async () => { await logout(); navigate('/login', { replace: true }); }}><LogOut size={16} /> Sign out</button>
        </Section>
      </div>
    </>
  );
}
