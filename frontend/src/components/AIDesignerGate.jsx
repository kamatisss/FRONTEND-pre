import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Wallet, Sprout, Camera, Box } from 'lucide-react';
import { PublicHeader } from './ProjectHub';
import { SiteFooter } from './SiteChrome';
import GuestAuthModal from './GuestAuthModal';
import aiPreview from '../assets/images/feature-steps/step-3.png';

/*
 * /ai-designer for visitors who aren't signed in. The AI runs on a paid quota, so it
 * needs a free account; this page shows what it does first and offers the free 3D
 * Studio as the no-account alternative. Once signed in, the route renders the designer.
 */

const POINTS = [
  { Icon: Sparkles, title: 'Three layouts in seconds', text: 'Minimalist, lush and more, each a complete plan you can explore in 3D.' },
  { Icon: Wallet,   title: 'Built around your budget', text: 'Every layout comes with a cost breakdown from our real price list.' },
  { Icon: Sprout,   title: 'Plants we actually stock', text: 'Only plants from our nursery, so any design can be ordered and built.' },
  { Icon: Camera,   title: 'See it on your own yard',  text: 'Upload a photo and preview the design on top of it.' },
];

export default function AIDesignerGate() {
  const [showAuth, setShowAuth] = useState(false);

  return (
    <div className="min-h-screen bg-canvas" style={{ fontFamily: 'var(--font-ui)' }}>
      <PublicHeader />
      <main className="max-w-6xl mx-auto px-5 md:px-6 py-10 md:py-16 grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-10 lg:gap-14 items-center">
        <div>
          <h1 className="ui-page-title" style={{ fontSize: 'clamp(32px, 4.6vw, 48px)', maxWidth: '16ch' }}>
            Tell us about your yard and budget. Get three garden layouts back.
          </h1>
          <p className="text-body-lg text-ink-muted m-0 mt-4 mb-8 leading-relaxed max-w-xl">
            The AI Designer is free with a Garden Studio account. Sign in and you'll have three ready-to-build layouts in under a minute.
          </p>

          <ul className="list-none m-0 p-0 mb-8 grid grid-cols-1 sm:grid-cols-2 gap-x-8 border-t border-line">
            {POINTS.map(({ Icon, title, text }) => (
              <li key={title} className="flex gap-3 py-4 border-b border-line">
                <Icon size={18} aria-hidden="true" className="text-accent shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-ink m-0 text-ui">{title}</p>
                  <p className="text-ui text-ink-muted m-0 mt-0.5 leading-snug">{text}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => setShowAuth(true)} className="ui-btn ui-btn-primary ui-btn-lg">
              Sign in to start, free
            </button>
            <Link to="/try-studio" className="ui-btn ui-btn-secondary ui-btn-lg">
              <Box size={17} aria-hidden="true" /> Try the 3D Studio, no account
            </Link>
          </div>
        </div>

        <figure className="m-0">
          <img src={aiPreview} alt="An AI-generated garden layout shown in the interactive 3D canvas"
               className="w-full rounded-panel border border-line shadow-float block" />
          <figcaption className="mt-3 text-ui-sm text-ink-muted">A real AI layout, opened in the 3D canvas.</figcaption>
        </figure>
      </main>

      <SiteFooter />

      {showAuth && (
        <GuestAuthModal
          title="Use the AI Garden Designer"
          subtitle="Create a free account or sign in. It takes under a minute."
          cta="Open AI Designer"
          onClose={() => setShowAuth(false)}
          onAuthSuccess={() => setShowAuth(false)}
        />
      )}
    </div>
  );
}
