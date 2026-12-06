import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Hand, Sun, Moon, Sunrise, Sunset, Check } from 'lucide-react';
import { getInventoryItems } from '../services/api';
import { loadStudioDraft, saveStudioDraft } from '../services/guestSession';
import { prefetchStudio, prefetchStudioWhenIdle } from '../services/prefetch';
import { SAMPLE_LOT, SAMPLE_STYLES, sampleGarden, sampleToStudioItems } from '../data/sampleGarden';

const ThreeGardenCanvas = lazy(() => import('./ThreeGardenCanvas'));

/*
 * Landing hero visual: a live 3D garden visitors can turn, restyle and light from sunrise to
 * night, which then opens in the free Studio exactly as they left it. Shown as a full-width stage
 * under the hero headline. Runs on any device with a real GPU (phones included, in a lighter mode)
 * once the page has loaded; everything else keeps `fallback` (the image carousel).
 *
 * No layout shift: whether this device can run 3D is known on the first render, and the stage
 * reserves its final height while the plants and the 3D code load.
 */
function hero3DSupport() {
  const c = navigator.connection;
  if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return null;
  if (navigator.deviceMemory && navigator.deviceMemory < 3) return null;
  if (navigator.hardwareConcurrency && navigator.hardwareConcurrency < 4) return null;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return null;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext(); // release the probe's context
    // Software rendering means no real GPU: the 3D would be slow and drain the battery
    if (/swiftshader|llvmpipe|software|basic render/i.test(renderer)) return null;
  } catch {
    return null;
  }
  // Phones, tablets and modest laptops get lighter rendering (see ThreeGardenCanvas `lite`)
  const lite = window.innerWidth < 1024 || isTouch() || (navigator.deviceMemory || 8) < 8;
  return { lite };
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const isTouch = () => window.matchMedia?.('(pointer: coarse)').matches;

// Same range as the Studio's sun slider (6:00–20:00), so the hand-off keeps the light
const HOURS = { min: 6, max: 20 };
const DEFAULT_HOUR = 16.5;
function hourLabel(h) {
  if (h < 7.5) return { text: 'Sunrise', Icon: Sunrise };
  if (h < 11) return { text: 'Morning', Icon: Sun };
  if (h < 15) return { text: 'Midday', Icon: Sun };
  if (h < 18) return { text: 'Golden hour', Icon: Sunset };
  if (h < 19) return { text: 'Dusk', Icon: Sunset };
  return { text: 'Night · garden lights on', Icon: Moon };
}
const clock = (h) => `${((Math.floor(h) + 11) % 12) + 1}:${String(Math.round((h % 1) * 60)).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;

export default function HeroGarden({ fallback }) {
  const navigate = useNavigate();
  const [plants,  setPlants]  = useState(null);   // catalog plants once ready
  // { lite } when this device can run it, null when it can't (decided once, before the first paint)
  const [support] = useState(() => (typeof window === 'undefined' ? null : hero3DSupport()));
  const [failed,  setFailed]  = useState(false);  // the plants could not load: show the fallback
  const [visible, setVisible] = useState(true);
  const [style,   setStyle]   = useState('lush');
  const [hour,    setHour]    = useState(DEFAULT_HOUR);
  const [engaged, setEngaged] = useState(false);  // touch: the visitor tapped in, so the 3D takes their gestures
  const boxRef = useRef(null);
  const touch = useMemo(() => isTouch(), []);
  // The stage's height is fixed for the visit (the canvas is built for it): tall on desktop,
  // about 5:6 on phones so the garden is the first thing seen under the headline
  const height = useMemo(() => {
    const w = window.innerWidth, h = window.innerHeight;
    if (w < 768) return Math.round(Math.min(w * 1.15, 560));
    return Math.round(Math.min(Math.max(h * 0.7, 440), 760));
  }, []);

  // Start after the page has loaded and the browser is idle, so the hero text paints first
  useEffect(() => {
    const can = support;
    if (!can) return undefined;
    let cancelled = false;
    let idle = null;
    const start = () => {
      getInventoryItems('plant')
        .then(list => {
          if (cancelled) return;
          if (!sampleGarden(list).length) { setFailed(true); return; }
          setPlants(list);
          prefetchStudioWhenIdle();
        })
        .catch(() => { if (!cancelled) setFailed(true); });  // show the image carousel instead
    };
    const schedule = () => {
      // cancel must be called through window ("Illegal invocation" if detached)
      idle = window.requestIdleCallback
        ? { id: window.requestIdleCallback(start, { timeout: 3000 }), cancel: (id) => window.cancelIdleCallback(id) }
        : { id: setTimeout(start, 1200), cancel: (id) => clearTimeout(id) };
    };
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener('load', schedule);
      if (idle) idle.cancel(idle.id);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- support is decided once on mount

  // Pause rendering while the hero is scrolled out of view (and hand scrolling back to the page)
  useEffect(() => {
    if (!plants || !boxRef.current || !window.IntersectionObserver) return undefined;
    const io = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
      if (!entry.isIntersecting) setEngaged(false);
    }, { threshold: 0.05 });
    io.observe(boxRef.current);
    return () => io.disconnect();
  }, [plants]);

  const sample = useMemo(() => (plants ? sampleGarden(plants, style) : []), [plants, style]);

  if (!support || failed) return <div className="gs-hero3d-fallback gs-wrap">{fallback}</div>;

  const existingDraft = plants && loadStudioDraft()?.placedItems?.length > 0;
  const { text: lightText, Icon: LightIcon } = hourLabel(hour);

  const customize = () => {
    // A draft the visitor already started wins; otherwise this exact garden becomes their starting point
    if (!existingDraft) {
      saveStudioDraft({
        designName: `My ${SAMPLE_STYLES.find(s => s.key === style)?.label || ''} Garden`.replace('  ', ' '),
        placedItems: sampleToStudioItems(sample, plants),
        dimensions: { ...SAMPLE_LOT, terrainType: 'flat' },
        terrainHeight: 1.5,
        timeOfDay: Math.min(HOURS.max, Math.max(HOURS.min, hour)),
      });
    }
    navigate('/try-studio');
  };

  return (
    <div ref={boxRef} className="gs-hero3d">
      <style>{`
        .gs-hero3d { position: relative; font-family: var(--gs-font-body); color: var(--gs-ink); }
        .gs-hero3d-stage { position: relative; height: ${height}px; background: var(--gs-sand-deep); overflow: hidden; }
        /* The canvas fades in once, over the sand stage, when it has something to show */
        .gs-hero3d-canvas { position: absolute; inset: 0; animation: gs-hero3d-in 700ms var(--gs-ease-out) both; }
        @keyframes gs-hero3d-in { from { opacity: 0; } }
        .gs-hero3d-wait { position: absolute; inset: 0; display: grid; place-items: center; margin: 0;
          font-size: var(--gs-text-sm); color: var(--gs-ink-muted); opacity: 0; animation: gs-hero3d-wait 300ms ease 600ms forwards; }
        @keyframes gs-hero3d-wait { to { opacity: 1; } }

        .gs-hero3d-gate { position: absolute; inset: 0; z-index: 3; display: flex; align-items: flex-end; justify-content: center;
          padding-bottom: 20px; background: none; border: none; cursor: pointer; touch-action: pan-y; font: inherit; }
        .gs-hero3d-gate span, .gs-hero3d-done { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 18px;
          border-radius: var(--gs-radius); background: var(--gs-sand); color: var(--gs-ink); font-size: 15px; font-weight: 600;
          box-shadow: 0 1px 2px rgba(30,26,22,0.12); }
        .gs-hero3d-done { position: absolute; top: 12px; right: 12px; z-index: 3; border: none; cursor: pointer; font-family: inherit; }

        /* Controls: a sand panel on the stage (desktop), a plain row under it (phones) */
        .gs-hero3d-bar { position: absolute; left: var(--gs-gutter); right: var(--gs-gutter); bottom: 24px; z-index: 2;
          display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; pointer-events: none; }
        .gs-hero3d-panel { pointer-events: auto; width: min(440px, 100%); background: var(--gs-sand); border-radius: var(--gs-radius-lg);
          padding: 16px 18px 12px; display: grid; gap: 12px; box-shadow: 0 1px 2px rgba(30,26,22,0.08), 0 12px 32px rgba(30,26,22,0.10); }
        .gs-hero3d-bar .gs-btn { pointer-events: auto; box-shadow: 0 1px 2px rgba(30,26,22,0.12); }
        .gs-hero3d-styles { display: grid; grid-template-columns: repeat(3, 1fr); border: 1px solid var(--gs-line); border-radius: var(--gs-radius); padding: 3px; gap: 3px; }
        .gs-hero3d-styles button { min-height: 36px; border: none; border-radius: 4px; background: transparent; color: var(--gs-ink-muted);
          font: inherit; font-size: 14px; font-weight: 500; cursor: pointer;
          transition: background-color var(--gs-dur-ui) ease, color var(--gs-dur-ui) ease, transform var(--gs-dur-press) var(--gs-ease-out); }
        .gs-hero3d-styles button:active { transform: scale(0.97); }
        .gs-hero3d-styles button[aria-pressed="true"] { background: var(--gs-forest); color: var(--gs-sand); }
        @media (hover: hover) and (pointer: fine) { .gs-hero3d-styles button[aria-pressed="false"]:hover { color: var(--gs-ink); } }
        .gs-hero3d-time label { display: flex; justify-content: space-between; align-items: center; font-size: 14px; color: var(--gs-ink-muted); }
        .gs-hero3d-time label b { font-weight: 600; color: var(--gs-ink); display: inline-flex; align-items: center; gap: 6px; }
        .gs-hero3d-time label span { font-variant-numeric: tabular-nums; }
        .gs-hero3d-time input { width: 100%; height: 28px; margin: 2px 0 0; accent-color: var(--gs-forest); cursor: pointer; }

        @media (max-width: 767px) {
          .gs-hero3d-bar { position: static; display: grid; gap: 12px; padding: 16px var(--gs-gutter) 0; }
          .gs-hero3d-panel { width: 100%; padding: 0; background: none; box-shadow: none; }
          .gs-hero3d-bar .gs-btn { width: 100%; box-shadow: none; }
        }
        @media (prefers-reduced-motion: reduce) { .gs-hero3d-canvas, .gs-hero3d-wait { animation: none; opacity: 1; } }
      `}</style>

      <div className="gs-hero3d-stage">
        {!plants ? (
          <p className="gs-hero3d-wait" role="status">Planting the sample garden…</p>
        ) : (
          <div className="gs-hero3d-canvas">
            <Suspense fallback={null}>
              <ThreeGardenCanvas
                plants={sample}
                lotWidth={SAMPLE_LOT.width}
                lotLength={SAMPLE_LOT.length}
                height={height}
                readOnly
                enableZoom={false}
                enablePan={false}
                autoRotate={!reducedMotion() && !engaged}
                active={visible}
                lite={support.lite}
                timeOfDay={hour}
                lotLabels={false}
                plantRoom={4.5}
              />
            </Suspense>
          </div>
        )}

        {/* Phones: a swipe over the canvas must scroll the page until the visitor chooses to explore */}
        {plants && touch && !engaged && (
          <button className="gs-hero3d-gate" onClick={() => setEngaged(true)} aria-label="Explore the 3D garden">
            <span><Hand size={16} strokeWidth={1.75} /> Tap to turn the garden</span>
          </button>
        )}
        {plants && touch && engaged && (
          <button className="gs-hero3d-done" onClick={() => setEngaged(false)}><Check size={16} strokeWidth={1.75} /> Done</button>
        )}
      </div>

      {plants && (
        <div className="gs-hero3d-bar">
          <div className="gs-hero3d-panel">
            <div className="gs-hero3d-styles" role="group" aria-label="Garden style">
              {SAMPLE_STYLES.map(s => (
                <button key={s.key} type="button" aria-pressed={style === s.key} title={s.hint} onClick={() => setStyle(s.key)}>{s.label}</button>
              ))}
            </div>
            <div className="gs-hero3d-time">
              <label htmlFor="gs-hero-hour">
                <b><LightIcon size={15} strokeWidth={1.75} aria-hidden="true" /> {lightText}</b>
                <span>{clock(hour)}</span>
              </label>
              <input id="gs-hero-hour" type="range" min={HOURS.min} max={HOURS.max} step="0.25" value={hour}
                onChange={e => setHour(Number(e.target.value))} aria-valuetext={`${clock(hour)}, ${lightText}`} />
            </div>
          </div>
          <button type="button" className="gs-btn gs-btn-primary" onClick={customize}
            onPointerEnter={prefetchStudio} onFocus={prefetchStudio}>
            {existingDraft ? 'Continue your design' : 'Open this garden in the Studio'}
          </button>
        </div>
      )}
    </div>
  );
}
