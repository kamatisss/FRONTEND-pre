import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { getInventoryItems, getEstimate } from '../services/api';
import { prefetchStudio } from '../services/prefetch';
import { SAMPLE_LOT, sampleGarden } from '../data/sampleGarden';

/*
 * Landing "how it works" told as a scroll story: photo → terrain → plants → light → estimate → crew.
 * One pinned illustration builds up chapter by chapter while the text scrolls past. It is drawn in
 * SVG (not a third WebGL canvas) so it stays smooth on any phone. The garden mirrors the hero's
 * Lush sample, and the estimate is the real /pricing/estimate/ for that garden.
 *
 * Layout: the picture pins on the left, the numbered steps scroll on the right (on phones the
 * picture pins under the header and the steps scroll beneath it). Earthy palette from the public
 * site tokens in index.css; the illustration's own colours are botanical, not UI green.
 */

const CHAPTERS = [
  { key: 'photo',        title: 'Start with your yard',
    body: 'Snap a photo of your outdoor space and upload it with a free account. No photo yet? Start on our sample yard right away.' },
  { key: 'terrain',    title: 'It becomes 3D ground',
    body: 'The Studio reads the slope and shape from your photo and builds terrain you can turn and look around. Set your lot size in metres.' },
  { key: 'plants',       title: 'Place real plants',
    body: 'Every plant comes from our own nursery, shown at its real size. Place them yourself, or let the AI lay out a garden for your budget.' },
  { key: 'light',     title: 'See it from sunrise to night',
    body: 'Slide through the day to check shade, catch the golden hour, and see the garden lights come on after dark.' },
  { key: 'estimate',    title: 'Know the price as you go',
    body: 'The estimate updates with every plant you add: plants, labour, soil, site prep and delivery. No surprises when the quote comes.' },
  { key: 'crew',        title: 'Our crew builds it',
    body: 'Book a date and we assign a crew. They check in on site, post progress photos, and you sign off when it is done.' },
];

const CREW_STEPS = ['Date booked', 'Crew assigned', 'Checked in on site', 'Progress photos', 'You sign off'];
const AREA_SQM = SAMPLE_LOT.width * SAMPLE_LOT.length;

/* ─── The drawing: an isometric 10 m × 8 m lot (same as the hero sample) ─── */
const terrainH = (u, v) => 14 * (1 - v) * (0.7 + 0.3 * Math.sin(u * Math.PI)); // the back of the yard rises a little
function iso(x, z, lift = 0) {
  const u = x / SAMPLE_LOT.width, v = z / SAMPLE_LOT.length;
  return [200 + (u - v) * 150, 120 + (u + v) * 78 - terrainH(u, v) - lift];
}
const pts = (list) => list.map(([x, z]) => iso(x, z).map(n => n.toFixed(1)).join(',')).join(' ');
const range = (n) => Array.from({ length: n + 1 }, (_, i) => i);
const W = SAMPLE_LOT.width, L = SAMPLE_LOT.length;

const OUTLINE = [
  ...range(10).map(i => [i, 0]), ...range(8).map(j => [W, j]),
  ...range(10).map(i => [W - i, L]), ...range(8).map(j => [0, L - j]),
];
// The two sides facing the viewer, dropped 16 px, so the lot reads as a little diorama
const SIDE_EDGE = [...range(10).map(i => [i, L]), ...range(8).map(j => [W, L - j])];
const SIDE = [...SIDE_EDGE.map(([x, z]) => iso(x, z)), ...SIDE_EDGE.slice().reverse().map(([x, z]) => { const [sx, sy] = iso(x, z); return [sx, sy + 16]; })];
const GRID = [
  ...range(10).map(i => range(8).map(j => [i, j])),
  ...range(8).map(j => range(10).map(i => [i, j])),
];

// Same spots as the Lush sample garden (data/sampleGarden.js): tall back row, mid sides, low front border
const PLANTS = [
  { x: 2, z: 1.5, kind: 'tree' }, { x: 5, z: 1.2, kind: 'tree' }, { x: 8, z: 1.5, kind: 'tree' },
  { x: 1.5, z: 4, kind: 'shrub' }, { x: 8.5, z: 4, kind: 'shrub' },
  { x: 3, z: 6.5, kind: 'flower', color: '#C9577E' }, { x: 5, z: 6.8, kind: 'flower', color: '#E2AE3E' }, { x: 7, z: 6.5, kind: 'flower', color: '#D9773F' },
].map((p, i) => ({ ...p, i, pos: iso(p.x, p.z) })).sort((a, b) => a.pos[1] - b.pos[1]);
const STONES = [[4, 7.6], [4.25, 6.85], [4.1, 6.05], [3.8, 5.3], [3.95, 4.55]];
const LAMPS = [[2.6, 7.4], [6.3, 7.3], [6, 3.4]];

/* ─── Light: the same 6:00–20:00 day as the hero and Studio sun sliders ─── */
const SKY = [
  [5.5, '#1b2747', '#3a4a76'], [6.5, '#9ec9e8', '#fde2c4'], [9, '#7cc0ec', '#dff1fb'], [13, '#6db7ea', '#e6f5fd'],
  [16.5, '#8fb8e0', '#fcd9a8'], [18.5, '#3b4a7a', '#f29d6b'], [20, '#0f1b3d', '#24345e'],
];
const hex = (c) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => `rgb(${hex(a).map((n, i) => Math.round(n + (hex(b)[i] - n) * t)).join(',')})`;
function skyAt(h) {
  const k = SKY.findIndex(s => s[0] >= h);
  if (k <= 0) return k === 0 ? [SKY[0][1], SKY[0][2]] : [SKY[SKY.length - 1][1], SKY[SKY.length - 1][2]];
  const [h0, t0, b0] = SKY[k - 1], [h1, t1, b1] = SKY[k];
  const t = (h - h0) / (h1 - h0);
  return [mix(t0, t1, t), mix(b0, b1, t)];
}
const nightness = (h) => Math.min(1, Math.max(0, (h - 17.8) / 1.7));
function lightLabel(h) {
  const clock = `${((Math.floor(h) + 11) % 12) + 1}:${String(Math.floor((h % 1) * 4) * 15).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  const name = h < 7.5 ? 'Sunrise' : h < 11 ? 'Morning' : h < 15 ? 'Midday' : h < 18 ? 'Golden hour' : h < 19 ? 'Dusk' : 'Night';
  return `${name}, ${clock}`;
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const peso = (n) => `₱${Number(n).toLocaleString('en-PH')}`;

function Plant({ p, shown, h }) {
  const [sx, sy] = p.pos;
  const night = nightness(h);
  const shadowDx = (13 - h) * 2.4;
  const style = {
    // From half size and transparent, never from nothing; leaving is quicker than arriving
    transform: shown ? 'scale(1)' : 'scale(0.5)', opacity: shown ? 1 : 0, transformOrigin: `${sx}px ${sy}px`,
    transition: shown
      ? `transform .5s cubic-bezier(.23,1,.32,1) ${p.i * 0.06}s, opacity .3s ease ${p.i * 0.06}s`
      : 'transform .2s ease-out, opacity .15s ease-out',
  };
  return (
    <g style={style}>
      <ellipse cx={sx + shadowDx} cy={sy + 1} rx={p.kind === 'tree' ? 16 + Math.abs(shadowDx) * 0.4 : 10} ry={p.kind === 'tree' ? 5 : 3.5}
        fill="#1F3D2C" opacity={0.28 * (1 - night)} />
      {p.kind === 'tree' && (
        <>
          <rect x={sx - 2.5} y={sy - 22} width="5" height="22" rx="2" fill="#6E4A2E" />
          <circle cx={sx} cy={sy - 36} r="17" fill="#2F5D3A" />
          <circle cx={sx - 8} cy={sy - 28} r="11" fill="#3E7048" />
          <circle cx={sx + 7} cy={sy - 42} r="9" fill="#5E8C55" />
        </>
      )}
      {p.kind === 'shrub' && (
        <>
          <ellipse cx={sx} cy={sy - 9} rx="13" ry="10" fill="#2F5D3A" />
          <ellipse cx={sx - 4} cy={sy - 13} rx="7" ry="6" fill="#5E8C55" />
        </>
      )}
      {p.kind === 'flower' && (
        <>
          <ellipse cx={sx} cy={sy - 4} rx="11" ry="5.5" fill="#3E7048" />
          {[-7, -2, 3, 8].map((dx, k) => <circle key={k} cx={sx + dx} cy={sy - 6 - (k % 2) * 2.5} r="2.6" fill={p.color} />)}
        </>
      )}
    </g>
  );
}

function Stage({ chapter, hour }) {
  const c = chapter;
  const [skyTop, skyBottom] = skyAt(hour);
  const night = nightness(hour);
  const t = Math.min(1, Math.max(0, (hour - 6) / 13.5));
  const sun = [40 + t * 320, 122 - Math.sin(t * Math.PI) * 58]; // peaks below the chapter rail
  const fade = (on, delay = 0) => ({ opacity: on ? 1 : 0, transition: `opacity .5s ease ${on ? delay : 0}s` });
  // Chapter 1 shows the photo big; afterwards it shrinks to a corner thumbnail ("your photo")
  const photoStyle = {
    transform: c === 0 ? 'translate(0px, 0px) scale(1) rotate(-3deg)' : 'translate(-104px, -66px) scale(0.3) rotate(0deg)',
    transformOrigin: '200px 150px', transition: 'transform .7s cubic-bezier(.22,1,.36,1)',
  };

  return (
    <svg viewBox="0 0 400 300" className="ss-svg" aria-hidden="true">
      <defs>
        <linearGradient id="ss-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={skyTop} /><stop offset="1" stopColor={skyBottom} />
        </linearGradient>
        <linearGradient id="ss-lawn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#A4BE7E" /><stop offset="1" stopColor="#7FA060" />
        </linearGradient>
        <radialGradient id="ss-glow"><stop offset="0" stopColor="#fde68a" stopOpacity=".95" /><stop offset="1" stopColor="#fde68a" stopOpacity="0" /></radialGradient>
        <linearGradient id="ss-photo-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#bfdbfe" /><stop offset="1" stopColor="#eff6ff" /></linearGradient>
        <clipPath id="ss-photo-clip"><rect x="92" y="62" width="216" height="150" rx="3" /></clipPath>
      </defs>

      <rect width="400" height="300" fill="url(#ss-sky)" />
      <g style={fade(c >= 3 && hour < 18.8)}><circle cx={sun[0]} cy={sun[1]} r="13" fill="#fde68a" /><circle cx={sun[0]} cy={sun[1]} r="22" fill="#fde68a" opacity=".25" /></g>
      <g style={fade(c >= 3 && night > 0.5)}><circle cx="318" cy="80" r="10" fill="#e2e8f0" /><circle cx="323" cy="76" r="9" fill={skyTop} /></g>

      {/* Terrain */}
      <g style={fade(c >= 1)}>
        <polygon points={SIDE.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ')} fill="#8b5e3c" />
        <polygon points={pts(OUTLINE)} fill={c >= 2 ? 'url(#ss-lawn)' : '#EFE7D6'} style={{ transition: 'fill .6s' }} />
        <g className={c >= 1 ? 'ss-grid on' : 'ss-grid'} stroke={c >= 2 ? '#ffffff' : '#1F3D2C'} strokeOpacity={c >= 2 ? 0.28 : 0.7} strokeWidth="0.9" fill="none">
          {GRID.map((line, k) => <polyline key={k} points={pts(line)} pathLength="1" />)}
        </g>
        <g style={fade(c === 1, 0.4)} fontSize="10" fontWeight="600" fill="#1F3D2C" fontFamily="'Instrument Sans', system-ui, sans-serif">
          <text x={iso(W / 2, L)[0] + 66} y={iso(W / 2, L)[1] + 30} textAnchor="middle">10 m</text>
          <text x={iso(0, L / 2)[0] - 34} y={iso(0, L / 2)[1] + 30} textAnchor="middle">8 m</text>
        </g>
      </g>

      {/* Garden */}
      <g style={fade(c >= 2)}>
        {STONES.map(([x, z], k) => { const [sx, sy] = iso(x, z); return <ellipse key={k} cx={sx} cy={sy} rx="7" ry="3.4" fill="#e7e5e4" stroke="#a8a29e" strokeWidth=".6" />; })}
        {LAMPS.map(([x, z], k) => { const [sx, sy] = iso(x, z); return <rect key={k} x={sx - 1.2} y={sy - 12} width="2.4" height="12" rx="1" fill="#3A3530" />; })}
      </g>
      {PLANTS.map(p => <Plant key={p.i} p={p} shown={c >= 2} h={hour} />)}

      {/* Night: darken the scene, then the path lights glow on top */}
      <rect width="400" height="300" fill="#0b1530" opacity={c >= 3 ? night * 0.55 : 0} pointerEvents="none" />
      {LAMPS.map(([x, z], k) => { const [sx, sy] = iso(x, z); return (
        <g key={k} opacity={c >= 3 ? night : 0}>
          <ellipse cx={sx} cy={sy - 4} rx="26" ry="14" fill="url(#ss-glow)" opacity=".7" />
          <circle cx={sx} cy={sy - 13} r="2.6" fill="#fef3c7" />
        </g>
      ); })}

      {/* The visitor's photo */}
      <g style={photoStyle}>
        <rect x="84" y="54" width="232" height="182" rx="6" fill="#FBF8F2" stroke="#D8CCB6" />
        <g clipPath="url(#ss-photo-clip)">
          <rect x="92" y="62" width="216" height="150" fill="url(#ss-photo-sky)" />
          <rect x="92" y="62" width="58" height="150" fill="#e5d3b3" />
          <rect x="100" y="84" width="22" height="30" fill="#94a3b8" opacity=".55" />
          {range(15).map(i => <rect key={i} x={150 + i * 11} y="108" width="9" height="48" fill={i % 2 ? '#c4a27a' : '#b8936a'} />)}
          <rect x="92" y="150" width="216" height="62" fill="#9fb878" />
          <ellipse cx="190" cy="178" rx="40" ry="9" fill="#b59a6b" opacity=".75" />
          <ellipse cx="262" cy="196" rx="30" ry="7" fill="#b59a6b" opacity=".6" />
          <ellipse cx="128" cy="200" rx="22" ry="6" fill="#86a865" />
        </g>
        <g stroke="#B4532A" strokeWidth="3" fill="none" strokeLinecap="round" style={fade(c === 0)}>
          <path d="M100 82v-12h12" /><path d="M300 82v-12h-12" /><path d="M100 192v12h12" /><path d="M300 192v12h-12" />
        </g>
        <text x="200" y="228" textAnchor="middle" fontSize="11" fontWeight="500" fill="#5E554A" fontFamily="'Instrument Sans', system-ui, sans-serif">your-yard.jpg</text>
      </g>
    </svg>
  );
}

export default function ScrollStory() {
  const [chapter, setChapter] = useState(0);
  const [hour, setHour] = useState(10.5);
  const [onScreen, setOnScreen] = useState(false);
  const [estimate, setEstimate] = useState(null); // real estimate for the sample garden, when the catalog allows one
  const sectionRef = useRef(null);
  const chapterRefs = useRef([]);
  const fetched = useRef(false);

  // The chapter crossing the middle of the screen drives the picture
  useEffect(() => {
    if (!window.IntersectionObserver) return undefined;
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) setChapter(Number(e.target.dataset.chapter)); });
    }, { rootMargin: '-55% 0px -40% 0px' });
    chapterRefs.current.forEach(el => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  // Fetch the estimate shortly before the section arrives; animate only while it is on screen
  useEffect(() => {
    if (!sectionRef.current || !window.IntersectionObserver) return undefined;
    const io = new IntersectionObserver(([e]) => {
      setOnScreen(e.isIntersecting);
      if (e.isIntersecting && !fetched.current) {
        fetched.current = true;
        getInventoryItems('plant')
          .then(list => {
            const counts = {};
            sampleGarden(list, 'lush').forEach(s => { counts[s.plant_id] = (counts[s.plant_id] || 0) + 1; });
            const items = Object.entries(counts).map(([product_id, quantity]) => ({ product_id: Number(product_id), quantity }));
            return items.length ? getEstimate(items, AREA_SQM) : null;
          })
          .then(est => { if (est?.total > 0) setEstimate(est); })
          .catch(() => { /* the chapter reads fine without numbers */ });
      }
    }, { rootMargin: '400px 0px' });
    io.observe(sectionRef.current);
    return () => io.disconnect();
  }, []);

  // Chapter 4 plays a day from sunrise to night; other chapters hold a fixed light
  useEffect(() => {
    if (chapter !== 3) { setHour(chapter > 3 ? 16.5 : 10.5); return undefined; }
    if (reducedMotion() || !onScreen) { setHour(19.5); return undefined; }
    let raf, start, shown = null;
    const DAY_MS = 9000;
    const tick = (now) => {
      start ??= now;
      const t = ((now - start) % (DAY_MS + 1200)) / DAY_MS; // a short pause at night before the next sunrise
      // Redraw in 0.1 h steps (~15 a second) rather than every frame: the light still glides, and
      // phones keep the main thread free for scrolling
      const next = Math.round((6 + Math.min(1, t) * 14) * 10) / 10;
      if (next !== shown) { shown = next; setHour(next); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [chapter, onScreen]);

  const goTo = (i) => chapterRefs.current[i]?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' });
  const lines = useMemo(() => (estimate ? estimate.lines.filter(l => l.amount > 0).slice(0, 4) : []), [estimate]);

  return (
    <section id="how-it-works" ref={sectionRef} className="ss" aria-labelledby="ss-title">
      <style>{`
        .ss { background: var(--gs-sand); padding: clamp(80px, 11vw, 144px) 0 clamp(48px, 6vw, 80px); }
        .ss-layout { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); column-gap: clamp(40px, 6vw, 96px);
          grid-template-areas: "stage head" "stage steps"; align-items: start; }
        .ss-head { grid-area: head; padding-bottom: clamp(24px, 4vw, 40px); }
        .ss-head h2 { margin: 0; font-family: var(--gs-font-display); font-weight: 380; font-size: var(--gs-text-h2); line-height: 1.08;
          letter-spacing: -0.015em; color: var(--gs-forest); font-variation-settings: 'opsz' 96, 'SOFT' 30; text-wrap: balance; max-width: 16ch; }
        .ss-stage-wrap { grid-area: stage; position: sticky; top: calc(var(--site-nav-h) + 40px); align-self: start; }
        .ss-stage { position: relative; border-radius: var(--gs-radius-lg); overflow: hidden; border: 1px solid var(--gs-line);
          background: var(--gs-sand-deep); aspect-ratio: 4 / 3; }
        .ss-svg { display: block; width: 100%; height: 100%; }
        .ss-grid polyline { stroke-dasharray: 1; stroke-dashoffset: 1; transition: stroke-dashoffset 1.1s var(--gs-ease-out) .15s; }
        .ss-grid.on polyline { stroke-dashoffset: 0; }

        /* On the picture: what you're looking at, and dots to jump between steps */
        .ss-rail { position: absolute; top: 12px; left: 12px; right: 12px; display: flex; align-items: center; justify-content: space-between; gap: 8px; pointer-events: none; }
        .ss-pill { padding: 6px 10px; border-radius: var(--gs-radius); background: var(--gs-sand); color: var(--gs-ink);
          font-size: var(--gs-text-xs); font-weight: 500; white-space: nowrap; min-width: 0; overflow: hidden; text-overflow: ellipsis;
          font-variant-numeric: tabular-nums; }
        .ss-dots { display: flex; pointer-events: auto; flex-shrink: 0; background: var(--gs-sand); border-radius: var(--gs-radius); padding: 0 4px; }
        .ss-dots button { width: 22px; height: 28px; padding: 0; border: none; background: none; cursor: pointer; display: flex; align-items: center; justify-content: center; }
        .ss-dots span { width: 6px; height: 6px; border-radius: 99px; background: var(--gs-line); transition: background-color var(--gs-dur-ui) ease, transform var(--gs-dur-ui) var(--gs-ease-out); }
        .ss-dots button[aria-current="step"] span { background: var(--gs-forest); transform: scale(1.35); }

        .ss-card { position: absolute; right: 12px; bottom: 12px; width: min(264px, calc(100% - 24px)); padding: 14px 16px; border-radius: var(--gs-radius-lg);
          background: var(--gs-sand); box-shadow: 0 1px 2px rgba(30,26,22,0.08), 0 10px 28px rgba(30,26,22,0.12);
          transition: opacity 300ms ease, transform 400ms var(--gs-ease-out); }
        .ss-card[data-on="false"] { opacity: 0; transform: translateY(10px); pointer-events: none; transition-duration: 180ms; }
        .ss-card h4 { margin: 0 0 8px; font-size: var(--gs-text-xs); font-weight: 500; color: var(--gs-ink-muted); }
        .ss-line { display: flex; justify-content: space-between; gap: 10px; font-size: var(--gs-text-xs); color: var(--gs-ink-muted); padding: 3px 0; }
        .ss-line b { color: var(--gs-ink); font-weight: 500; font-variant-numeric: tabular-nums; }
        .ss-total { margin-top: 6px; padding-top: 8px; border-top: 1px solid var(--gs-line); display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
        .ss-total span { font-size: var(--gs-text-xs); color: var(--gs-ink-muted); }
        .ss-total b { font-family: var(--gs-font-display); font-size: 19px; font-weight: 450; color: var(--gs-forest); font-variant-numeric: tabular-nums lining-nums; white-space: nowrap; }
        .ss-skel { height: 8px; border-radius: 4px; background: var(--gs-sand-deep); width: 34%; align-self: center; }
        .ss-crew { list-style: none; margin: 0; padding: 0; display: grid; gap: 7px; }
        .ss-crew li { display: flex; align-items: center; gap: 9px; font-size: var(--gs-text-xs); color: var(--gs-ink); }
        .ss-crew .tick { width: 18px; height: 18px; border-radius: 50%; flex-shrink: 0; display: flex; align-items: center; justify-content: center;
          background: var(--gs-sand-deep); color: var(--gs-sand); transition: background-color 300ms ease; }
        .ss-crew li.done .tick { background: var(--gs-forest); }

        /* The steps: a real sequence, so a numeral each; the one in view is set in clay */
        .ss-steps { grid-area: steps; list-style: none; margin: 0; padding: 0; }
        .ss-chapter { min-height: 34vh; display: grid; grid-template-columns: 56px 1fr; column-gap: 16px; align-content: center; padding: 28px 0;
          border-top: 1px solid var(--gs-line); }
        .ss-chapter:first-child { min-height: 30vh; align-content: start; }
        .ss-chapter:last-child { min-height: 46vh; }
        .ss-n { font-family: var(--gs-font-display); font-weight: 350; font-size: 48px; line-height: 0.9; color: var(--gs-line);
          font-variant-numeric: lining-nums; font-variation-settings: 'opsz' 144; transition: color 300ms ease; }
        .ss-chapter[data-active="true"] .ss-n { color: var(--gs-clay); }
        /* Steps out of view recede by colour, not opacity, so they still pass contrast (4.76:1) */
        .ss-chapter h3, .ss-chapter p { transition: color 300ms ease; }
        .ss-chapter[data-active="false"] h3, .ss-chapter[data-active="false"] p { color: var(--gs-ink-faint); }
        .ss-chapter h3 { margin: 6px 0 8px; font-family: var(--gs-font-display); font-weight: 400; font-size: var(--gs-text-h3); line-height: 1.2;
          letter-spacing: -0.01em; color: var(--gs-ink); font-variation-settings: 'opsz' 48; }
        .ss-chapter p { margin: 0; max-width: 42ch; font-size: var(--gs-text-base); line-height: 1.6; color: var(--gs-ink-muted); }
        .ss-chapter p.ss-note { margin-top: 12px; font-size: var(--gs-text-sm); color: var(--gs-forest); }
        .ss-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 14px 24px; margin-top: 28px; }
        .ss-actions .gs-textlink { font-size: var(--gs-text-sm); color: var(--gs-ink); }

        @media (max-width: 900px) {
          .ss-layout { grid-template-columns: 1fr; grid-template-areas: "head" "stage" "steps"; }
          /* Phones: the picture pins under the header and the steps scroll up beneath it */
          .ss-stage-wrap { top: var(--site-nav-h); z-index: 2; background: var(--gs-sand); padding: 12px 0;
            margin-inline: calc(-1 * var(--gs-gutter)); padding-inline: var(--gs-gutter); border-bottom: 1px solid var(--gs-line); }
          .ss-stage { max-height: 38vh; margin: 0 auto; }
          .ss-chapter, .ss-chapter:first-child { min-height: 32vh; align-content: start; padding: 24px 0; grid-template-columns: 44px 1fr; }
          .ss-chapter:first-child { border-top: none; }
          .ss-chapter:last-child { min-height: 44vh; }
          .ss-n { font-size: 38px; }
          /* The estimate card shrinks to its total (the full sentence is in the step text) */
          .ss-card { padding: 9px 12px; width: auto; left: 10px; right: 10px; bottom: 10px; }
          .ss-card .ss-line { display: none; }
          .ss-card h4 { margin-bottom: 2px; }
          .ss-total { margin-top: 0; padding-top: 0; border-top: none; }
          .ss-total b { font-size: 17px; }
          .ss-crew { grid-template-columns: 1fr 1fr; gap: 4px; }
          .ss-pill .ss-pill-text { display: none; }
          .ss-actions .gs-btn { flex: 1 1 100%; }
        }
        @media (prefers-reduced-motion: reduce) {
          .ss *, .ss-grid polyline { transition: none !important; }
        }
      `}</style>

      <div className="gs-wrap ss-layout">
        <div className="ss-head">
          <h2 id="ss-title">From a photo of your yard to a planted garden.</h2>
        </div>

        <div className="ss-stage-wrap">
          <div className="ss-stage">
            <Stage chapter={chapter} hour={hour} />

            <div className="ss-rail">
              <span className="ss-pill" aria-hidden="true">
                {chapter === 3
                  ? lightLabel(hour)
                  : <>Step {chapter + 1} of {CHAPTERS.length}<span className="ss-pill-text">: {CHAPTERS[chapter].title}</span></>}
              </span>
              <div className="ss-dots" role="group" aria-label="Jump to a step">
                {CHAPTERS.map((ch, i) => (
                  <button key={ch.key} type="button" onClick={() => goTo(i)} aria-label={`Step ${i + 1}: ${ch.title}`} aria-current={i === chapter ? 'step' : undefined}><span /></button>
                ))}
              </div>
            </div>

            <div className="ss-card" data-on={chapter === 4} aria-hidden="true">
              <h4>Estimate for this garden</h4>
              {estimate ? lines.map(l => (
                <div key={l.key} className="ss-line"><span>{l.label.replace(/ \(.*\)$/, '')}</span><b>{peso(l.amount)}</b></div>
              )) : ['Plants', 'Labour', 'Site preparation'].map(t => (
                <div key={t} className="ss-line"><span>{t}</span><span className="ss-skel" /></div>
              ))}
              {estimate && (
                <div className="ss-total"><span>Installed</span><b>{peso(estimate.low)} – {peso(estimate.high)}</b></div>
              )}
            </div>

            <div className="ss-card" data-on={chapter === 5} aria-hidden="true">
              <h4>Your project</h4>
              <ul className="ss-crew">
                {CREW_STEPS.map((s, i) => (
                  <li key={s} className={chapter === 5 && i < 4 ? 'done' : ''}>
                    <span className="tick" style={{ transitionDelay: `${0.15 + i * 0.2}s` }}><Check size={11} strokeWidth={3} /></span>{s}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <ol className="ss-steps">
          {CHAPTERS.map((ch, i) => (
            <li key={ch.key} ref={el => { chapterRefs.current[i] = el; }} data-chapter={i} data-active={i === chapter} className="ss-chapter">
              <span className="ss-n" aria-hidden="true">{i + 1}</span>
              <div className="ss-chapter-inner">
                <h3>{ch.title}</h3>
                <p>{ch.body}</p>
                {ch.key === 'estimate' && estimate && (
                  <p className="ss-note">
                    This sample garden ({SAMPLE_LOT.width} m × {SAMPLE_LOT.length} m, 8 plants): about {peso(estimate.low)} – {peso(estimate.high)} installed
                    {estimate.is_sample_rates ? ', at sample rates' : ''}.
                  </p>
                )}
                {ch.key === 'crew' && (
                  <div className="ss-actions">
                    <Link to="/try-studio" className="gs-btn gs-btn-primary" onPointerEnter={prefetchStudio} onFocus={prefetchStudio} onTouchStart={prefetchStudio}>
                      Design your garden free
                    </Link>
                    <Link to="/ai-designer" className="gs-textlink">Or let the AI draft one</Link>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
