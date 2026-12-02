// Mark your yard (YardSurvey.jsx; backend site_survey.py): what's already in the customer's yard, in lot
// metres — x 0..W left → right, z 0..L with z = 0 the BACK of the yard and z = L the front (house side).
//   clear  {x0, z0, x1, z1, label}  nothing is planted there (path, driveway, patio, septic, meter…)
//   keep   {x, z, r, label}         an existing tree or plant that stays (r = canopy radius)
//   entry  {x, z, edge}             gate or door on an edge
//   screen {edge, a, b}             stretch of fence / wall to hide (a..b metres along that edge of the box), or
//          {edge, x0, z0, x1, z1}   on a shaped yard, that stretch of its outline (edge = the side it faces)
//   view   {x0, z0, x1, z1}         keep the view open (low plants only)
//   pool   {x0, z0, x1, z1, shape, deck}  a swimming pool they already have (we landscape round it, never build one):
//          the water's box, shape 'rect' | 'round' (the oval in that box), and the paved deck round it (m). The pool
//          and its deck are hard ground (data/yardScene.pavedAreas); trees keep back from the water (layout_engine).
//   pump   {x, z}                   the pool's pump and filter: a PUMP_PAD pad there, screened with shrubs except on the
//          side towards the pool (kept open to service it: backend site_survey.pump_sides)
// and survey.sun = { facing, house } (or null): which way the back of the yard faces (compass degrees, seen
// from the house) and how tall the house is — the engine works out sun and shade spot by spot (sun_map.py).

export const SURVEY_TOOLS = [
  { kind: 'clear',  label: 'Keep clear',  sub: 'Path, driveway, patio: nothing planted', hint: 'Drag a box over a path, driveway, patio, septic tank or meter. Tap for a small 1 m spot.', color: '#64748b' },
  { kind: 'keep',   label: 'Keep a tree', sub: 'A tree or plant that stays', hint: 'Tap the trunk of a tree or a plant that stays. Pick its size first.', color: '#16a34a' },
  { kind: 'entry',  label: 'Gate / door', sub: 'Where people come in: a clear path', hint: 'Tap where people come into the garden: a gate, or the door from the house.', color: '#2563eb' },
  { kind: 'screen', label: 'Hide this',   sub: 'A wall or view to hide behind plants', hint: 'Drag along a fence or wall you want hidden behind tall plants.', color: '#9333ea' },
  { kind: 'view',   label: 'Keep a view', sub: 'Only low plants, e.g. at a window', hint: 'Drag a box where only low plants should grow, e.g. in front of a window.', color: '#0891b2' },
  { kind: 'pool',   label: 'Pool',        sub: 'Your pool: we plant round it', hint: 'Set its size and tap its middle, or drag a box over the water (not the paving round it).', color: '#0ea5e9' },
  { kind: 'pump',   label: 'Pool pump',   sub: 'We hide it and keep it reachable', hint: "Tap where your pool's pump and filter stand. We hide it behind shrubs and keep the side towards the pool open to service it.", color: '#475569' },
];
export const toolOf = (kind) => SURVEY_TOOLS.find(t => t.kind === kind);

export const KEEP_SIZES = [
  { r: 0.75, label: 'Shrub', sub: '1.5 m wide' },
  { r: 1.5, label: 'Small tree', sub: '3 m wide' },
  { r: 3, label: 'Big tree', sub: '6 m wide' },
];
export const CLEAR_LABELS = ['Path', 'Driveway', 'Patio', 'Septic / tank', 'Water meter', 'Other'];
export const MAX_SURVEY_ITEMS = 40;

// A pool they have (backend site_survey.POOL_*): the deck keeps grass, mulch and plants off its edge
export const POOL_MIN = 1;               // m: the shortest side of a pool (a plunge pool)
export const POOL_TAP = { w: 3, d: 6 };  // m: the size a new pool starts at (a common home pool); they type theirs
export const POOL_DECK_DEFAULT = 1.2;    // m: room to walk round it wet and barefoot
export const POOL_DECKS = [0, 0.6, 1, 1.2, 1.5, 2, 3];
export const PUMP_PAD = 1;              // m: the square pad under a pool's pump and filter (backend layout_engine.PUMP_PAD)
/** A pump's pad {x0, z0, x1, z1} */
export const pumpPad = (item) => ({ x0: item.x - PUMP_PAD / 2, z0: item.z - PUMP_PAD / 2, x1: item.x + PUMP_PAD / 2, z1: item.z + PUMP_PAD / 2 });
export const POOL_SHAPES = [{ key: 'rect', label: 'Rectangle' }, { key: 'round', label: 'Round / oval' }];
/** A pool and its deck as one box {x0, z0, x1, z1}, inside the lot when its size is given. */
export function poolDeck(item, W, L) {
  const d = Number(item.deck) || 0;
  const box = { x0: item.x0 - d, z0: item.z0 - d, x1: item.x1 + d, z1: item.z1 + d };
  return W > 0 && L > 0 ? { x0: Math.max(0, box.x0), z0: Math.max(0, box.z0), x1: Math.min(W, box.x1), z1: Math.min(L, box.z1) } : box;
}

export const emptySurvey = () => ({ items: [], sun: null });

// Compass points for "Which way does the back of your yard face?", laid out as a compass rose (row, col)
export const FACINGS = [
  { deg: 315, label: 'NW', row: 0, col: 0 }, { deg: 0, label: 'N', row: 0, col: 1 }, { deg: 45, label: 'NE', row: 0, col: 2 },
  { deg: 270, label: 'W', row: 1, col: 0 }, { deg: 90, label: 'E', row: 1, col: 2 },
  { deg: 225, label: 'SW', row: 2, col: 0 }, { deg: 180, label: 'S', row: 2, col: 1 }, { deg: 135, label: 'SE', row: 2, col: 2 },
];
const COMPASS_NAMES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const compassName = (deg) => COMPASS_NAMES[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
export const HOUSE_OPTIONS = [
  { key: 'none', label: 'No house beside it' }, { key: 'one', label: 'One storey' }, { key: 'two', label: 'Two storeys' },
];
// Sun & shade layer: colour per hours of direct sun (backend sun_map classes: 6 h+ full sun, under 3 h shade)
export const SUN_LEGEND = [
  { key: 'full_sun', label: 'Full sun', sub: '6 h+', color: '#f59e0b' },
  { key: 'partial_shade', label: 'Part shade', sub: '3–6 h', color: '#a3e635' },
  { key: 'full_shade', label: 'Shade', sub: 'under 3 h', color: '#2563eb' },
];
export const sunColor = (hours, classes = { full_sun: 6, shade: 3 }) =>
  SUN_LEGEND[hours >= classes.full_sun ? 0 : hours >= classes.shade ? 1 : 2].color;
let seq = 0;
export const newId = () => `s${Date.now().toString(36)}${(seq++).toString(36)}`;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const clampPoint = (p, W, L) => ({ x: clamp(p.x, 0, W), z: clamp(p.z, 0, L) });

/** The lot edge nearest a point: { edge, along (m from the edge's start), x, z (on the edge) }. */
export function nearestEdge(p, W, L) {
  const c = [
    { edge: 'back', d: p.z, along: p.x, x: p.x, z: 0 },
    { edge: 'front', d: L - p.z, along: p.x, x: p.x, z: L },
    { edge: 'left', d: p.x, along: p.z, x: 0, z: p.z },
    { edge: 'right', d: W - p.x, along: p.z, x: W, z: p.z },
  ];
  return c.reduce((best, e) => (e.d < best.d ? e : best));
}
/** How far along an edge a point is (its projection onto that edge). */
export const alongEdge = (edge, p) => (edge === 'back' || edge === 'front' ? p.x : p.z);
export const edgeLength = (edge, W, L) => (edge === 'back' || edge === 'front' ? W : L);
/** A point at `t` metres along an edge, `inset` metres inside the lot. */
export function edgePoint(edge, t, W, L, inset = 0) {
  if (edge === 'back') return { x: t, z: inset };
  if (edge === 'front') return { x: t, z: L - inset };
  if (edge === 'left') return { x: inset, z: t };
  return { x: W - inset, z: t };
}
const EDGE_NAMES = { back: 'back', front: 'front (house side)', left: 'left side', right: 'right side' };

/** Ground outline of an item, densely sampled so it projects onto a photo correctly. */
export function outline(item, W, L) {
  const pts = [];
  if (item.kind === 'pool' && item.shape === 'round') {
    const cx = (item.x0 + item.x1) / 2, cz = (item.z0 + item.z1) / 2, rx = (item.x1 - item.x0) / 2, rz = (item.z1 - item.z0) / 2;
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * Math.PI * 2;
      pts.push({ x: cx + Math.cos(a) * rx, z: cz + Math.sin(a) * rz });
    }
    return { closed: true, pts };
  }
  if (item.kind === 'clear' || item.kind === 'view' || item.kind === 'pool') {
    const c = [[item.x0, item.z0], [item.x1, item.z0], [item.x1, item.z1], [item.x0, item.z1]];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4];
      for (let k = 0; k < 8; k++) pts.push({ x: ax + ((bx - ax) * k) / 8, z: az + ((bz - az) * k) / 8 });
    }
    return { closed: true, pts };
  }
  if (item.kind === 'pump') {
    const p = pumpPad(item);
    return outline({ kind: 'clear', ...p }, W, L);
  }
  if (item.kind === 'keep') {
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      pts.push({ x: item.x + Math.cos(a) * item.r, z: item.z + Math.sin(a) * item.r });
    }
    return { closed: true, pts };
  }
  if (item.kind === 'screen' && item.x0 !== undefined) {
    for (let k = 0; k <= 12; k++) pts.push({ x: item.x0 + ((item.x1 - item.x0) * k) / 12, z: item.z0 + ((item.z1 - item.z0) * k) / 12 });
    return { closed: false, pts };
  }
  if (item.kind === 'screen') {
    for (let k = 0; k <= 12; k++) pts.push(edgePoint(item.edge, item.a + ((item.b - item.a) * k) / 12, W, L, 0.15));
    return { closed: false, pts };
  }
  return { closed: false, pts: [{ x: item.x, z: item.z }] };
}

/** Where to put an item's label (ground point). */
export function labelPoint(item, W, L) {
  if (item.kind === 'clear' || item.kind === 'view' || item.kind === 'pool') return { x: (item.x0 + item.x1) / 2, z: (item.z0 + item.z1) / 2 };
  if (item.kind === 'screen' && item.x0 !== undefined) return { x: (item.x0 + item.x1) / 2, z: (item.z0 + item.z1) / 2 };
  if (item.kind === 'screen') return edgePoint(item.edge, (item.a + item.b) / 2, W, L, 0.6);
  return { x: item.x, z: item.z };
}

const m = (v) => `${Number(v).toFixed(1)} m`;
/** One line for the list under the map. */
export function describe(item) {
  if (item.kind === 'clear') return `${item.label || 'Keep clear'} · ${m(item.x1 - item.x0)} × ${m(item.z1 - item.z0)}`;
  if (item.kind === 'pool') {
    const deck = Number(item.deck) > 0 ? `${m(item.deck)} deck` : 'no deck';
    return `${item.shape === 'round' ? 'Round pool' : 'Pool'} · ${m(item.x1 - item.x0)} × ${m(item.z1 - item.z0)} · ${deck}`;
  }
  if (item.kind === 'view') return `Keep a view · ${m(item.x1 - item.x0)} × ${m(item.z1 - item.z0)}`;
  if (item.kind === 'keep') return `${item.label || 'Tree or plant to keep'} · about ${m(item.r * 2)} wide`;
  if (item.kind === 'entry') return `Gate / door on the ${EDGE_NAMES[item.edge]}`;
  if (item.kind === 'pump') return 'Pool pump & filter · screened with shrubs, open towards the pool';
  const len = item.x0 !== undefined ? Math.hypot(item.x1 - item.x0, item.z1 - item.z0) : item.b - item.a;
  return `Hide the ${EDGE_NAMES[item.edge]} · ${m(len)} of it`;
}

// ── The yard's shape (survey.outline: [{x, z, house}] corners in order; side i runs from corner i to i + 1 and
// `house` marks it as a house wall). null = the whole W × L box. Backend lot_shape.py checks the same rules.
export const polygonArea = (pts) => Math.abs(pts.reduce((s, a, i) => {
  const b = pts[(i + 1) % pts.length];
  return s + a.x * b.z - b.x * a.z;
}, 0)) / 2;
/** The yard's real area in m² (pricing). */
export const yardArea = (survey, W, L) => (survey?.outline?.length >= 3 ? polygonArea(survey.outline) : Number(W) * Number(L));

const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** The yard as corners: its own outline, or the W × L box (house side z = L). */
export const yardPolygon = (survey, W, L) => (survey?.outline?.length >= 3 ? survey.outline
  : [{ x: 0, z: 0 }, { x: W, z: 0 }, { x: W, z: L, house: true }, { x: 0, z: L }]);
/** Sides as [{ i, a, b, house }] (side i runs from corner i to corner i + 1). */
export const sidesOf = (pts) => pts.map((a, i) => ({ i, a, b: pts[(i + 1) % pts.length], house: !!a.house }));

export function insidePolygon(pts, x, z) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.z > z) !== (b.z > z) && x < a.x + ((z - a.z) * (b.x - a.x)) / (b.z - a.z)) inside = !inside;
  }
  return inside;
}
/** Nearest point on side a→b: { x, z, t (0..1), d }. */
export function onSide(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
  const t = l2 < 1e-12 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2));
  const x = a.x + t * dx, z = a.z + t * dz;
  return { x, z, t, d: Math.hypot(p.x - x, p.z - z) };
}
/** The side of the yard nearest a point: { side, x, z, t, d }. */
export function nearestSide(pts, p) {
  return sidesOf(pts).map(side => ({ side, ...onSide(p, side.a, side.b) })).reduce((best, c) => (c.d < best.d ? c : best));
}
/** Unit normal of a side pointing into the yard. */
export function inwardNormal(pts, a, b) {
  const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const n = { x: -(b.z - a.z) / l, z: (b.x - a.x) / l };
  const m = { x: (a.x + b.x) / 2 + n.x * 0.05, z: (a.z + b.z) / 2 + n.z * 0.05 };
  return insidePolygon(pts, m.x, m.z) ? n : { x: -n.x, z: -n.z };
}
/** Which side of the lot a stretch of the outline is on (backend lot_shape.facing). */
export function facingOf(pts, a, b) {
  const n = inwardNormal(pts, a, b);
  if (Math.abs(n.z) >= Math.abs(n.x)) return n.z > 0 ? 'back' : 'front';
  return n.x > 0 ? 'left' : 'right';
}
const orient = (a, b, c) => Math.sign((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
/** No two sides cross (backend lot_shape.is_simple). */
export function isSimplePolygon(pts) {
  const s = sidesOf(pts), n = s.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      const { a: p1, b: p2 } = s[i], { a: p3, b: p4 } = s[j];
      if (orient(p1, p2, p3) * orient(p1, p2, p4) < 0 && orient(p3, p4, p1) * orient(p3, p4, p2) < 0) return false;
    }
  }
  return true;
}
/** Why a shape can't be used, or '' (mirrors lot_shape.clean). */
export function shapeProblem(pts) {
  if (!pts || pts.length < 3) return 'A yard needs at least 3 corners.';
  if (pts.some((p, i) => near(p, pts[(i + 1) % pts.length]) < 0.3)) return 'Two corners are on top of each other: move one apart.';
  if (!isSimplePolygon(pts)) return "The sides cross over each other. Move the corners so they don't.";
  if (polygonArea(pts) < 2) return 'The yard shape is too small.';
  return '';
}

// Common yard shapes to start from (then drag the corners). House side is z = L; `house` marks house walls.
const r1 = (v) => Math.round(v * 10) / 10;
export const SHAPE_PRESETS = [
  { key: 'rect', label: 'Rectangle', make: () => null },
  { key: 'l_right', label: 'L · house at front right', make: (W, L) => {
    const a = r1(W * 0.4), c = r1(L * 0.4);
    return [{ x: 0, z: 0 }, { x: W, z: 0 }, { x: W, z: L - c, house: true }, { x: W - a, z: L - c, house: true },
      { x: W - a, z: L }, { x: 0, z: L }];   // the house takes the corner: its two walls; the rest of the front is a fence
  } },
  { key: 'l_left', label: 'L · house at front left', make: (W, L) => {
    const a = r1(W * 0.4), c = r1(L * 0.4);
    return [{ x: 0, z: 0 }, { x: W, z: 0 }, { x: W, z: L }, { x: a, z: L, house: true },
      { x: a, z: L - c, house: true }, { x: 0, z: L - c }];
  } },
  { key: 'narrow_back', label: 'Narrower at the back', make: (W, L) => [
    { x: r1(W * 0.2), z: 0 }, { x: r1(W * 0.8), z: 0 }, { x: W, z: L, house: true }, { x: 0, z: L }] },
  { key: 'narrow_house', label: 'Narrower at the house', make: (W, L) => [
    { x: 0, z: 0 }, { x: W, z: 0 }, { x: r1(W * 0.8), z: L, house: true }, { x: r1(W * 0.2), z: L }] },
  { key: 'cut_right', label: 'Cut corner · back right', make: (W, L) => [
    { x: 0, z: 0 }, { x: r1(W * 0.65), z: 0 }, { x: W, z: r1(L * 0.35) }, { x: W, z: L, house: true }, { x: 0, z: L }] },
  { key: 'cut_left', label: 'Cut corner · back left', make: (W, L) => [
    { x: 0, z: r1(L * 0.35) }, { x: r1(W * 0.35), z: 0 }, { x: W, z: 0 }, { x: W, z: L, house: true }, { x: 0, z: L }] },
];
/** Keep corners inside the box when the lot size changes (null stays null). */
export const fitOutline = (outline, W, L) => (outline ? outline.map(p => ({ ...p, x: clamp(p.x, 0, W), z: clamp(p.z, 0, L) })) : null);


// ── Editing marks (YardSurvey: tap one to select it, drag it to move, drag a box's corner to resize) ──
const BOXES = ['clear', 'view', 'pool'];
/** A mark drawn as a box (resizable by its corners) */
export const isBox = (item) => BOXES.includes(item?.kind);
const r2 = (v) => Math.round(v * 100) / 100;
const minSide = (item) => (item.kind === 'pool' ? POOL_MIN : 0.3);

/** The topmost mark at ground point p (within `tol` m for points and lines), or null. Screens are picked by their line. */
export function markAt(items, p, W, L, tol) {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (isBox(it) && p.x >= it.x0 - tol * 0.3 && p.x <= it.x1 + tol * 0.3 && p.z >= it.z0 - tol * 0.3 && p.z <= it.z1 + tol * 0.3) return it;
    if (it.kind === 'pump') { const b = pumpPad(it); if (p.x >= b.x0 - tol && p.x <= b.x1 + tol && p.z >= b.z0 - tol && p.z <= b.z1 + tol) return it; }
    if (it.kind === 'keep' && Math.hypot(p.x - it.x, p.z - it.z) <= Math.max(it.r, tol)) return it;
    if (it.kind === 'entry' && Math.hypot(p.x - it.x, p.z - it.z) <= Math.max(0.6, tol)) return it;
    if (it.kind === 'screen' && outline(it, W, L).pts.some(q => Math.hypot(p.x - q.x, p.z - q.z) <= tol)) return it;
  }
  return null;
}

/** The corner of a box mark at ground point p ('x0z0', 'x1z0', 'x0z1', 'x1z1'), or null */
export function cornerAt(item, p, tol) {
  if (!isBox(item)) return null;
  let best = null;
  for (const cx of ['x0', 'x1']) for (const cz of ['z0', 'z1']) {
    const d = Math.hypot(p.x - item[cx], p.z - item[cz]);
    if (d <= tol && (!best || d < best.d)) best = { key: cx + cz, d };
  }
  return best?.key || null;
}

/** The mark moved by (dx, dz), kept inside the lot. A gate or door slides along the yard's edge (yard: its corners);
 *  a screen stays on its fence. */
export function moveMark(item, dx, dz, W, L, yard = null) {
  const cl = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  if (isBox(item)) {
    const w = item.x1 - item.x0, d = item.z1 - item.z0;
    const x0 = cl(item.x0 + dx, 0, W - w), z0 = cl(item.z0 + dz, 0, L - d);
    return { ...item, x0: r2(x0), z0: r2(z0), x1: r2(x0 + w), z1: r2(z0 + d) };
  }
  if (item.kind === 'pump') {
    const h = PUMP_PAD / 2;
    return { ...item, x: r2(cl(item.x + dx, h, W - h)), z: r2(cl(item.z + dz, h, L - h)) };
  }
  if (item.kind === 'keep') return { ...item, x: r2(cl(item.x + dx, 0, W)), z: r2(cl(item.z + dz, 0, L)) };
  if (item.kind === 'entry') {
    const p = clampPoint({ x: item.x + dx, z: item.z + dz }, W, L);
    if (yard) {
      const off = nearestSide(yard, p);
      return { ...item, x: r2(off.x), z: r2(off.z), edge: facingOf(yard, off.side.a, off.side.b) };
    }
    const e = nearestEdge(p, W, L);
    return { ...item, x: r2(e.x), z: r2(e.z), edge: e.edge };
  }
  return item;
}

/** A box mark with one corner dragged to p; the opposite corner stays put, never smaller than its least size */
export function resizeMark(item, corner, p, W, L) {
  if (!isBox(item)) return item;
  const q = clampPoint(p, W, L), m = minSide(item);
  const out = { ...item };
  if (corner[1] === '0') out.x0 = r2(Math.min(q.x, item.x1 - m)); else out.x1 = r2(Math.max(q.x, item.x0 + m));
  if (corner[3] === '0') out.z0 = r2(Math.min(q.z, item.z1 - m)); else out.z1 = r2(Math.max(q.z, item.z0 + m));
  return out;
}

/** A pool of w × d m centred on (cx, cz), kept inside the lot (the size typed in, at least POOL_MIN) */
export function poolAt(cx, cz, w, d, W, L) {
  const ww = Math.min(Math.max(POOL_MIN, w), W), dd = Math.min(Math.max(POOL_MIN, d), L);
  const x0 = Math.min(Math.max(0, cx - ww / 2), W - ww), z0 = Math.min(Math.max(0, cz - dd / 2), L - dd);
  return { x0: r2(x0), z0: r2(z0), x1: r2(x0 + ww), z1: r2(z0 + dd) };
}
