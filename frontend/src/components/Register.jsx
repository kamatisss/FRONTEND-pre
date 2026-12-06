import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import AuthShell from './AuthShell';
import { API_BASE_URL as API_ROOT } from '../config';


export default function Register() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    username: '',
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(`${API_ROOT}/register/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          username: formData.username,
          first_name: formData.firstName,
          last_name: formData.lastName,
          email: formData.email,
          password: formData.password,
          accept_privacy: acceptPrivacy
        })
      });

      const data = await response.json();

      if (response.status === 201) {
        // Registration successful! Redirect to login page
        navigate('/login', { state: { message: 'Your account is ready. Sign in to continue.' } });
      } else {
        // Server returned validation errors
        const errorMsg = data.username ? `Username: ${data.username[0]}` :
                         data.email ? `Email: ${data.email[0]}` :
                         data.password ? `Password: ${data.password[0]}` :
                         data.accept_privacy ? data.accept_privacy[0] :
                         'Registration failed. Please try again.';
        throw new Error(errorMsg);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Create your account"
      intro="Free, and it keeps your designs, bookings and orders together. It takes about a minute.">
      {error && (
        <div className="ui-notice ui-notice-danger" role="alert"><AlertCircle size={18} aria-hidden="true" /><span>{error}</span></div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="au-names">
          <div className="ui-field">
            <label htmlFor="reg-first" className="ui-label">First name</label>
          <input id="reg-first" className="ui-input" type="text" name="firstName" value={formData.firstName} onChange={handleChange} required autoComplete="given-name" />
        </div>
        <div className="ui-field">
          <label htmlFor="reg-last" className="ui-label">Last name</label>
          <input id="reg-last" className="ui-input" type="text" name="lastName" value={formData.lastName} onChange={handleChange} required autoComplete="family-name" />
        </div>
        </div>
        <div className="ui-field">
          <label htmlFor="reg-username" className="ui-label">Username</label>
          <input id="reg-username" className="ui-input" type="text" name="username" value={formData.username} onChange={handleChange} required autoComplete="username" autoCapitalize="none" spellCheck={false} aria-describedby="reg-username-hint" />
          <p id="reg-username-hint" className="ui-hint">You'll use this to sign in.</p>
        </div>
        <div className="ui-field">
          <label htmlFor="reg-email" className="ui-label">Email</label>
          <input id="reg-email" className="ui-input" type="email" name="email" value={formData.email} onChange={handleChange} required autoComplete="email" spellCheck={false} />
        </div>
        <div className="ui-field">
          <label htmlFor="reg-password" className="ui-label">Password</label>
          <input id="reg-password" className="ui-input" type="password" name="password" value={formData.password} onChange={handleChange} required autoComplete="new-password" aria-describedby="reg-password-hint" />
          <p id="reg-password-hint" className="ui-hint">At least 8 characters, not all numbers, and not a common password.</p>
        </div>
        <div className="ui-field">
          <label htmlFor="reg-confirm" className="ui-label">Type the password again</label>
          <input id="reg-confirm" className="ui-input" type="password" name="confirmPassword" value={formData.confirmPassword} onChange={handleChange} required autoComplete="new-password" />
        </div>

        {/* Data Privacy Act: consent before any account exists (the server records it) */}
        <label className="au-check" style={{ margin: '4px 0 24px' }}>
          <input type="checkbox" className="ui-check" checked={acceptPrivacy} onChange={(e) => setAcceptPrivacy(e.target.checked)} required />
          <span>I have read the <Link to="/privacy" target="_blank" className="au-link">Privacy Notice</Link> and agree to the collection and use of my information as described there.</span>
        </label>

        <button type="submit" disabled={loading} className="ui-btn ui-btn-primary ui-btn-lg ui-btn-block">
          {loading ? 'Creating your account…' : 'Create account'}
        </button>
      </form>

      <p className="au-alt">Already have an account? <Link to="/login" className="au-link">Sign in</Link></p>
    </AuthShell>
  );
}
