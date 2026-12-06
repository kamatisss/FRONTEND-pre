import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBusiness } from '../services/business';
import { dashboardPath } from '../data/roleHome';
import { useInstall } from '../pwa/useInstall';
import InstallAppSheet from './ui/InstallAppSheet';
import { prefetchStudio } from '../services/prefetch';

/*
 * The public site's one header and footer: landing page, Project Hub, Track Record, the AI
 * Designer gate, 404, Privacy and Credits all share them, so moving between them never feels
 * like leaving the site. Section links (Services, How it works, Pricing) work from any page:
 * off the landing page they go to "/#id" and ui/ScrollManager scrolls there once the section
 * has rendered. Colours, type and buttons come from the public-site tokens in index.css.
 */

const SECTIONS = [
  { id: 'services',     label: 'Services' },
  { id: 'how-it-works', label: 'How it works' },
  { id: 'estimate',     label: 'Pricing' },
];

const SOCIALS = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok']];

function useSectionLink() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (id) => {
    if (pathname === '/') document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    else navigate(`/#${id}`);
  };
}

// The logo on the landing page scrolls back to the top instead of doing nothing
function useHomeLink() {
  const { pathname } = useLocation();
  return (e) => {
    if (pathname !== '/') return;
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
}

const CHROME_CSS = `
  :root { --site-nav-h: 72px; }
  @media (max-width: 768px) { :root { --site-nav-h: 60px; } }

  /* ── Header ── */
  .sh { position: fixed; top: 0; left: 0; right: 0; z-index: 50; height: var(--site-nav-h);
    display: flex; align-items: center; gap: 32px; padding: 0 var(--gs-gutter);
    background: var(--gs-sand); color: var(--gs-ink); border-bottom: 1px solid transparent;
    font-family: var(--gs-font-body); transition: border-color var(--gs-dur-ui) ease; }
  .sh.scrolled { border-bottom-color: var(--gs-line); }
  .sh-spacer { height: var(--site-nav-h); }
  .sh-logo { font-family: var(--gs-font-display); font-size: 23px; font-weight: 500; letter-spacing: -0.01em;
    font-variation-settings: 'opsz' 36, 'SOFT' 100; color: var(--gs-forest); text-decoration: none; flex-shrink: 0; line-height: 1; }
  .sh nav { margin-left: auto; }
  .sh-links { display: flex; align-items: center; gap: 28px; list-style: none; margin: 0; padding: 0; }
  .sh-link { position: relative; background: none; border: none; padding: 8px 0; cursor: pointer;
    font: inherit; font-size: 15px; font-weight: 500; color: var(--gs-ink-muted); text-decoration: none;
    transition: color var(--gs-dur-ui) ease; }
  .sh-link[aria-current="page"] { color: var(--gs-ink); text-decoration: underline; text-underline-offset: 6px; text-decoration-thickness: 1px; }
  @media (hover: hover) and (pointer: fine) { .sh-link:hover { color: var(--gs-ink); } }
  .sh-cta { display: flex; align-items: center; gap: 20px; flex-shrink: 0; }
  .sh-login { font-size: 15px; color: var(--gs-ink); text-decoration-color: transparent; }
  .sh-mobile-cta { display: none; }
  .sh-ham { display: none; align-items: center; justify-content: center; width: 44px; height: 44px; margin-right: -10px;
    background: none; border: none; cursor: pointer; color: var(--gs-ink); border-radius: var(--gs-radius); }

  /* Mobile menu: a full-height sheet of sand under the header */
  .sh-menu { position: fixed; top: var(--site-nav-h); left: 0; right: 0; bottom: 0; z-index: 49;
    background: var(--gs-sand); border-top: 1px solid var(--gs-line); overflow-y: auto; overscroll-behavior: contain;
    padding: 8px var(--gs-gutter) calc(24px + env(safe-area-inset-bottom)); display: flex; flex-direction: column;
    font-family: var(--gs-font-body); animation: sh-menu-in var(--gs-dur-ui) var(--gs-ease-out); }
  @keyframes sh-menu-in { from { opacity: 0; transform: translateY(-8px); } }
  .sh-menu .sh-link { font-family: var(--gs-font-display); font-size: 30px; font-weight: 400; letter-spacing: -0.01em;
    font-variation-settings: 'opsz' 72, 'SOFT' 50; color: var(--gs-ink); text-align: left; padding: 14px 0;
    border-bottom: 1px solid var(--gs-line); }
  .sh-menu .sh-link[aria-current="page"] { color: var(--gs-forest); text-decoration: none; }
  .sh-menu-foot { margin-top: auto; padding-top: 28px; display: grid; gap: 12px; }
  .sh-menu-foot .gs-btn { width: 100%; }
  .sh-menu-small { display: flex; flex-wrap: wrap; gap: 8px 24px; padding-top: 6px; font-size: 15px; color: var(--gs-ink-muted); }

  @media (max-width: 900px) { .sh { gap: 20px; } .sh-links { gap: 20px; } }
  @media (max-width: 768px) {
    .sh nav, .sh-cta { display: none; }
    .sh-mobile-cta { display: inline-flex; margin-left: auto; }
    .sh-ham { display: inline-flex; }
    .sh { gap: 12px; }
  }
  @media (prefers-reduced-motion: reduce) { .sh-menu { animation: none; } }

  /* ── Footer ── */
  .sf { background: var(--gs-forest-deep); color: var(--gs-sand); font-family: var(--gs-font-body);
    padding: clamp(64px, 9vw, 112px) 0 28px; }
  .sf-top { display: grid; grid-template-columns: minmax(0, 1.4fr) auto; gap: 32px 64px; align-items: end;
    padding-bottom: clamp(40px, 6vw, 64px); border-bottom: 1px solid rgba(245,239,227,0.16); }
  .sf-line { font-family: var(--gs-font-display); font-weight: 350; font-size: clamp(30px, 4.2vw, 48px);
    line-height: 1.1; letter-spacing: -0.015em; font-variation-settings: 'opsz' 96, 'SOFT' 50; margin: 0; max-width: 20ch; }
  .sf-btn { background: var(--gs-sand); color: var(--gs-forest-deep); }
  @media (hover: hover) and (pointer: fine) { .sf-btn:hover { background: #fff; } }
  .sf-cols { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px;
    padding: clamp(36px, 5vw, 56px) 0; border-bottom: 1px solid rgba(245,239,227,0.16); }
  .sf-h { font-size: var(--gs-text-xs); font-weight: 500; color: var(--gs-sage); margin: 0 0 12px; }
  .sf-p { font-size: 16px; line-height: 1.6; margin: 0; }
  .sf-p + .sf-p { margin-top: 4px; }
  .sf-col a, .sf-col button { color: var(--gs-sand); }
  .sf-nav { display: flex; flex-wrap: wrap; gap: 10px 28px; padding: 28px 0; font-size: 15px; }
  .sf-nav a, .sf-nav button { color: var(--gs-sand); text-decoration-color: rgba(245,239,227,0.3); }
  .sf-bottom { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px 24px; font-size: var(--gs-text-xs); color: var(--gs-sage); }
  .sf-bottom p { margin: 0; }
  .sf-legal { display: flex; flex-wrap: wrap; gap: 8px 24px; }
  .sf-legal a { color: var(--gs-sage); text-decoration-color: transparent; }
  .sf-col .gs-textlink, .sf-legal .gs-textlink { text-decoration-color: rgba(245,239,227,0.3); }
  @media (max-width: 768px) {
    .sf-top { grid-template-columns: 1fr; align-items: start; }
    .sf-cols { grid-template-columns: 1fr; gap: 28px; }
  }
`;

/**
 * `overlay`: the page reserves room for the fixed header itself (the landing hero does);
 * everywhere else a spacer keeps content from starting underneath it.
 */
export function SiteHeader({ overlay = false }) {
  const { user } = useAuth();
  const { available: canInstall, install } = useInstall();
  const [installSteps, setInstallSteps] = useState(false);
  const BUSINESS = useBusiness();
  const location = useLocation();
  const goToSection = useSectionLink();
  const onHome = useHomeLink();
  const [scrolled, setScrolled] = useState(() => window.scrollY > 8);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const inProjects = location.pathname.startsWith('/projects');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    menuRef.current?.querySelector('a, button')?.focus();  // keyboard users land in the menu
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const section = (id, label) => (
    <button type="button" className="sh-link" onClick={() => goToSection(id)}>{label}</button>
  );
  const projectsLink = (
    <Link to="/projects" className="sh-link" aria-current={inProjects ? 'page' : undefined}>Projects</Link>
  );

  return (
    <>
      <style>{CHROME_CSS}</style>
      <header className={`sh gs-site ${scrolled ? 'scrolled' : ''}`}>
        <Link to="/" className="sh-logo" onClick={onHome} aria-label={`${BUSINESS.name} home`}>{BUSINESS.name}</Link>
        <nav aria-label="Main">
          <ul className="sh-links">
            {SECTIONS.map(s => <li key={s.id}>{section(s.id, s.label)}</li>)}
            <li>{projectsLink}</li>
          </ul>
        </nav>
        <div className="sh-cta">
          {user ? (
            <Link to={dashboardPath(user)} className="gs-btn gs-btn-primary gs-btn-sm">My dashboard</Link>
          ) : (
            <>
              <Link to="/login" className="gs-textlink sh-login">Log in</Link>
              <Link to="/try-studio" className="gs-btn gs-btn-primary gs-btn-sm"
                onPointerEnter={prefetchStudio} onFocus={prefetchStudio}>Design free</Link>
            </>
          )}
        </div>
        {user ? (
          <Link to={dashboardPath(user)} className="gs-btn gs-btn-primary gs-btn-sm sh-mobile-cta">Dashboard</Link>
        ) : (
          <Link to="/try-studio" className="gs-btn gs-btn-primary gs-btn-sm sh-mobile-cta"
            onTouchStart={prefetchStudio}>Design free</Link>
        )}
        <button type="button" className="sh-ham" onClick={() => setMenuOpen(o => !o)}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} aria-controls="site-menu">
          {menuOpen ? <X size={24} strokeWidth={1.75} /> : <Menu size={24} strokeWidth={1.75} />}
        </button>
      </header>

      {menuOpen && (
        // Any link or section button in the menu closes it
        <nav id="site-menu" ref={menuRef} className="sh-menu gs-site" aria-label="Main"
          onClick={e => { if (e.target.closest('a, button')) setMenuOpen(false); }}>
          <Link to="/" className="sh-link" onClick={onHome}
            aria-current={location.pathname === '/' ? 'page' : undefined}>Home</Link>
          {SECTIONS.map(s => <div key={s.id} style={{ display: 'contents' }}>{section(s.id, s.label)}</div>)}
          {projectsLink}
          <Link to="/track-record" className="sh-link" aria-current={location.pathname === '/track-record' ? 'page' : undefined}>Track record</Link>
          <div className="sh-menu-foot">
            {user ? (
              <Link to={dashboardPath(user)} className="gs-btn gs-btn-primary">My dashboard</Link>
            ) : (
              <>
                <Link to="/try-studio" className="gs-btn gs-btn-primary">Design your garden free</Link>
                <div className="sh-menu-small">
                  <Link to="/login" className="gs-textlink">Log in</Link>
                  <Link to="/register" className="gs-textlink">Create an account</Link>
                </div>
              </>
            )}
            {canInstall && (
              <div className="sh-menu-small">
                <button type="button" className="gs-textlink"
                  onClick={async () => { if (await install() === 'steps') setInstallSteps(true); }}>
                  Install the app
                </button>
              </div>
            )}
          </div>
        </nav>
      )}
      {installSteps && <InstallAppSheet onClose={() => setInstallSteps(false)} />}
      {!overlay && <div className="sh-spacer" aria-hidden="true" />}
    </>
  );
}

export function SiteFooter() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { available: canInstall, install } = useInstall();
  const [installSteps, setInstallSteps] = useState(false);
  const BUSINESS = useBusiness();  // the owner edits it in Business profile; empty fields are not shown
  const goToSection = useSectionLink();
  const onHome = useHomeLink();
  const socials = SOCIALS.filter(([k]) => BUSINESS.social?.[k]);
  const hasContact = BUSINESS.phone || BUSINESS.email;

  // No phone or email on file: the contact column offers a site visit instead (same hand-off as the landing page)
  const bookVisit = () => {
    localStorage.setItem('pending_booking_context', JSON.stringify({ serviceType: 'consultation' }));
    navigate(user ? '/book-service' : '/login');
  };

  return (
    <footer className="sf gs-site gs-on-dark">
      <style>{CHROME_CSS}</style>
      <div className="gs-wrap">
        <div className="sf-top">
          <p className="sf-line">
            {BUSINESS.tagline || 'Gardens for homes across Quezon, designed online and planted by our own crew.'}
            {BUSINESS.foundedYear ? ` Since ${BUSINESS.foundedYear}.` : ''}
          </p>
          <Link to="/try-studio" className="gs-btn sf-btn" onPointerEnter={prefetchStudio} onFocus={prefetchStudio}>
            Design your garden free
          </Link>
        </div>

        <div className="sf-cols">
          <div className="sf-col">
            <h2 className="sf-h">Where we work</h2>
            {BUSINESS.serviceArea && <p className="sf-p">{BUSINESS.serviceArea}</p>}
            {BUSINESS.address && <p className="sf-p">{BUSINESS.address}</p>}
          </div>
          <div className="sf-col">
            <h2 className="sf-h">Talk to us</h2>
            {BUSINESS.phone && (
              <p className="sf-p"><a className="gs-textlink" href={`tel:${BUSINESS.phone.replace(/\s/g, '')}`}>{BUSINESS.phone}</a></p>
            )}
            {BUSINESS.email && (
              <p className="sf-p"><a className="gs-textlink" href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a></p>
            )}
            {!hasContact && (
              <p className="sf-p"><button type="button" className="gs-textlink" onClick={bookVisit}>Book a site visit</button></p>
            )}
          </div>
          {socials.length > 0 && (
            <div className="sf-col">
              <h2 className="sf-h">Follow our work</h2>
              {socials.map(([k, label]) => (
                <p className="sf-p" key={k}><a className="gs-textlink" href={BUSINESS.social[k]} target="_blank" rel="noreferrer">{label}</a></p>
              ))}
            </div>
          )}
        </div>

        <nav className="sf-nav" aria-label="Footer">
          <Link to="/" className="gs-textlink" onClick={onHome}>Home</Link>
          <Link to="/try-studio" className="gs-textlink" onPointerEnter={prefetchStudio}>3D Studio</Link>
          <Link to="/ai-designer" className="gs-textlink">AI Designer</Link>
          {SECTIONS.map(s => <button key={s.id} type="button" className="gs-textlink" onClick={() => goToSection(s.id)}>{s.label}</button>)}
          <Link to="/projects" className="gs-textlink">Projects</Link>
          <Link to="/track-record" className="gs-textlink">Track record</Link>
          {user ? (
            <Link to={dashboardPath(user)} className="gs-textlink">My dashboard</Link>
          ) : (
            <>
              <Link to="/login" className="gs-textlink">Log in</Link>
              <Link to="/register" className="gs-textlink">Create an account</Link>
            </>
          )}
          {canInstall && (
            <button type="button" className="gs-textlink" onClick={async () => { if (await install() === 'steps') setInstallSteps(true); }}>
              Install the app
            </button>
          )}
        </nav>
        {installSteps && <InstallAppSheet onClose={() => setInstallSteps(false)} />}

        <div className="sf-bottom">
          <p>© {new Date().getFullYear()} {BUSINESS.name}</p>
          <div className="sf-legal">
            <Link to="/privacy" className="gs-textlink">Privacy notice</Link>
            <Link to="/credits" className="gs-textlink">3D model credits</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
