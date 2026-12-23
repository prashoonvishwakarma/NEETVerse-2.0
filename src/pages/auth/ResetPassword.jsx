import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthShell from './AuthShell';
import { Button, Field } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function ResetPassword() {
  const { updatePassword, profile } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (password.length < 8) nextErrors.password = 'Use at least 8 characters.';
    if (password !== confirm) nextErrors.confirm = 'Passwords do not match.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setLoading(true);
    setFormError('');
    try {
      await updatePassword(password);
      toast.success('Password updated. Sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (error) {
      setFormError(error.message || 'Could not update your password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Set a new password"
      subtitle={
        profile
          ? `You are signed in as ${profile.email}. Choose a new password below.`
          : 'Open the reset link from your email on this device, then set a new password.'
      }
      footer={<Link className="link" to="/login">Back to sign in</Link>}
    >
      <form onSubmit={submit} noValidate>
        <Field label="New password" required error={errors.password} hint="At least 8 characters.">
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </Field>
        <Field label="Confirm new password" required error={errors.confirm}>
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="••••••••"
          />
        </Field>

        {formError ? (
          <div className="badge badge-danger" style={{ padding: '9px 12px', marginBottom: 14, width: '100%' }}>
            {formError}
          </div>
        ) : null}

        <Button variant="primary" className="btn-block" type="submit" loading={loading}>
          Update password
        </Button>
      </form>
    </AuthShell>
  );
}
