import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2, Eye, EyeOff } from 'lucide-react';
import AuthShell from './AuthShell';
import { requestPasswordReset, confirmPasswordReset } from '../services/api';

/*
 * Forgot password, in two steps:
 *   /forgot-password                       enter your email → we email a one-time link
 *   /reset-password?uid=…&token=…          (that link) choose a new password
 * The server never says whether an email has an account, and each link works once.
 * (It used to reset a password for anyone who typed a username + email: removed for security.)
 */

function Shell({ title, intro, children }) {
  return (
    <AuthShell title={title} intro={intro}>
      {children}
      <p className="au-alt">Remembered it? <Link to="/login" className="au-link">Back to sign in</Link></p>
    </AuthShell>
  );
}

function Alert({ type, children }) {
  const ok = type === 'ok';
  return (
    <p role={ok ? 'status' : 'alert'} className={`ui-notice ${ok ? 'ui-notice-success' : 'ui-notice-danger'}`}>
      {ok ? <CheckCircle2 size={18} aria-hidden="true" /> : <AlertCircle size={18} aria-hidden="true" />}<span>{children}</span>
    </p>
  );
}

function RequestLink() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState('');
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim()) { setError('Enter the email on your account.'); return; }
    setBusy(true);
    try { setSent((await requestPasswordReset(email.trim())).message); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <Shell title="Forgot your password?" intro="Enter the email on your account and we'll send you a link to choose a new one.">
      {sent ? <Alert type="ok">{sent}</Alert> : (
        <form onSubmit={submit} noValidate>
          {error && <Alert>{error}</Alert>}
          <div className="ui-field">
            <label htmlFor="fp-email" className="ui-label">Email</label>
            <input id="fp-email" type="email" autoComplete="email" spellCheck={false} value={email} onChange={e => setEmail(e.target.value)} className="ui-input" />
          </div>
          <button type="submit" disabled={busy} className="ui-btn ui-btn-primary ui-btn-lg ui-btn-block">
            {busy && <Loader2 size={18} className="animate-spin" />} Send me a reset link
          </button>
        </form>
      )}
      <p className="au-note">No email on your account, or staff? Ask the owner to set a new password for you.</p>
    </Shell>
  );
}

function ChooseNewPassword({ uid, token }) {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) { setError('Use at least 8 characters.'); return; }
    if (password !== confirm) { setError('The two passwords do not match.'); return; }
    setBusy(true);
    try {
      const res = await confirmPasswordReset({ uid, token, new_password: password });
      navigate('/login', { replace: true, state: { message: res.message } });
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <Shell title="Choose a new password" intro="At least 8 characters, not all numbers, and not a common password.">
      <form onSubmit={submit} noValidate>
        {error && <Alert>{error}{/link/.test(error) && <> <Link to="/forgot-password" className="au-link">Get a new link</Link></>}</Alert>}
        {[['fp-new', 'New password', password, setPassword, 'new-password'], ['fp-confirm', 'Type it again', confirm, setConfirm, 'new-password']].map(([id, label, value, set, ac]) => (
          <div key={id} className="ui-field">
            <label htmlFor={id} className="ui-label">{label}</label>
            <div className="au-pw">
              <input id={id} type={show ? 'text' : 'password'} autoComplete={ac} value={value} onChange={e => set(e.target.value)} className="ui-input" />
              {id === 'fp-new' && (
                <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} className="au-eye">
                  {show ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              )}
            </div>
          </div>
        ))}
        <button type="submit" disabled={busy} className="ui-btn ui-btn-primary ui-btn-lg ui-btn-block">
          {busy && <Loader2 size={18} className="animate-spin" />} Save new password
        </button>
      </form>
    </Shell>
  );
}

export default function ForgotPassword() {
  const [params] = useSearchParams();
  const uid = params.get('uid');
  const token = params.get('token');
  return uid && token ? <ChooseNewPassword uid={uid} token={token} /> : <RequestLink />;
}
