import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import AuthShell from './AuthShell';
import { Button, Field } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { validateEmail } from '../../lib/utils';

export default function ForgotPassword() {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (!validateEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const note = await resetPassword(email);
      setSent(note || `If an account exists for ${email}, a reset link is on its way.`);
    } catch (err) {
      setError(err.message || 'Could not send the reset email.');
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <AuthShell
        title="Reset link sent"
        subtitle={sent}
        footer={<Link className="link" to="/login">Back to sign in</Link>}
      >
        <div className="empty" style={{ padding: '12px 0' }}>
          <div className="empty-icon">
            <MailCheck size={24} />
          </div>
          <p className="hint">
            Open the link on this device, choose a new password, then sign in with it.
          </p>
          <Link className="btn btn-outline btn-sm" to="/reset-password">
            I have a reset link open
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Forgot password"
      subtitle="We'll email you a secure link to set a new password."
      footer={<Link className="link" to="/login">Back to sign in</Link>}
    >
      <form onSubmit={submit} noValidate>
        <Field label="Email address" required error={error}>
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </Field>
        <Button variant="primary" className="btn-block" type="submit" loading={loading}>
          Send reset link
        </Button>
      </form>
    </AuthShell>
  );
}
