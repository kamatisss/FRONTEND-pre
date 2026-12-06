import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Minus, Plus } from 'lucide-react';
import { getQuickEstimate } from '../services/api';
import { loadStudioDraft, saveStudioDraft, saveAiPrefill } from '../services/guestSession';
import { prefetchStudio } from '../services/prefetch';
import { DEFAULT_TIME_OF_DAY } from '../data/studioLight';

/*
 * Landing "what would my garden cost?" calculator. The server builds a typical planting for the
 * yard from in-stock catalog plants and prices it with the same rate card as the Studio and the
 * AI Designer (GET /pricing/quick/). The result hands the yard size (and budget) to either tool.
 *
 * Shown as the page's dark forest section: the inputs on the left, the price set large in serif on
 * the right with its breakdown as a leader-dotted list. Colours from the public-site tokens (index.css).
 */

const SIDE = { min: 2, max: 50 };
const PRESETS = [
  { label: 'Small', w: 5, l: 4 },
  { label: 'Medium', w: 10, l: 8 },
  { label: 'Large', w: 15, l: 12 },
];
const FULLNESS = [
  { key: 'light',    label: 'Light',    hint: 'Open lawn with a few plants' },
  { key: 'balanced', label: 'Balanced', hint: 'Layered beds along the edges' },
  { key: 'full',     label: 'Full',     hint: 'Lush, every bed planted' },
];
const MODES = [
  { key: 'install', label: 'Crew installs' },
  { key: 'plants',  label: 'Plants only' },
];

const clampSide = (v) => Math.min(SIDE.max, Math.max(SIDE.min, Math.round(Number(v) || SIDE.min)));
const peso = (n) => `₱${Number(n).toLocaleString('en-PH')}`;

function SideInput({ id, label, value, onChange }) {
  const [text, setText] = useState(String(value));
  useEffect(() => { setText(String(value)); }, [value]);
  const commit = (v) => { const n = clampSide(v); onChange(n); setText(String(n)); };
  return (
    <div className="et-side">
      <label htmlFor={id}>{label}</label>
      <div className="et-stepper">
        <button type="button" onClick={() => commit(value - 1)} disabled={value <= SIDE.min} aria-label={`Smaller ${label.toLowerCase()}`}><Minus size={16} strokeWidth={1.75} /></button>
        <input id={id} type="number" inputMode="numeric" min={SIDE.min} max={SIDE.max} value={text}
          onChange={e => { setText(e.target.value); if (e.target.value !== '' && Number(e.target.value) >= SIDE.min) onChange(clampSide(e.target.value)); }}
          onBlur={e => commit(e.target.value)} />
        <span className="unit">m</span>
        <button type="button" onClick={() => commit(value + 1)} disabled={value >= SIDE.max} aria-label={`Larger ${label.toLowerCase()}`}><Plus size={16} strokeWidth={1.75} /></button>
      </div>
    </div>
  );
}

function Segmented({ label, options, value, onChange }) {
  return (
    <div className="et-seg" role="group" aria-label={label}>
      {options.map(o => (
        <button key={o.key} type="button" aria-pressed={value === o.key} onClick={() => onChange(o.key)}>{o.label}</button>
      ))}
    </div>
  );
}

export default function EstimateTeaser() {
  const navigate = useNavigate();
  const [width, setWidth] = useState(10);
  const [length, setLength] = useState(8);
  const [fullness, setFullness] = useState('balanced');
  const [mode, setMode] = useState('install');
  // Only start asking the server once the visitor is close
  const [near, setNear] = useState(() => !window.IntersectionObserver);
  const [result, setResult] = useState(null);     // last answer, tagged with the inputs it was for
  const [failed, setFailed] = useState(false);
  const sectionRef = useRef(null);
  const resultRef = useRef(null);
  const requestNo = useRef(0);
  const area = width * length;
  const inputs = `${area}|${fullness}|${mode}`;
  const loading = !failed && result?.inputs !== inputs;

  useEffect(() => {
    if (near || !sectionRef.current) return undefined;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '600px 0px' });
    io.observe(sectionRef.current);
    return () => io.disconnect();
  }, [near]);

  // Debounced: stepping through sizes sends one request, and a late answer never replaces a newer one
  useEffect(() => {
    if (!near) return undefined;
    const no = ++requestNo.current;
    const t = setTimeout(() => {
      getQuickEstimate(area, fullness, mode)
        .then(r => { if (no === requestNo.current) { setResult({ ...r, inputs: `${area}|${fullness}|${mode}` }); setFailed(false); } })
        .catch(() => { if (no === requestNo.current) setFailed(true); });
    }, 300);
    return () => clearTimeout(t);
  }, [near, area, fullness, mode]);

  // No catalog to price from (or the server is down before we ever had a number): leave the page as it was
  if (failed && !result) return null;

  const installed = mode === 'install';
  const single = result && result.low === result.high;
  const lines = result ? result.lines.filter(l => l.amount > 0) : [];

  const designWithAI = () => {
    saveAiPrefill({
      lotWidth: width, lotLength: length, install: installed, source: 'estimate',
      budgetRange: result ? { min: result.low, max: result.high } : null,
    });
    navigate('/ai-designer');
  };
  const designMyself = () => {
    // Never replace a design the visitor already started; otherwise the Studio opens at their yard size
    if (!loadStudioDraft()?.placedItems?.length) {
      saveStudioDraft({ designName: 'My Garden', placedItems: [], sizeOnly: true,
        dimensions: { width, length, terrainType: 'flat' }, terrainHeight: 1.5, timeOfDay: DEFAULT_TIME_OF_DAY });
    }
    navigate('/try-studio');
  };

  return (
    <section id="estimate" ref={sectionRef} className="et gs-on-dark" aria-labelledby="et-title">
      <style>{`
        .et { background: var(--gs-forest-deep); color: var(--gs-sand); padding: clamp(80px, 11vw, 144px) 0; }
        .et-grid { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 48px clamp(48px, 7vw, 112px); align-items: start; }
        .et h2 { margin: 0; font-family: var(--gs-font-display); font-weight: 380; font-size: var(--gs-text-h2); line-height: 1.08;
          letter-spacing: -0.015em; font-variation-settings: 'opsz' 96, 'SOFT' 30; text-wrap: balance; }
        .et-lead { margin: 14px 0 0; max-width: 38ch; font-size: var(--gs-text-base); line-height: 1.6; color: var(--gs-sage); }
        .et-form { margin-top: clamp(36px, 5vw, 48px); }
        .et-label { display: block; font-size: var(--gs-text-sm); font-weight: 500; margin: 0 0 10px; }
        .et-block + .et-block { margin-top: 28px; }
        .et-sides { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .et-side label { display: block; font-size: var(--gs-text-xs); color: var(--gs-sage); margin-bottom: 6px; }
        .et-stepper { display: flex; align-items: center; border: 1px solid rgba(245,239,227,0.24); border-radius: var(--gs-radius); overflow: hidden; }
        .et-stepper:focus-within { outline: 2px solid var(--gs-clay-soft); outline-offset: 2px; }
        .et-stepper button { width: 44px; height: 48px; flex-shrink: 0; border: none; background: transparent; color: var(--gs-sand); cursor: pointer;
          display: flex; align-items: center; justify-content: center; transition: background-color var(--gs-dur-ui) ease; }
        .et-stepper button:focus-visible { outline: none; background: rgba(245,239,227,0.12); }
        .et-stepper button:active:not(:disabled) { background: rgba(245,239,227,0.16); }
        .et-stepper button:disabled { color: rgba(245,239,227,0.3); cursor: default; }
        @media (hover: hover) and (pointer: fine) { .et-stepper button:hover:not(:disabled) { background: rgba(245,239,227,0.08); } }
        .et-stepper input { width: 100%; min-width: 0; border: none; outline: none; text-align: right; padding: 0 2px; background: transparent; color: var(--gs-sand);
          font-family: var(--gs-font-display); font-size: 22px; font-weight: 400; font-variant-numeric: tabular-nums lining-nums; -moz-appearance: textfield; }
        .et-stepper input::-webkit-outer-spin-button, .et-stepper input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
        .et-stepper .unit { padding: 0 8px 0 4px; font-size: var(--gs-text-sm); color: var(--gs-sage); }
        .et-presets { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; }
        .et-presets button, .et-seg button { min-height: 40px; padding: 0 12px; border-radius: var(--gs-radius); border: 1px solid rgba(245,239,227,0.24);
          background: transparent; color: var(--gs-sand); font: inherit; font-size: 14px; cursor: pointer;
          transition: background-color var(--gs-dur-ui) ease, color var(--gs-dur-ui) ease, border-color var(--gs-dur-ui) ease, transform var(--gs-dur-press) var(--gs-ease-out); }
        .et-presets button:active, .et-seg button:active { transform: scale(0.97); }
        .et-presets button[aria-pressed="true"], .et-seg button[aria-pressed="true"] { background: var(--gs-sand); color: var(--gs-forest-deep); border-color: var(--gs-sand); }
        @media (hover: hover) and (pointer: fine) {
          .et-presets button[aria-pressed="false"]:hover, .et-seg button[aria-pressed="false"]:hover { border-color: rgba(245,239,227,0.5); }
        }
        .et-area { margin-left: auto; font-size: 14px; color: var(--gs-sage); font-variant-numeric: tabular-nums; }
        .et-seg { display: grid; grid-auto-columns: 1fr; grid-auto-flow: column; gap: 8px; }
        .et-hint { font-size: 14px; color: var(--gs-sage); margin: 10px 0 0; }

        /* The result: the number is the section's centre of gravity */
        .et-result { border-left: 1px solid rgba(245,239,227,0.16); padding-left: clamp(32px, 5vw, 72px); scroll-margin-top: 88px; }
        .et-kicker { margin: 0 0 6px; font-size: var(--gs-text-sm); color: var(--gs-sage); }
        .et-price { margin: 0; font-family: var(--gs-font-display); font-weight: 340; font-size: clamp(38px, 4.6vw, 64px); line-height: 1.05;
          letter-spacing: -0.02em; font-variant-numeric: tabular-nums lining-nums; font-variation-settings: 'opsz' 144, 'SOFT' 30;
          transition: opacity 200ms ease; }
        .et-price .dash { color: var(--gs-sage); font-weight: 300; }
        .et-price .n { white-space: nowrap; }
        .et-price[data-loading="true"] { opacity: .5; }
        .et-sub { font-size: var(--gs-text-sm); color: var(--gs-sage); margin: 12px 0 0; }
        .et-lines { list-style: none; margin: 32px 0 0; padding: 0; }
        .et-lines li { display: flex; align-items: baseline; gap: 10px; padding: 9px 0; font-size: var(--gs-text-sm); }
        .et-lines li .lbl { color: var(--gs-sand); }
        .et-lines li .dots { flex: 1; min-width: 16px; border-bottom: 1px dotted rgba(245,239,227,0.3); transform: translateY(-4px); }
        .et-lines li b { font-weight: 500; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .et-note { font-size: var(--gs-text-xs); color: var(--gs-sage); line-height: 1.6; margin: 20px 0 0; max-width: 52ch; }
        .et-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 14px 24px; margin-top: 32px; }
        .et-self { color: var(--gs-sand); font-size: var(--gs-text-sm); text-decoration-color: rgba(245,239,227,0.35); }
        .et-live { display: none; }
        .et-skel p, .et-skel li { color: transparent; }
        .et-skel .et-price .n, .et-skel .et-sub, .et-skel li { border-radius: var(--gs-radius); background: rgba(245,239,227,0.07); }
        .et-skel .et-sub { width: 14em; }
        .et-skel li { background-clip: content-box; } /* rows keep their real padding, only the text area is shaded */
        @media (max-width: 900px) {
          .et-grid { grid-template-columns: 1fr; }
          .et-result { border-left: none; padding-left: 0; border-top: 1px solid rgba(245,239,227,0.16); padding-top: 40px; }
          .et-actions .gs-btn { flex: 1 1 100%; }
          /* Phones: the result is below the controls, so a pinned bar shows the price changing */
          .et-live { position: sticky; bottom: 12px; z-index: 2; display: flex; align-items: center; justify-content: space-between; gap: 10px;
            width: 100%; margin-top: 28px; padding: 12px 16px; border: none; border-radius: var(--gs-radius-lg); background: var(--gs-sand); color: var(--gs-forest-deep);
            cursor: pointer; box-shadow: 0 10px 30px rgba(0,0,0,0.3); text-align: left; font: inherit; }
          .et-live span { font-size: var(--gs-text-xs); color: var(--gs-ink-muted); }
          .et-live b { font-family: var(--gs-font-display); font-size: 20px; font-weight: 450; font-variant-numeric: tabular-nums lining-nums; white-space: nowrap; transition: opacity 200ms ease; }
          .et-live b[data-loading="true"] { opacity: .5; }
        }
        @media (prefers-reduced-motion: reduce) { .et-price, .et-live b, .et-presets button, .et-seg button { transition: none; } }
      `}</style>

      <div className="gs-wrap et-grid">
        <div>
          <h2 id="et-title">What would your garden cost?</h2>
          <p className="et-lead">Enter your yard size. The price is worked out from our own plant prices and crew rates.</p>

          <div className="et-form">
            <div className="et-block">
              <span className="et-label">Yard size</span>
              <div className="et-sides">
                <SideInput id="et-width" label="Width" value={width} onChange={setWidth} />
                <SideInput id="et-length" label="Length" value={length} onChange={setLength} />
              </div>
              <div className="et-presets">
                {PRESETS.map(p => (
                  <button key={p.label} type="button" aria-pressed={width === p.w && length === p.l}
                    onClick={() => { setWidth(p.w); setLength(p.l); }}>{p.label}, {p.w} × {p.l} m</button>
                ))}
                <span className="et-area">{area.toLocaleString('en-PH')} m²</span>
              </div>
            </div>

            <div className="et-block">
              <span className="et-label">How full?</span>
              <Segmented label="How full" options={FULLNESS} value={fullness} onChange={setFullness} />
              <p className="et-hint">{FULLNESS.find(f => f.key === fullness).hint}</p>
            </div>

            <div className="et-block">
              <span className="et-label">Who plants it?</span>
              <Segmented label="Who plants it" options={MODES} value={mode} onChange={setMode} />
              <p className="et-hint">{installed
                ? 'Includes site preparation, soil, planting labour and delivery.'
                : 'Plants from our nursery delivered to you. You plant them yourself.'}</p>
            </div>

            {/* Always rendered so its space is held; hidden until there's a price */}
            <button type="button" className="et-live" aria-hidden="true" tabIndex={-1} style={result ? undefined : { visibility: 'hidden' }}
              onClick={() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              <span>Estimate, see the breakdown</span>
              <b data-loading={loading}>{result ? (single ? peso(result.total) : <>{peso(result.low)} – {peso(result.high)}</>) : '₱0'}</b>
            </button>
          </div>
        </div>

        <div className="et-result" ref={resultRef}>
          <p className="et-kicker">{installed ? 'Installed by our crew' : 'Plants delivered'}</p>
          <div aria-live="polite">
            {result ? (
              <>
                <p className="et-price" data-loading={loading}>
                  {single ? <span className="n">{peso(result.total)}</span> : <><span className="n">{peso(result.low)}</span> <span className="n"><span className="dash">– </span>{peso(result.high)}</span></>}
                </p>
                <p className="et-sub">
                  About {result.plant_count} plants on {Number(result.area_sqm).toLocaleString('en-PH')} m²
                </p>
              </>
            ) : (
              /* Before the first price: the same lines at the same size, blank, so nothing below moves */
              <div className="et-skel" aria-hidden="true">
                <p className="et-price"><span className="n">₱00,000</span></p>
                <p className="et-sub">&nbsp;</p>
              </div>
            )}
          </div>

          {lines.length > 0 ? (
            <ul className="et-lines" aria-label="What the price includes">
              {lines.map(l => (
                <li key={l.key}>
                  <span className="lbl">{l.label}</span><span className="dots" aria-hidden="true" /><b>{peso(l.amount)}</b>
                </li>
              ))}
            </ul>
          ) : !result && (
            <ul className="et-lines et-skel" aria-hidden="true">
              {/* A crew-installed estimate has six lines, plants only has two */}
              {Array.from({ length: installed ? 6 : 2 }, (_, i) => <li key={i}>&nbsp;</li>)}
            </ul>
          )}

          <p className="et-note">
            {installed
              ? 'A rough guide for a typical layout. Your final price is confirmed after we inspect the site.'
              : 'Catalog prices plus delivery for a typical mix of plants.'}
            {result?.is_sample_rates ? ' Based on sample rates.' : ''}
          </p>

          <div className="et-actions">
            <button type="button" className="gs-btn gs-btn-clay" onClick={designWithAI}>Let the AI design for this budget</button>
            <button type="button" className="gs-textlink et-self" onClick={designMyself} onPointerEnter={prefetchStudio} onFocus={prefetchStudio}>
              Design it myself in 3D
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
