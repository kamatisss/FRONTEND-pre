import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import FeatureCarousel from './FeatureCarousel';
import ReviewCarousel from './ReviewCarousel';
import ScrollStory from './ScrollStory';
import { SiteHeader, SiteFooter } from './SiteChrome';
import EstimateTeaser from './EstimateTeaser';
import ProofShowcase from './ProofShowcase';
import HeroGarden from './HeroGarden';
import { prefetchStudio } from '../services/prefetch';
import { useAuth } from '../context/AuthContext';
import { BUSINESS } from '../data/business';
import { getPublicProjects, getInventoryItems } from '../services/api';
import { productImage } from '../data/productImage';

/* ─── Data ────────────────────────────────────────────────── */
// What the business really does: two free online tools, and the four services customers can book
// (ServiceBooking.SERVICE_CHOICES). A tool opens; a service opens the booking form with that service
// already chosen. Only claims the app itself shows are made here.
// ("Outdoor Lighting" was removed: there are no lights in the catalog to sell or install yet.)
const TOOLS = [
  { title: '3D garden studio', to: '/try-studio', action: 'Open the Studio', studio: true,
    desc: 'Put plants, stones and benches on a yard in real 3D, check the sun from morning to night, and watch the cost as you go. No sign-up.' },
  { title: 'AI garden design', to: '/ai-designer', action: 'Let the AI design it',
    desc: 'Give it your lot size and budget. It lays out a complete garden from plants we stock, priced from our catalog.' },
];
const CREW_SERVICES = [
  { title: 'Consultation & site visit', service: 'consultation', action: 'Book a visit',
    desc: 'We measure your yard and talk through plans and budget, so the quote matches the real site.' },
  { title: 'Planting', service: 'Softscape', action: 'Book planting',
    desc: 'Soil prepared, beds planted and mulched. Progress photos as we go; you sign off at the end.' },
  { title: 'Hardscaping', service: 'hardscaping', action: 'Book hardscaping',
    desc: 'Stone paths, borders, rock features and garden furniture, set by the crew that plants your garden.' },
  { title: 'Garden maintenance', service: 'maintenance', action: 'Book maintenance',
    desc: 'Lawn care, trimming, weeding and replanting on dates you choose.' },
];

// The closing section's photograph. Until a real one exists the section shows a clearly marked
// placeholder. To add it: put the file in public/ (e.g. public/photos/finished-garden.webp, about
// 2400 × 1400, a finished client garden in late-afternoon light, shared with the client's consent)
// and set the path here.
const CLOSING_PHOTO = null;

const catalogImage = productImage;
const CATEGORY_LABEL = { plant: 'Plant', hardscape: 'Stone', furniture: 'Furniture' };
const peso = (n) => `₱${Math.round(Number(n)).toLocaleString('en-PH')}`;

// A mix across categories, preferring items that can be placed in 3D
// 9 fills the catalog grid exactly: one large tile (2 × 2) and eight small ones, at 4, 3 and 2 columns.
// A nursery leads with plants: 5 plants, 2 stones, 2 furniture, interleaved, a plant in the large tile.
// Items that share a 3D model (a rock and its "small stones" version) look identical: one of each.
const PALETTE_ORDER = ['plant', 'plant', 'hardscape', 'plant', 'furniture', 'plant', 'hardscape', 'plant', 'furniture'];
function pickPalette(items, n = 9) {
  const seen = new Set();
  const usable = items
    .filter(i => catalogImage(i))
    .sort((a, b) => Number(!!b.model_file) - Number(!!a.model_file))
    .filter(i => { const key = i.model_file || `id:${i.id}`; if (seen.has(key)) return false; seen.add(key); return true; });
  const byCat = {};
  usable.forEach(i => { (byCat[i.category] = byCat[i.category] || []).push(i); });
  const picked = [];
  PALETTE_ORDER.forEach(cat => { const next = byCat[cat]?.shift(); if (next) picked.push(next); });
  // Short of a category: fill from whatever is left
  Object.values(byCat).flat().forEach(i => { if (picked.length < n) picked.push(i); });
  return picked.slice(0, n);
}

/* ══════════════════════════════════════════════════════════════
   MAIN COMPONENT
══════════════════════════════════════════════════════════════ */
export default function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [hasProjects,  setHasProjects]  = useState(false);  // any published project: the reviews link to them
  const [palette,      setPalette]      = useState([]);

  useEffect(() => {
    // Featured portfolio projects, falling back to the most recent published ones
    getPublicProjects({ limit: 1 })
      .then(d => setHasProjects(d.results.length > 0))
      .catch(() => {});
    getInventoryItems().then(items => setPalette(pickPalette(items))).catch(() => {});
  }, []);

  useEffect(() => {
    // Force scrolling to work regardless of parent layout constraints
    const html = document.documentElement;
    const body = document.body;

    const prev = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      htmlHeight: html.style.height,
      bodyHeight: body.style.height,
    };

    html.style.overflow = 'auto';
    html.style.height = 'auto';
    body.style.overflow = 'visible';
    body.style.height = 'auto';

    return () => {
      html.style.overflow = prev.htmlOverflow;
      html.style.height = prev.htmlHeight;
      body.style.overflow = prev.bodyOverflow;
      body.style.height = prev.bodyHeight;
    };
  }, []);

  // A service card opens the booking form with that service chosen (the same handoff as "Book a similar
  // project" in the Project Hub); signed-out visitors log in first and land on the form.
  const bookService = (serviceType) => {
    localStorage.setItem('pending_booking_context', JSON.stringify({ serviceType }));
    navigate(user ? '/book-service' : '/login');
  };

  return (
    <div className="gs-site" style={{ fontFamily: 'var(--gs-font-body)', color: 'var(--gs-ink)', background: 'var(--gs-sand)', minHeight: '100vh' }}>

      {/* ══ GLOBAL STYLES ══ */}
      <style>{`

        * { box-sizing: border-box; }

        html, body {
          height: auto !important;
          min-height: 100%;
        }
        /* The page scrolls on html (the viewport). Body must not become a scroll box itself,
           or position: sticky (the scroll story's pinned picture) stops working: clip, not hidden. */
        html { overflow-x: hidden; overflow-y: auto !important; }
        body { overflow-x: hidden; overflow-x: clip !important; overflow-y: visible !important; }

        /* Remove any overflow:hidden that wrapper layouts might inject */
        #root, #app, [data-reactroot] {
          overflow: visible !important;
          height: auto !important;
          min-height: 100%;
        }

        /* ── Hero: headline and lead, then the live 3D garden as a full-width stage ── */
        .lp-hero { background: var(--gs-sand); padding-top: calc(var(--site-nav-h) + clamp(28px, 5vw, 72px)); }
        .lp-hero-top { display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 4fr); gap: 28px 64px;
          align-items: end; padding-bottom: clamp(32px, 5vw, 56px); }
        .lp-hero-h1 { margin: 0; max-width: 11ch; color: var(--gs-forest); text-wrap: balance;
          font-family: var(--gs-font-display); font-weight: 340; font-size: var(--gs-text-display);
          line-height: 0.98; letter-spacing: -0.025em; font-variation-settings: 'opsz' 144, 'SOFT' 30; }
        .lp-hero-lead { margin: 0 0 24px; max-width: 34ch; color: var(--gs-ink-muted);
          font-size: var(--gs-text-lead); line-height: 1.5; }
        .lp-hero-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 14px 24px; }
        .lp-hero-actions .gs-textlink { font-size: var(--gs-text-sm); color: var(--gs-ink); }
        @media (max-width: 767px) {
          .lp-hero-top { grid-template-columns: 1fr; }
          .lp-hero-lead { margin-bottom: 20px; }
          .lp-hero-actions .gs-btn { flex: 1 1 100%; }
        }

        /* ── The two-part story: design it free (sand) | our crew builds it (forest, to the screen edge) ── */
        .lp-split { background: linear-gradient(to right, var(--gs-sand) 50%, var(--gs-forest-deep) 50%); }
        .lp-split-grid { display: grid; grid-template-columns: 1fr 1fr; }
        .lp-split-half { padding-block: clamp(72px, 10vw, 136px); }
        .lp-split-free { padding-right: clamp(32px, 5vw, 80px); }
        .lp-split-crew { padding-left: clamp(32px, 5vw, 80px); background: var(--gs-forest-deep); color: var(--gs-sand); }
        .lp-h2 { margin: 0; font-family: var(--gs-font-display); font-weight: 380; font-size: var(--gs-text-h2);
          line-height: 1.08; letter-spacing: -0.015em; font-variation-settings: 'opsz' 96, 'SOFT' 30; text-wrap: balance; }
        .lp-split-free .lp-h2 { color: var(--gs-forest); }
        .lp-split-intro { margin: 16px 0 0; max-width: 40ch; font-size: var(--gs-text-base); line-height: 1.6; color: var(--gs-ink-muted); }
        .lp-split-crew .lp-split-intro { color: var(--gs-sage); }

        .lp-tools { list-style: none; margin: clamp(40px, 5vw, 56px) 0 0; padding: 0; }
        .lp-tool { padding: 28px 0; border-top: 1px solid var(--gs-line); }
        .lp-tool h3 { margin: 0 0 8px; font-family: var(--gs-font-display); font-weight: 400; font-size: var(--gs-text-h3);
          line-height: 1.2; letter-spacing: -0.01em; color: var(--gs-ink); font-variation-settings: 'opsz' 48; }
        .lp-tool p { margin: 0 0 14px; max-width: 46ch; font-size: var(--gs-text-sm); line-height: 1.6; color: var(--gs-ink-muted); }
        .lp-tool .gs-textlink { font-size: var(--gs-text-sm); color: var(--gs-ink); }
        .lp-split-note { margin: 0; padding-top: 24px; border-top: 1px solid var(--gs-line); font-size: var(--gs-text-xs); line-height: 1.6; color: var(--gs-ink-muted); }
        .lp-split-note .gs-textlink { color: var(--gs-ink); }

        /* Crew services: a ruled list; the whole row books */
        .lp-crew { list-style: none; margin: clamp(40px, 5vw, 56px) 0 0; padding: 0; border-bottom: 1px solid rgba(245,239,227,0.16); }
        .lp-crew li { border-top: 1px solid rgba(245,239,227,0.16); }
        .lp-crew button { width: 100%; display: grid; grid-template-columns: 1fr auto; align-items: baseline; gap: 6px 24px;
          padding: 22px 0; background: none; border: none; color: inherit; font: inherit; text-align: left; cursor: pointer;
          -webkit-tap-highlight-color: transparent; transition: transform var(--gs-dur-press) var(--gs-ease-out); }
        .lp-crew button:active { transform: scale(0.99); }
        .lp-crew-name { font-family: var(--gs-font-display); font-weight: 400; font-size: clamp(21px, 2vw, 24px); line-height: 1.25;
          letter-spacing: -0.005em; font-variation-settings: 'opsz' 36; }
        .lp-crew-desc { grid-column: 1; font-size: var(--gs-text-sm); line-height: 1.55; color: var(--gs-sage); max-width: 44ch; }
        .lp-crew-action { grid-column: 2; grid-row: 1; font-size: var(--gs-text-sm); font-weight: 500; color: var(--gs-sand);
          text-decoration: underline; text-underline-offset: 4px; text-decoration-thickness: 1px;
          text-decoration-color: rgba(245,239,227,0.3); transition: text-decoration-color var(--gs-dur-ui) ease, color var(--gs-dur-ui) ease; white-space: nowrap; }
        .lp-crew-name { transition: color var(--gs-dur-ui) ease; }
        @media (hover: hover) and (pointer: fine) {
          .lp-crew button:hover .lp-crew-action { text-decoration-color: var(--gs-clay-soft); color: var(--gs-clay-soft); }
          .lp-crew button:hover .lp-crew-name { color: #fff; }
        }
        .lp-crew button:focus-visible { outline-offset: 4px; }

        @media (max-width: 860px) {
          .lp-split { background: var(--gs-sand); }
          .lp-split-grid { grid-template-columns: 1fr; }
          .lp-split-free { padding-right: 0; padding-bottom: 64px; }
          /* The forest half runs edge to edge on phones too */
          .lp-split-crew { margin-inline: calc(-1 * var(--gs-gutter)); padding: 64px var(--gs-gutter) 72px; }
        }
        @media (max-width: 480px) {
          .lp-crew button { grid-template-columns: 1fr; }
          .lp-crew-desc { grid-row: 2; }
          .lp-crew-action { grid-column: 1; grid-row: 3; margin-top: 8px; }
        }

        /* ── Catalog: every render on the same warm stage (multiply drops the renders' white backdrop) ── */
        .lp-cat { background: var(--gs-sand); padding: clamp(80px, 11vw, 144px) 0; }
        .lp-cat-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 20px 48px;
          margin-bottom: clamp(32px, 5vw, 56px); }
        .lp-cat-head .lp-h2 { color: var(--gs-forest); max-width: 18ch; }
        .lp-cat-head p { margin: 14px 0 0; max-width: 44ch; font-size: var(--gs-text-base); line-height: 1.6; color: var(--gs-ink-muted); }
        .lp-cat-head .gs-textlink { font-size: var(--gs-text-sm); color: var(--gs-ink); flex-shrink: 0; }
        .lp-cat-grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: clamp(12px, 1.6vw, 20px); }
        .lp-cat-grid .big { grid-column: span 2; grid-row: span 2; }
        .lp-cat-item { display: flex; flex-direction: column; height: 100%; color: inherit; text-decoration: none; -webkit-tap-highlight-color: transparent; }
        .lp-cat-stage { position: relative; flex: none; aspect-ratio: 1; border-radius: var(--gs-radius-lg); overflow: hidden; background: var(--gs-sand-deep); }
        /* The large tile fills its two rows; the small ones stay square whatever their caption does */
        .lp-cat-grid .big .lp-cat-stage { flex: 1; min-height: 0; aspect-ratio: auto; }
        /* The renders share one studio backdrop: filling the tile makes that backdrop the stage itself */
        .lp-cat-stage img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
          mix-blend-mode: multiply; transition: transform 350ms var(--gs-ease-out); }
        .lp-cat-cap { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 12px 2px 0; }
        .lp-cat-name { margin: 0; font-family: var(--gs-font-display); font-weight: 400; font-size: 19px; line-height: 1.25; color: var(--gs-ink);
          font-variation-settings: 'opsz' 24; text-decoration: underline; text-decoration-color: transparent; text-underline-offset: 4px;
          text-decoration-thickness: 1px; transition: text-decoration-color var(--gs-dur-ui) ease; }
        .lp-cat-grid .big .lp-cat-name { font-size: var(--gs-text-h3); }
        .lp-cat-meta { margin: 2px 0 0; font-size: var(--gs-text-xs); color: var(--gs-ink-muted); }
        .lp-cat-price { font-size: var(--gs-text-sm); color: var(--gs-ink); font-variant-numeric: tabular-nums; white-space: nowrap; }
        .lp-cat-item:active .lp-cat-stage img { transform: scale(0.98); transition-duration: var(--gs-dur-press); }
        @media (hover: hover) and (pointer: fine) {
          .lp-cat-item:hover .lp-cat-stage img { transform: scale(1.04); }
          .lp-cat-item:hover .lp-cat-name { text-decoration-color: currentColor; }
        }
        @media (max-width: 1024px) {
          .lp-cat-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
          .lp-cat-cap { flex-direction: column; gap: 2px; }
        }
        @media (max-width: 640px) {
          .lp-cat-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .lp-cat-grid .big .lp-cat-stage { aspect-ratio: 1; }
          .lp-cat-cap { flex-direction: column; gap: 2px; }
          .lp-cat-name { font-size: 17px; }
        }
        @media (prefers-reduced-motion: reduce) { .lp-cat-stage img { transition: none; } }

        /* ── Closing: a full-bleed photograph with one specific next step on a sand card ── */
        .lp-close { position: relative; min-height: min(86vh, 820px); display: flex; align-items: flex-end;
          padding: clamp(80px, 12vw, 160px) 0 clamp(40px, 6vw, 72px); background: var(--gs-forest); overflow: hidden; }
        .lp-close-photo { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
        /* Desktop: the note sits top right, clear of the card; phones: centred in the band */
        .lp-close-ph { position: absolute; inset: 0; display: grid; place-items: start end; padding: clamp(24px, 4vw, 48px);
          background: repeating-linear-gradient(135deg, var(--gs-forest) 0 22px, #234532 22px 44px); }
        .lp-close-ph p { margin: 0; max-width: 34ch; padding: 14px 18px; border: 1px dashed rgba(245,239,227,0.45); border-radius: var(--gs-radius);
          font-size: var(--gs-text-xs); line-height: 1.6; color: var(--gs-sand); text-align: center; background: rgba(22,48,31,0.6); }
        .lp-close .gs-wrap { position: relative; z-index: 1; }
        .lp-close-card { width: min(540px, 100%); background: var(--gs-sand); border-radius: var(--gs-radius-lg);
          padding: clamp(28px, 4vw, 44px); box-shadow: 0 24px 60px rgba(0,0,0,0.25); }
        .lp-close-card .lp-h2 { color: var(--gs-forest); }
        .lp-close-card > p { margin: 14px 0 0; font-size: var(--gs-text-base); line-height: 1.6; color: var(--gs-ink-muted); }
        .lp-close-tips { margin: 20px 0 0; padding: 16px 0 0; border-top: 1px solid var(--gs-line); font-size: var(--gs-text-sm); line-height: 1.6; color: var(--gs-ink); }
        .lp-close-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 14px 24px; margin-top: 28px; }
        .lp-close-actions .gs-textlink { font-size: var(--gs-text-sm); color: var(--gs-ink); }
        @media (max-width: 767px) {
          /* Phones: the photo becomes a band above the card instead of a backdrop behind it */
          .lp-close { display: block; min-height: 0; padding: 0; background: var(--gs-sand); }
          .lp-close-media { position: relative; aspect-ratio: 4 / 3; }
          .lp-close-ph { place-items: center; }
          .lp-close .gs-wrap { padding-top: 0; }
          .lp-close-card { margin-top: -48px; box-shadow: none; padding: 28px 20px 8px; border-radius: var(--gs-radius-lg) var(--gs-radius-lg) 0 0;
            margin-inline: calc(-1 * var(--gs-gutter) + 8px); width: auto; }
          .lp-close-actions .gs-btn { flex: 1 1 100%; }
          .lp-close-card { padding-bottom: clamp(56px, 12vw, 80px); }
        }

      `}</style>

      <SiteHeader overlay />
      <main>

      {/* ══ HERO — the live 3D garden is the hero; no badge, stats row or scroll cue ══ */}
      <section className="lp-hero" aria-labelledby="lp-hero-title">
        <div className="gs-wrap lp-hero-top">
          <h1 id="lp-hero-title" className="lp-hero-h1">Gardens drawn by you, planted by us.</h1>
          <div>
            <p className="lp-hero-lead">
              Design your yard in 3D on your phone, free. When it looks right, our own crew in Quezon plants and builds it.
            </p>
            <div className="lp-hero-actions">
              <Link to="/try-studio" className="gs-btn gs-btn-primary"
                onPointerEnter={prefetchStudio} onFocus={prefetchStudio} onTouchStart={prefetchStudio}>
                Design your garden free
              </Link>
              <Link to="/ai-designer" className="gs-textlink">Or let the AI draft one</Link>
            </div>
          </div>
        </div>
        {/* Live 3D garden on any device with a real GPU; the image carousel everywhere else */}
        <HeroGarden fallback={<FeatureCarousel />} />
      </section>

      {/* ══ THE TWO-PART STORY — design it yourself free | our crew builds it (id kept: the header's "Services" link) ══ */}
      <section id="services" className="lp-split">
        <div className="gs-wrap lp-split-grid">
          <div className="lp-split-half lp-split-free">
            <h2 className="lp-h2">Design it yourself, free.</h2>
            <p className="lp-split-intro">Two tools in your browser, both priced from the plants we actually stock.</p>
            <ul className="lp-tools">
              {TOOLS.map(tool => (
                <li key={tool.title} className="lp-tool">
                  <h3>{tool.title}</h3>
                  <p>{tool.desc}</p>
                  <Link to={tool.to} className="gs-textlink"
                    {...(tool.studio ? { onPointerEnter: prefetchStudio, onFocus: prefetchStudio } : {})}>
                    {tool.action}
                  </Link>
                </li>
              ))}
            </ul>
            {!user && (
              <p className="lp-split-note">
                The AI designer, turning a photo of your own yard into 3D, and saving designs need a free account.{' '}
                <Link to="/register" className="gs-textlink">Create one</Link>
              </p>
            )}
          </div>

          <div className="lp-split-half lp-split-crew gs-on-dark">
            <h2 className="lp-h2">Our crew builds it.</h2>
            <p className="lp-split-intro">
              The same local team plants, builds and looks after gardens across {BUSINESS.serviceArea}.
            </p>
            <ul className="lp-crew">
              {CREW_SERVICES.map(svc => (
                <li key={svc.service}>
                  <button type="button" onClick={() => bookService(svc.service)}>
                    <span className="lp-crew-name">{svc.title}</span>
                    <span className="lp-crew-action">{svc.action}</span>
                    <span className="lp-crew-desc">{svc.desc}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ══ HOW IT WORKS — scroll story: photo → terrain → plants → light → estimate → crew ══ */}
      <ScrollStory />

      {/* ══ INSTANT ESTIMATE — yard size → price range, hands off to the AI Designer or Studio ══ */}
      <EstimateTeaser />

      {/* ══ CATALOG — real catalog items, placeable in the 3D Studio ══ */}
      {/* Only once there are enough product pictures to fill the grid */}
      {palette.length >= 5 && (
        <section className="lp-cat" aria-labelledby="lp-cat-title">
          <div className="gs-wrap">
            <div className="lp-cat-head">
              <div>
                <h2 id="lp-cat-title" className="lp-h2">Plants and materials from our nursery.</h2>
                <p>Every one of these can go into your 3D design at its real size, and its price goes straight into your estimate.</p>
              </div>
              <Link to="/try-studio" className="gs-textlink" onPointerEnter={prefetchStudio} onFocus={prefetchStudio}>Try them in 3D</Link>
            </div>
            <ul className="lp-cat-grid">
              {palette.slice(0, 9).map((item, i) => {
                const name = item.name.replace(/_/g, ' ');
                const price = Number(item.unit_price) > 0 ? peso(item.unit_price) : null;
                return (
                  <li key={item.id} className={i === 0 && palette.length >= 9 ? 'big' : undefined}>
                    <Link to="/try-studio" className="lp-cat-item" onPointerEnter={prefetchStudio} onFocus={prefetchStudio}
                      aria-label={`${name}${price ? `, ${price} each` : ''}. Try it in the 3D Studio`}>
                      <div className="lp-cat-stage">
                        <img src={catalogImage(item)} alt="" loading="lazy" decoding="async" width="800" height="800"
                          onError={() => setPalette(list => list.filter(x => x.id !== item.id))} />
                      </div>
                      <div className="lp-cat-cap">
                        <div>
                          <p className="lp-cat-name">{name}</p>
                          <p className="lp-cat-meta">{CATEGORY_LABEL[item.category] || item.category}{item.model_file ? ', placeable in 3D' : ''}</p>
                        </div>
                        {price && <span className="lp-cat-price">{price} each</span>}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}

      {/* ══ PROOF — before/after and 3D design vs built, once projects are published (renders nothing until then) ══ */}
      <ProofShowcase />

      {/* ══ REVIEWS — the rating and track record set large, then the customers' own words ══ */}
      <ReviewCarousel hasProjects={hasProjects} />

      {/* ══ CLOSING — one specific next step: a photo of their yard ══ */}
      <section className="lp-close" aria-labelledby="lp-close-title">
        <div className="lp-close-media">
          {CLOSING_PHOTO ? (
            <img className="lp-close-photo" src={CLOSING_PHOTO} alt="A finished garden built by our crew" loading="lazy" decoding="async" />
          ) : (
            <div className="lp-close-ph">
              <p>Photo needed: a wide shot of a finished client garden in late-afternoon light, about 2400 × 1400. Set CLOSING_PHOTO in LandingPage.jsx.</p>
            </div>
          )}
        </div>
        <div className="gs-wrap">
          <div className="lp-close-card">
            <h2 id="lp-close-title" className="lp-h2">Start with a photo of your yard.</h2>
            <p>Upload it in the Studio and it becomes 3D ground you can plant on, at your yard's real size. A free account keeps it saved.</p>
            <p className="lp-close-tips">For the best result: daylight, the whole yard in frame, phone held at eye level from where you'd usually stand.</p>
            <div className="lp-close-actions">
              {/* /studio holds the photo upload; signed-out visitors sign in first and come straight back */}
              <Link to="/studio" className="gs-btn gs-btn-primary" onPointerEnter={prefetchStudio} onFocus={prefetchStudio}>
                Upload a yard photo
              </Link>
              <Link to="/try-studio" className="gs-textlink" onPointerEnter={prefetchStudio} onFocus={prefetchStudio}>No photo? Use our sample yard</Link>
            </div>
          </div>
        </div>
      </section>

      </main>
      <SiteFooter />

    </div>
  );
}
