import React, { useEffect, useId, useState } from 'react';
import { X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { clearGuestDesign } from '../services/guestSession';
import { API_BASE_URL as API_ROOT } from '../config';
import { hasUnopenedBooking } from '../data/pendingBooking';

const API_BASE = API_ROOT;

// title / subtitle / cta let other entry points (the free 3D Studio, the AI Designer) reuse
// this modal; onAuthSuccess receives 'signin' or 'register'.
export default function GuestAuthModal({
  onClose,
  onAuthSuccess,
  title = 'Save your design and book our crew',
  subtitle = 'A free account keeps your designs and lets you book our crew to build them.',
  cta = 'Continue booking',
}) {
  const { loginUserSilent } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('signin'); // 'signin' | 'register'

  const [signIn, setSignIn] = useState({ username: '', password: '' });
  const [reg, setReg] = useState({ username: '', first_name: '', last_name: '', email: '', password: '', confirm: '', accept: false });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const uid = useId();
  const f = (name) => `${uid}-${name}`;

  // Escape closes, like any dialog; the page behind doesn't scroll while it's open
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  // "Open AI Designer" → "Sign in and open AI Designer"
  const signInLabel = `Sign in and ${cta.charAt(0).toLowerCase()}${cta.slice(1)}`;

  const handleSignIn = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await loginUserSilent(signIn.username, signIn.password);
      clearGuestDesign();
      if (hasUnopenedBooking()) {
        onClose();
        navigate('/book-service');
      } else {
        onAuthSuccess('signin');
      }
    } catch (err) {
      const msg = err.message || '';
      setError(!msg || /no active account|credentials/i.test(msg)
        ? "That username and password don't match an account. Check them and try again."
        : msg);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    if (reg.password !== reg.confirm) { setError('Passwords do not match.'); return; }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/register/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: reg.username,
          first_name: reg.first_name,
          last_name: reg.last_name,
          email: reg.email,
          password: reg.password,
          accept_privacy: reg.accept,
        }),
      });
      const data = await res.json();
      if (res.status === 201) {
        await loginUserSilent(reg.username, reg.password);
        clearGuestDesign();
        if (hasUnopenedBooking()) {
          onClose();
          navigate('/book-service');
        } else {
          onAuthSuccess('register');
        }
      } else {
        const msg = data.username?.[0] || data.email?.[0] || data.password?.[0] || data.accept_privacy?.[0] || data.detail || 'Registration failed.';
        setError(msg);
      }
    } catch (err) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <style>{`
        /* Public-site look (sand, forest, Fraunces): this is the sign-in moment for guests */
        .gam-overlay { position: fixed; inset: 0; z-index: 1000; background: rgba(22,48,31,0.55);
          display: flex; align-items: flex-start; justify-content: center; padding: 16px;
          overflow-y: auto; overscroll-behavior: contain;   /* phone keyboard open: the form scrolls */
          animation: gam-fade 200ms ease; }
        .gam-card { position: relative; width: 100%; max-width: 440px; margin: auto 0;   /* centred when it fits, scrolls when it doesn't */
          background: var(--gs-sand); color: var(--gs-ink); border-radius: var(--gs-radius-lg); overflow: hidden;
          font-family: var(--gs-font-body); box-shadow: 0 24px 64px rgba(22,48,31,0.3);
          animation: gam-in 240ms var(--gs-ease-out); }
        @keyframes gam-fade { from { opacity: 0; } }
        @keyframes gam-in { from { opacity: 0; transform: scale(0.97) translateY(6px); } }
        @media (prefers-reduced-motion: reduce) { .gam-card { animation: gam-fade 200ms ease; } }
        .gam-header { padding: 32px 28px 20px; }
        .gam-headline { margin: 0 40px 8px 0; font-family: var(--gs-font-display); font-weight: 400; font-size: 26px; line-height: 1.15;
          letter-spacing: -0.01em; color: var(--gs-forest); font-variation-settings: 'opsz' 72, 'SOFT' 30; text-wrap: balance; }
        .gam-subline { margin: 0; font-size: var(--gs-text-sm); line-height: 1.55; color: var(--gs-ink-muted); }
        .gam-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 3px; margin: 0 28px; padding: 3px;
          border: 1px solid var(--gs-line); border-radius: var(--gs-radius); }
        .gam-tab { min-height: 40px; border: none; border-radius: 4px; background: none; cursor: pointer; font: inherit;
          font-size: 14px; font-weight: 500; color: var(--gs-ink-muted);
          transition: background-color var(--gs-dur-ui) ease, color var(--gs-dur-ui) ease; }
        .gam-tab.active { background: var(--gs-forest); color: var(--gs-sand); }
        .gam-body { padding: 24px 28px 28px; }
        .gam-label { display: block; margin-bottom: 6px; font-size: 14px; font-weight: 500; color: var(--gs-ink); }
        .gam-input { width: 100%; box-sizing: border-box; min-height: 46px; padding: 10px 14px; border-radius: var(--gs-radius);
          border: 1px solid var(--gs-line); background: #FBF8F2; font: inherit; font-size: 16px; color: var(--gs-ink);
          transition: border-color var(--gs-dur-ui) ease; outline: none; }
        .gam-input::placeholder { color: var(--gs-ink-faint); }
        .gam-input:focus-visible, .gam-input:focus { border-color: var(--gs-forest); outline: 2px solid var(--gs-clay); outline-offset: 1px; }
        .gam-field { margin-bottom: 16px; }
        .gam-consent { display: flex; align-items: flex-start; gap: 10px; margin: 4px 0 16px; font-size: 14px; line-height: 1.5; color: var(--gs-ink-muted); cursor: pointer; }
        .gam-consent input { width: 18px; height: 18px; margin-top: 2px; accent-color: var(--gs-forest); flex-shrink: 0; }
        .gam-consent a { color: var(--gs-clay-ink); font-weight: 500; }
        .gam-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px; }
        .gam-submit { width: 100%; margin-top: 8px; white-space: normal; text-align: center; line-height: 1.3; }
        .gam-submit:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }
        .gam-error { margin-bottom: 16px; padding: 10px 14px; border-left: 3px solid var(--gs-clay); background: #F6E3D8;
          font-size: 14px; line-height: 1.5; color: var(--gs-clay-ink); }
        .gam-close { position: absolute; top: 16px; right: 16px; width: 40px; height: 40px; display: grid; place-items: center;
          border: none; border-radius: var(--gs-radius); background: none; color: var(--gs-ink-muted); cursor: pointer;
          transition: background-color var(--gs-dur-ui) ease, color var(--gs-dur-ui) ease; }
        @media (hover: hover) and (pointer: fine) {
          .gam-close:hover { background: var(--gs-sand-deep); color: var(--gs-ink); }
          .gam-tab:not(.active):hover { color: var(--gs-ink); }
        }
        @media (max-width: 420px) { .gam-header { padding: 28px 20px 18px; } .gam-tabs { margin: 0 20px; } .gam-body { padding: 20px 20px 24px; } }
      `}</style>

      <div className="gam-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <div className="gam-card gs-site" role="dialog" aria-modal="true" aria-labelledby={f('title')} aria-describedby={f('sub')}>
          <button type="button" className="gam-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>

          <div className="gam-header">
            <h2 className="gam-headline" id={f('title')}>{title}</h2>
            <p className="gam-subline" id={f('sub')}>{subtitle}</p>
          </div>

          <div className="gam-tabs" role="group" aria-label="Sign in or create an account">
            <button type="button" className={`gam-tab ${tab === 'signin' ? 'active' : ''}`} aria-pressed={tab === 'signin'} onClick={() => { setTab('signin'); setError(''); }}>Sign in</button>
            <button type="button" className={`gam-tab ${tab === 'register' ? 'active' : ''}`} aria-pressed={tab === 'register'} onClick={() => { setTab('register'); setError(''); }}>Create an account</button>
          </div>

          <div className="gam-body">
            {error && <div className="gam-error" role="alert">{error}</div>}

            {tab === 'signin' && (
              <form onSubmit={handleSignIn}>
                <div className="gam-field">
                  <label className="gam-label" htmlFor={f('su')}>Username</label>
                  <input id={f('su')} className="gam-input" type="text" autoComplete="username" autoCapitalize="none" required autoFocus
                    value={signIn.username} onChange={e => setSignIn(p => ({ ...p, username: e.target.value }))} />
                </div>
                <div className="gam-field">
                  <label className="gam-label" htmlFor={f('sp')}>Password</label>
                  <input id={f('sp')} className="gam-input" type="password" autoComplete="current-password" required
                    value={signIn.password} onChange={e => setSignIn(p => ({ ...p, password: e.target.value }))} />
                </div>
                <button className="gam-submit gs-btn gs-btn-primary" type="submit" disabled={loading}>
                  {loading ? 'Signing in…' : signInLabel}
                </button>
              </form>
            )}

            {tab === 'register' && (
              <form onSubmit={handleRegister}>
                <div className="gam-row">
                  <div>
                    <label className="gam-label" htmlFor={f('fn')}>First name</label>
                    <input id={f('fn')} className="gam-input" type="text" autoComplete="given-name" required autoFocus
                      value={reg.first_name} onChange={e => setReg(p => ({ ...p, first_name: e.target.value }))} />
                  </div>
                  <div>
                    <label className="gam-label" htmlFor={f('ln')}>Last name</label>
                    <input id={f('ln')} className="gam-input" type="text" autoComplete="family-name"
                      value={reg.last_name} onChange={e => setReg(p => ({ ...p, last_name: e.target.value }))} />
                  </div>
                </div>
                <div className="gam-field">
                  <label className="gam-label" htmlFor={f('ru')}>Username</label>
                  <input id={f('ru')} className="gam-input" type="text" autoComplete="username" autoCapitalize="none" required
                    value={reg.username} onChange={e => setReg(p => ({ ...p, username: e.target.value }))} />
                </div>
                <div className="gam-field">
                  <label className="gam-label" htmlFor={f('em')}>Email</label>
                  <input id={f('em')} className="gam-input" type="email" autoComplete="email" required
                    value={reg.email} onChange={e => setReg(p => ({ ...p, email: e.target.value }))} />
                </div>
                <div className="gam-row">
                  <div>
                    <label className="gam-label" htmlFor={f('rp')}>Password</label>
                    <input id={f('rp')} className="gam-input" type="password" autoComplete="new-password" required
                      value={reg.password} onChange={e => setReg(p => ({ ...p, password: e.target.value }))} />
                  </div>
                  <div>
                    <label className="gam-label" htmlFor={f('cf')}>Confirm password</label>
                    <input id={f('cf')} className="gam-input" type="password" autoComplete="new-password" required
                      value={reg.confirm} onChange={e => setReg(p => ({ ...p, confirm: e.target.value }))} />
                  </div>
                </div>
                {/* Data Privacy Act: consent before any account exists (the server records it).
                    The notice opens in a new tab so the guest's design and this form stay as they are. */}
                <label className="gam-consent">
                  <input type="checkbox" required checked={reg.accept} onChange={e => setReg(p => ({ ...p, accept: e.target.checked }))} />
                  <span>I have read the <a href="/privacy" target="_blank" rel="noopener noreferrer">privacy notice</a> and agree to the collection and use of my information as described there.</span>
                </label>
                <button className="gam-submit gs-btn gs-btn-primary" type="submit" disabled={loading}>
                  {loading ? 'Creating your account…' : 'Create account and continue'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
