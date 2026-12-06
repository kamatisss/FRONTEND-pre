import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import GardenDesigner from './GardenDesigner';
import GuestAuthModal from './GuestAuthModal';
import { trackFunnel } from '../services/guestSession';

/*
 * /try-studio — the manual 3D Studio, free and without an account.
 * Anything that costs us money or needs an account (AI design, yard-photo terrain,
 * saving, checkout) opens a sign-in prompt; the draft is carried into the account.
 */

const GATES = {
  ai: {
    title: 'Let AI design your garden',
    subtitle: 'Create a free account to generate AI layouts. Your yard size and the plants you picked come with you.',
    cta: 'Open AI Designer',
    to: '/ai-designer',
  },
  save: {
    title: 'Save your garden design',
    subtitle: 'A free account keeps your designs, lets you come back anytime, and lets you book our crew to build it.',
    cta: 'Save my design',
    to: '/studio',
  },
  photo: {
    title: 'Design on a photo of your own yard',
    subtitle: 'Sign in and our AI turns a photo of your yard into 3D terrain. Your current design comes with you.',
    cta: 'Continue',
    to: '/studio',
  },
  checkout: {
    title: 'Order the plants in your design',
    subtitle: 'Create a free account to check out. Your design and plant list come with you.',
    cta: 'Continue to checkout',
    to: '/studio',
  },
  signin: {
    title: 'Welcome to Garden Studio',
    subtitle: 'Sign in to save designs, use the AI Designer and book our crew. Your current design comes with you.',
    cta: 'Continue',
    to: '/studio',
  },
};

export default function TryStudio() {
  const { user } = useAuth();
  const navigate = useNavigate();
  // Decide once on arrival: signing in from the modal navigates explicitly instead
  const [arrivedSignedIn] = useState(() => !!user);
  const [gate,      setGate]      = useState(null);
  const [mobileTip, setMobileTip] = useState(() => window.innerWidth < 768);

  useEffect(() => { if (!arrivedSignedIn) trackFunnel('studio_opened'); }, [arrivedSignedIn]);

  if (arrivedSignedIn) return <Navigate to="/studio" replace />;

  const openGate = (intent) => {
    if (['save', 'photo', 'checkout'].includes(intent)) trackFunnel('save_clicked');
    setGate(intent);
  };

  const onAuthSuccess = (kind) => {
    trackFunnel(kind === 'register' ? 'account_created' : 'signed_in');
    const target = GATES[gate]?.to || '/studio';
    setGate(null);
    navigate(target);
  };

  return (
    <div style={{ height: '100dvh', display: 'flex', flexDirection: 'column', background: 'var(--gs-sand)' }}>
      <style>{`
        /* The page frame uses the public-site look; the Studio tool inside keeps its own app styling */
        .ts-bar { height: 56px; flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; gap: 12px;
          padding: 0 clamp(12px, 3vw, 24px); background: var(--gs-sand); border-bottom: 1px solid var(--gs-line); z-index: 40;
          font-family: var(--gs-font-body); color: var(--gs-ink); }
        .ts-left { display: flex; align-items: baseline; gap: 16px; min-width: 0; }
        .ts-mark { font-family: var(--gs-font-display); font-size: 21px; font-weight: 420; letter-spacing: -0.01em; color: var(--gs-forest);
          text-decoration: none; white-space: nowrap; font-variation-settings: 'opsz' 48, 'SOFT' 30; }
        .ts-note { font-size: var(--gs-text-xs); color: var(--gs-ink-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .ts-right { display: flex; align-items: center; gap: 4px; }
        .ts-right .gs-btn { min-height: 40px; }
        @media (max-width: 560px) { .ts-note { display: none; } }
        .ts-tip { position: absolute; top: 64px; /* clears the Studio toolbar */ left: 12px; right: 12px; z-index: 35; display: flex; gap: 10px; align-items: flex-start;
          background: var(--gs-forest-deep); color: var(--gs-sand); border-radius: var(--gs-radius-lg); padding: 12px 8px 12px 14px;
          font-family: var(--gs-font-body); font-size: 14px; line-height: 1.5; box-shadow: 0 12px 32px rgba(22,48,31,0.28); }
        .ts-tip p { margin: 0; flex: 1; }
        .ts-tip b { font-weight: 600; }
        .ts-tip button { flex-shrink: 0; display: grid; place-items: center; width: 36px; height: 36px; margin: -6px 0; border: none; border-radius: var(--gs-radius);
          background: none; color: var(--gs-sage); cursor: pointer; }
        @media (hover: hover) and (pointer: fine) { .ts-tip button:hover { color: var(--gs-sand); } }
      `}</style>
      <header className="ts-bar gs-site">
        <div className="ts-left">
          <Link to="/" className="ts-mark">Garden Studio</Link>
          <span className="ts-note">Free to use, no account needed. Sign in only to save or to use your own yard photo.</span>
        </div>
        <div className="ts-right">
          <button type="button" className="gs-btn gs-btn-ghost gs-btn-sm" onClick={() => openGate('signin')}>Sign in</button>
        </div>
      </header>

      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <GardenDesigner guest onGate={openGate} />

        {mobileTip && (
          <div className="ts-tip gs-site gs-on-dark" role="note">
            <p><b>Works best on a tablet or computer.</b> On a phone, pick an item from the bottom bar, then tap the ground where you want it. Drag with one finger to look around.</p>
            <button type="button" onClick={() => setMobileTip(false)} aria-label="Dismiss tip"><X size={18} /></button>
          </div>
        )}
      </div>

      {gate && (
        <GuestAuthModal
          title={GATES[gate].title}
          subtitle={GATES[gate].subtitle}
          cta={GATES[gate].cta}
          onClose={() => setGate(null)}
          onAuthSuccess={onAuthSuccess}
        />
      )}
    </div>
  );
}
