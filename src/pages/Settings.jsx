import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Database,
  KeyRound,
  LogOut,
  Moon,
  Palette,
  RefreshCw,
  Save,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { isDemoMode } from '../data/db';
import { demoDb } from '../data/demoDb';
import { validateEmail } from '../lib/utils';
import { Avatar, Badge, Button, Card, Field } from '../components/ui';

export default function Settings() {
  const { profile, updateProfile, updatePassword, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    full_name: profile?.full_name || '',
    phone: profile?.phone || '',
    target_year: profile?.target_year || 2027,
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [password, setPassword] = useState({ next: '', confirm: '' });
  const [passwordErrors, setPasswordErrors] = useState({});
  const [changing, setChanging] = useState(false);

  useEffect(() => {
    setForm({
      full_name: profile?.full_name || '',
      phone: profile?.phone || '',
      target_year: profile?.target_year || 2027,
    });
  }, [profile]);

  const saveProfile = async (event) => {
    event.preventDefault();
    const next = {};
    if (String(form.full_name).trim().length < 3) next.full_name = 'Enter your full name.';
    if (form.phone && String(form.phone).replace(/\D/g, '').length < 8) next.phone = 'Enter a valid phone number.';
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      await updateProfile({
        full_name: String(form.full_name).trim(),
        phone: form.phone || null,
        target_year: Number(form.target_year) || null,
      });
      toast.success('Profile updated.');
    } catch (error) {
      toast.error(error.message || 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    const next = {};
    if (password.next.length < 8) next.next = 'Use at least 8 characters.';
    if (password.next !== password.confirm) next.confirm = 'Passwords do not match.';
    setPasswordErrors(next);
    if (Object.keys(next).length) return;

    setChanging(true);
    try {
      await updatePassword(password.next);
      setPassword({ next: '', confirm: '' });
      toast.success('Password changed.');
    } catch (error) {
      toast.error(error.message || 'Could not change your password.');
    } finally {
      setChanging(false);
    }
  };

  const resetDemo = () => {
    demoDb.resetDemoData();
    toast.success('Demo data reset. Sign in again to start fresh.');
    setTimeout(() => {
      signOut().finally(() => navigate('/login'));
    }, 600);
  };

  return (
    <div className="stack" style={{ maxWidth: 960 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1>Settings</h1>
          <p className="hint">Profile, account, appearance and password.</p>
        </div>
        <Badge tone={isDemoMode ? 'warn' : 'success'}>
          <Database size={12} /> {isDemoMode ? 'Demo data store' : 'Supabase connected'}
        </Badge>
      </div>

      <Card>
        <div className="card-head">
          <h3>Profile</h3>
          <div className="right">
            <Badge tone="brand">{profile?.role}</Badge>
          </div>
        </div>
        <div className="card-body">
          <div className="row" style={{ gap: 14, marginBottom: 20 }}>
            <Avatar name={profile?.full_name} size={54} />
            <div>
              <div style={{ fontWeight: 600 }}>{profile?.full_name}</div>
              <div className="hint">{profile?.email}</div>
            </div>
          </div>
          <form onSubmit={saveProfile}>
            <div className="form-grid">
              <Field label="Full name" required error={errors.full_name}>
                <input
                  className="input"
                  value={form.full_name}
                  onChange={(event) => setForm((prev) => ({ ...prev, full_name: event.target.value }))}
                />
              </Field>
              <Field label="Phone" error={errors.phone} hint="Optional — used for exam reminders.">
                <input
                  className="input"
                  value={form.phone}
                  onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))}
                  placeholder="+91 98765 43210"
                />
              </Field>
              {profile?.role === 'student' ? (
                <Field label="Target year">
                  <select
                    className="select"
                    value={form.target_year}
                    onChange={(event) => setForm((prev) => ({ ...prev, target_year: event.target.value }))}
                  >
                    {[2027, 2028, 2029, 2030].map((year) => (
                      <option key={year} value={year}>
                        NEET {year}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : null}
            </div>
            <Button type="submit" variant="primary" icon={Save} loading={saving}>
              Save changes
            </Button>
          </form>
        </div>
      </Card>

      <Card>
        <div className="card-head">
          <h3>Account</h3>
        </div>
        <div className="card-body stack">
          <div className="row between wrap" style={{ gap: 12 }}>
            <div>
              <div className="label">Email address</div>
              <div className="small">{profile?.email}</div>
              <p className="hint" style={{ marginTop: 4 }}>
                {isDemoMode
                  ? 'Demo accounts keep the email they were created with.'
                  : 'Change your email from the Supabase account settings email flow.'}
              </p>
            </div>
            <Badge tone={validateEmail(profile?.email) ? 'success' : 'warn'}>
              <ShieldCheck size={12} /> Verified
            </Badge>
          </div>
          <div className="divider" />
          <form onSubmit={changePassword}>
            <div className="row" style={{ gap: 8, marginBottom: 14 }}>
              <KeyRound size={15} />
              <b style={{ fontSize: 13.5 }}>Password</b>
            </div>
            <div className="form-grid">
              <Field label="New password" required error={passwordErrors.next} hint="At least 8 characters.">
                <input
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  value={password.next}
                  onChange={(event) => setPassword((prev) => ({ ...prev, next: event.target.value }))}
                />
              </Field>
              <Field label="Confirm new password" required error={passwordErrors.confirm}>
                <input
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  value={password.confirm}
                  onChange={(event) => setPassword((prev) => ({ ...prev, confirm: event.target.value }))}
                />
              </Field>
            </div>
            <Button type="submit" variant="outline" icon={KeyRound} loading={changing}>
              Update password
            </Button>
          </form>
        </div>
      </Card>

      <Card>
        <div className="card-head">
          <h3>Appearance</h3>
          <div className="right">
            <Palette size={15} className="muted" />
          </div>
        </div>
        <div className="card-body">
          <p className="hint" style={{ marginBottom: 14 }}>
            The theme is saved on this device and restored on every visit.
          </p>
          <div className="grid-2">
            <button
              className={`answer-row ${theme === 'dark' ? 'picked' : ''}`}
              onClick={() => setTheme('dark')}
              type="button"
            >
              <Moon size={18} />
              <div className="grow">
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>Dark</div>
                <div className="hint" style={{ fontSize: 12 }}>
                  Deep navy surfaces with purple accents
                </div>
              </div>
              {theme === 'dark' ? <Badge tone="brand">Active</Badge> : null}
            </button>
            <button
              className={`answer-row ${theme === 'light' ? 'picked' : ''}`}
              onClick={() => setTheme('light')}
              type="button"
            >
              <Sun size={18} />
              <div className="grow">
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>Light</div>
                <div className="hint" style={{ fontSize: 12 }}>
                  Clean white and soft grey surfaces
                </div>
              </div>
              {theme === 'light' ? <Badge tone="brand">Active</Badge> : null}
            </button>
          </div>
        </div>
      </Card>

      <Card>
        <div className="card-head">
          <h3>Session</h3>
        </div>
        <div className="card-body stack">
          <div className="row between wrap" style={{ gap: 12 }}>
            <div>
              <div className="label">Sign out of this device</div>
              <p className="hint">Your session will end and you will return to the sign-in screen.</p>
            </div>
            <Button
              variant="outline"
              icon={LogOut}
              onClick={async () => {
                await signOut();
                navigate('/login', { replace: true });
              }}
            >
              Sign out
            </Button>
          </div>

          {isDemoMode ? (
            <>
              <div className="divider" />
              <div className="row between wrap" style={{ gap: 12 }}>
                <div>
                  <div className="label">Reset demo data</div>
                  <p className="hint">
                    Restores the seeded questions, tests and student accounts stored in this browser.
                  </p>
                </div>
                <Button variant="danger" icon={RefreshCw} onClick={resetDemo}>
                  Reset demo
                </Button>
              </div>
            </>
          ) : null}
        </div>
      </Card>

      <p className="hint row" style={{ gap: 6, justifyContent: 'center' }}>
        <User size={13} /> NEETVerse 2.0 · signed in as {profile?.email}
      </p>
    </div>
  );
}
