import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import AuthShell from './AuthShell';
import { Button, Field } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { isDemoMode } from '../../data/db';
import { validateEmail } from '../../lib/utils';

export default function Login() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!validateEmail(email)) nextErrors.email = 'Enter a valid email address.';
    if (!password) nextErrors.password = 'Enter your password.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setLoading(true);
    setFormError('');
    try {
      const profile = await signIn({ email, password });
      toast.success(`Welcome back, ${String(profile.full_name).split(' ')[0]}.`);
      const from = location.state?.from;
      const fallback = profile.role === 'admin' ? '/admin' : '/app';
      navigate(from && from !== '/login' ? from : fallback, { replace: true });
    } catch (error) {
      setFormError(error.message || 'Could not sign you in.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (role) => {
    setEmail(role === 'admin' ? 'admin@neetverse.app' : 'aarav@neetverse.app');
    setPassword(role === 'admin' ? 'Admin@123' : 'Student@123');
    setErrors({});
    setFormError('');
  };

  return (
    <AuthShell
      title="Sign in"
      subtitle="Pick up where you left off — your tests, results and question bank."
      footer={
        <>
          New here? <Link className="link" to="/signup">Create an account</Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate>
        <Field label="Email address" required error={errors.email}>
          <input
            className="input"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>

        <Field label="Password" required error={errors.password}>
          <div style={{ position: 'relative' }}>
            <input
              className="input"
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ paddingRight: 44 }}
            />
            <button
              type="button"
              className="modal-x"
              onClick={() => setShow((s) => !s)}
              style={{ position: 'absolute', right: 8, top: 8 }}
              aria-label={show ? 'Hide password' : 'Show password'}
            >
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </Field>

        <div className="auth-row">
          <span className="hint">Session stays signed in on this device.</span>
          <Link className="link" to="/forgot-password">Forgot password?</Link>
        </div>

        {formError ? (
          <div className="badge badge-danger" style={{ padding: '9px 12px', marginBottom: 14, width: '100%' }}>
            {formError}
          </div>
        ) : null}

        <Button variant="primary" className="btn-block" type="submit" loading={loading}>
          Sign in <ArrowRight size={16} />
        </Button>
      </form>

      {isDemoMode ? (
        <div className="demo-note">
          <b>Demo accounts</b> — admin <code>admin@neetverse.app</code> / <code>Admin@123</code>, student{' '}
          <code>aarav@neetverse.app</code> / <code>Student@123</code>.
          <div className="row" style={{ marginTop: 10, gap: 8 }}>
            <Button size="sm" variant="outline" onClick={() => fillDemo('admin')} type="button">
              Fill admin
            </Button>
            <Button size="sm" variant="outline" onClick={() => fillDemo('student')} type="button">
              Fill student
            </Button>
          </div>
        </div>
      ) : null}
    </AuthShell>
  );
}
