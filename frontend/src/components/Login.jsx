import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import AuthShell from './AuthShell';


export default function Login() {
  const { loginUser } = useAuth();
  const location      = useLocation();

  const [username,     setUsername]     = useState('');
  const [password,     setPassword]     = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error,        setError]        = useState('');
  const [loading,      setLoading]      = useState(false);

  // A notice left by AuthContext (e.g. "you were signed out on all devices"): shown once, then cleared
  const [notice] = useState(() => {
    try {
      const text = sessionStorage.getItem('sign_in_notice') || '';
      sessionStorage.removeItem('sign_in_notice');
      return text;
    } catch { return ''; }
  });
  const successMessage = location.state?.message || notice;
  const from           = location.state?.from?.pathname || null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await loginUser(username, password, from);
    } catch (err) {
      // Same wording as the guest sign-in modal for the server's "no active account" reply
      const msg = err.message || '';
      setError(/no active account|credentials/i.test(msg) || !msg
        ? "That username and password don't match an account. Check them and try again."
        : msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Welcome back"
      intro={from ? "Sign in and we'll take you back to the page you were on." : 'Sign in to see your designs, bookings and orders.'}>
      {error && (
        <div className="ui-notice ui-notice-danger" role="alert"><AlertCircle size={18} aria-hidden="true" /><span>{error}</span></div>
      )}
      {successMessage && !error && (
        <div className="ui-notice ui-notice-success" role="status"><CheckCircle2 size={18} aria-hidden="true" /><span>{successMessage}</span></div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="ui-field">
          <label htmlFor="login-username" className="ui-label">Username</label>
          <input id="login-username" className="ui-input" type="text" value={username}
            onChange={(e) => setUsername(e.target.value)} required autoComplete="username" autoCapitalize="none" spellCheck={false} />
        </div>

        <div className="ui-field">
          <label htmlFor="login-password" className="ui-label">Password</label>
          <div className="au-pw">
            <input id="login-password" className="ui-input" type={showPassword ? 'text' : 'password'} value={password}
              onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
            <button type="button" className="au-eye" onClick={() => setShowPassword(p => !p)}
              aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>
              {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
        </div>

        <div className="au-row" style={{ justifyContent: 'flex-end' }}>
          <Link to="/forgot-password" className="au-link">Forgot your password?</Link>
        </div>

        <button type="submit" disabled={loading} className="ui-btn ui-btn-primary ui-btn-lg ui-btn-block">
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      <p className="au-alt">New here? <Link to="/register" className="au-link">Create an account</Link></p>
    </AuthShell>
  );
}
