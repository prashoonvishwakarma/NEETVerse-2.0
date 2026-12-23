import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import AuthShell from './AuthShell';
import { Button, Field } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { isDemoMode } from '../../data/db';
import { validateEmail } from '../../lib/utils';

export default function Signup() {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [form, setForm] = useState({ full_name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');

  const update = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (String(form.full_name).trim().length < 3) nextErrors.full_name = 'Enter your full name.';
    if (!validateEmail(form.email)) nextErrors.email = 'Enter a valid email address.';
    if (form.password.length < 8) nextErrors.password = 'Use at least 8 characters.';
    if (form.password !== form.confirm) nextErrors.confirm = 'Passwords do not match.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setLoading(true);
    setFormError('');
    try {
      const result = await signUp({
        email: form.email,
        password: form.password,
        full_name: form.full_name,
      });
      if (result?.needsEmailConfirmation) {
        setPendingEmail(form.email);
      } else {
        toast.success('Account created. Welcome to NEETVerse.');
        navigate('/app', { replace: true });
      }
    } catch (error) {
      setFormError(error.message || 'Could not create your account.');
    } finally {
      setLoading(false);
    }
  };

  if (pendingEmail) {
    return (
      <AuthShell
        title="Check your inbox"
        subtitle={`We sent a confirmation link to ${pendingEmail}. Confirm it, then sign in.`}
        footer={<Link className="link" to="/login">Back to sign in</Link>}
      >
        <div className="demo-note" style={{ marginTop: 0 }}>
          Your account is created as a <b>student</b>. An administrator can promote a student to admin
          from the Students section.
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Free for students. Admins are added by an existing administrator."
      footer={
        <>
          Already have an account? <Link className="link" to="/login">Sign in</Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate>
        <Field label="Full name" required error={errors.full_name}>
          <input className="input" value={form.full_name} onChange={update('full_name')} placeholder="Aarav Mehta" />
        </Field>
        <Field label="Email address" required error={errors.email}>
          <input
            className="input"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={update('email')}
            placeholder="you@example.com"
          />
        </Field>
        <Field label="Password" required error={errors.password} hint="At least 8 characters.">
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={update('password')}
            placeholder="••••••••"
          />
        </Field>
        <Field label="Confirm password" required error={errors.confirm}>
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            value={form.confirm}
            onChange={update('confirm')}
            placeholder="••••••••"
          />
        </Field>

        {formError ? (
          <div className="badge badge-danger" style={{ padding: '9px 12px', marginBottom: 14, width: '100%' }}>
            {formError}
          </div>
        ) : null}

        <Button variant="primary" className="btn-block" type="submit" loading={loading}>
          Create account <ArrowRight size={16} />
        </Button>
      </form>

      {isDemoMode ? (
        <div className="demo-note">
          Demo mode keeps accounts in this browser only. In Supabase mode, enable email confirmation
          and new students land in the <code>profiles</code> table automatically.
        </div>
      ) : null}
    </AuthShell>
  );
}
