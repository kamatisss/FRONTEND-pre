/**
 * Planting beds round the plants of a hand-made design (the 3D Studio): in a garden the lawn stops where the
 * plants start — each plant (or group) sits in its own bed, sized for its grown spread, and plants close together
 * share one bed with a smooth, rounded edge. AI-made designs have their own beds (layout_engine.GardenPlan); this
 * is for designs without one. The beds are mulched, or carpeted with groundcover (backend groundcover.py).
 *
 * Lot metres: x 0..W left → right, z 0..L back → front. Pure canvas maths.
 */
const PPM = 16;          // mask pixels per metre
const MARGIN = 0.25;     // m of bed beyond a plant's grown spread
const MIN_R = 0.35;      // m: the smallest bed round a plant
// The lawn garden (backend layout_engine.LAWN_GARDEN, plant_beds.py — keep in step): lawn over the whole yard and each
// plant or group in its own mulched bed, cut for the plant as established (its ~2-year spread), a tree or palm in a
// ring at most RING_MAX across its centre; the edge is cut back as the shrubs grow. No groundcover.
export const LAWN_GARDEN = 'lawn_garden';
export const RING_MAX = 1.25;   // m: the largest bed radius round one plant in a lawn garden
// m: and no grass strip narrower than a mower between a bed and the yard's edge or between two beds (it becomes bed)
export const MOW = 0.6;
export const POCKET = 2.0;   // m²: a patch of lawn cut off from the rest and smaller than this becomes bed too

// Lawn patches (4-connected) of fewer than `cells` cells become bed (backend plant_beds._fill_pockets). → new array
function fillPockets(bed, yard, mw, mh, cells) {
  const out = bed.slice();
  const seen = new Uint8Array(bed.length);
  const stack = new Int32Array(bed.length);
  const patch = [];
  for (let s0 = 0; s0 < bed.length; s0++) {
    if (seen[s0] || bed[s0] || !yard[s0]) continue;
    let top = 0;
    stack[top++] = s0;
    seen[s0] = 1;
    patch.length = 0;
    while (top) {
      const k = stack[--top];
      patch.push(k);
      const i = k % mw, j = (k - i) / mw;
      const next = [i > 0 ? k - 1 : -1, i < mw - 1 ? k + 1 : -1, j > 0 ? k - mw : -1, j < mh - 1 ? k + mw : -1];
      for (const n of next) if (n >= 0 && !seen[n] && !bed[n] && yard[n]) { seen[n] = 1; stack[top++] = n; }
    }
    if (patch.length < cells) patch.forEach((k) => { out[k] = 1; });
  }
  return out;
}
// Lawn runs shorter than `cells` along a row or column, with bed on one side and bed or the yard's edge on the other,
// become bed (backend plant_beds._fill_strips; rows and columns both read the starting mask). → new Uint8Array
function fillStrips(bed, yard, mw, mh, cells) {
  const out = bed.slice();
  const scan = (n, count, at) => {
    for (let j = 0; j < count; j++) {
      let i = 0;
      while (i < n) {
        const k0 = at(j, i);
        if (bed[k0] || !yard[k0]) { i++; continue; }
        let k = i;
        while (k < n && !bed[at(j, k)] && yard[at(j, k)]) k++;
        const near = (i > 0 && bed[at(j, i - 1)]) || (k < n && bed[at(j, k)]);
        if (k - i < cells && near) for (let t = i; t < k; t++) out[at(j, t)] = 1;
        i = k;
      }
    }
  };
  scan(mw, mh, (j, i) => j * mw + i);   // rows
  scan(mh, mw, (j, i) => i * mw + j);   // columns
  return out;
}
export const isLawnGarden = (plan) => plan?.layout === LAWN_GARDEN;

// Metres of bed edge against the lawn (not the yard's own edge): cell sides between bed and lawn, times π/4 for the
// staircase a curve makes on the grid (backend plant_beds._edge_length — keep in step). What bed edging would run along.
function edgeLength(bed, yard, mw, mh) {
  const lawn = (k) => !bed[k] && yard[k];
  let sides = 0;
  for (let j = 0; j < mh; j++) {
    for (let i = 0; i < mw; i++) {
      const k = j * mw + i;
      if (!bed[k]) continue;
      if (i > 0 && lawn(k - 1)) sides++;
      if (i < mw - 1 && lawn(k + 1)) sides++;
      if (j > 0 && lawn(k - mw)) sides++;
      if (j < mh - 1 && lawn(k + mw)) sides++;
    }
  }
  return Math.round((sides / PPM) * (Math.PI / 4) * 10) / 10;
}

function blur(src, w, h, rad) {
  let a = src;
  const tmp = new Float32Array(src.length);
  const k = 1 / (2 * rad + 1);
  for (let it = 0; it < 2; it++) {
    for (let j = 0; j < h; j++) {
      let acc = 0;
      const row = j * w, at = (i) => a[row + Math.min(w - 1, Math.max(0, i))];
      for (let i = -rad; i <= rad; i++) acc += at(i);
      for (let i = 0; i < w; i++) { tmp[row + i] = acc * k; acc += at(i + rad + 1) - at(i - rad); }
    }
    const out = new Float32Array(src.length);
    for (let i = 0; i < w; i++) {
      let acc = 0;
      const at = (j) => tmp[Math.min(h - 1, Math.max(0, j)) * w + i];
      for (let j = -rad; j <= rad; j++) acc += at(j);
      for (let j = 0; j < h; j++) { out[j * w + i] = acc * k; acc += at(j + rad + 1) - at(j - rad); }
    }
    a = out;
  }
  return a;
}

function inPoly(poly, x, z) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c;
  }
  return c;
}

/**
 * plants: [{ x, z, spread }] in lot metres (spread = grown width, m). outline: the yard's shape or null.
 * → { canvas (W·PPM × L·PPM: white, alpha = bed), mask (white = bed, black = lawn: an alphaMap), area (m²),
 *     at(x, z) → true in a bed } or null when there are no plants.
 */
export function plantBeds(plants, w, l, { outline = null, ring = null } = {}) {
  const list = (plants || []).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.z));
  if (!list.length || !(w > 0 && l > 0)) return null;
  const mw = Math.max(4, Math.round(w * PPM)), mh = Math.max(4, Math.round(l * PPM));
  const raw = new Float32Array(mw * mh);
  list.forEach((p) => {
    const r = Math.max(MIN_R, ring ? Math.min(ring, (Number(p.spread) || 0) / 2 + MARGIN) : (Number(p.spread) || 0) / 2 + MARGIN);
    const i0 = Math.max(0, Math.floor((p.x - r) * PPM)), i1 = Math.min(mw - 1, Math.ceil((p.x + r) * PPM));
    const j0 = Math.max(0, Math.floor((p.z - r) * PPM)), j1 = Math.min(mh - 1, Math.ceil((p.z + r) * PPM));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5) / PPM - p.x, dz = (j + 0.5) / PPM - p.z;
        if (dx * dx + dz * dz <= r * r) raw[j * mw + i] = 1;
      }
    }
  });
  // Plants within ~60 cm of each other's beds share one: blur, then a threshold below half closes the gaps and rounds
  const soft = blur(raw, mw, mh, Math.round(0.3 * PPM));
  const shape = Array.isArray(outline) && outline.length >= 3 ? outline : null;
  const canvas = Object.assign(document.createElement('canvas'), { width: mw, height: mh });
  const mask = Object.assign(document.createElement('canvas'), { width: mw, height: mh });
  const ctx = canvas.getContext('2d'), mctx = mask.getContext('2d');
  const img = ctx.createImageData(mw, mh), mimg = mctx.createImageData(mw, mh);
  let inside = new Uint8Array(mw * mh);
  const yard = new Uint8Array(mw * mh).fill(1);
  const alphas = new Float32Array(mw * mh);
  for (let j = 0; j < mh; j++) {
    for (let i = 0; i < mw; i++) {
      const k = j * mw + i, v = soft[k];
      const a = Math.min(1, Math.max(0, (v - 0.32) / 0.12));
      if (shape && !inPoly(shape, (i + 0.5) / PPM, (j + 0.5) / PPM)) yard[k] = 0;
      const ok = a > 0.5 && yard[k] === 1;
      alphas[k] = shape && !ok ? 0 : a;
      if (ok) inside[k] = 1;
    }
  }
  // A lawn garden (ring set) leaves no grass strip a mower can't cut
  if (ring) {
    const strips = fillStrips(inside, yard, mw, mh, Math.round(MOW * PPM));
    const filled = fillPockets(strips, yard, mw, mh, Math.round(POCKET * PPM * PPM));
    for (let k = 0; k < filled.length; k++) if (filled[k] && !inside[k]) alphas[k] = 1;
    inside = filled;
  }
  let cells = 0;
  for (let k = 0; k < inside.length; k++) {
    const m = Math.round(alphas[k] * 255);
    img.data.set([255, 255, 255, m], k * 4);
    mimg.data.set([m, m, m, 255], k * 4);
    if (inside[k]) cells++;
  }
  ctx.putImageData(img, 0, 0);
  mctx.putImageData(mimg, 0, 0);
  return {
    canvas, mask, area: cells / (PPM * PPM),
    edge: edgeLength(inside, yard, mw, mh),   // m of bed edge against the lawn
    at: (x, z) => {
      const i = Math.floor(x * PPM), j = Math.floor(z * PPM);
      return i >= 0 && j >= 0 && i < mw && j < mh && inside[j * mw + i] === 1;
    },
  };
}

/** Bed spread for a catalog product: its fully grown width (falls back to its planting distance), m. */
export function bedSpread(product, layoutSpacing) {
  const s = Number(product?.mature_spread || product?.established_spread) || 0;
  return s > 0 ? s : (layoutSpacing ? layoutSpacing(product) : 1);
}

/** A lawn garden's bed spread: the established width first (backend plant_beds.design_bed_area), m. */
export function lawnBedSpread(product, layoutSpacing) {
  const s = Number(product?.established_spread || product?.mature_spread) || 0;
  return s > 0 ? s : (layoutSpacing ? layoutSpacing(product) : 1);
}

/** How a design's beds round its plants are drawn (spread function, plantBeds options): since 2026-12-01 every such
 * design — an AI lawn garden or one made in the Studio — is a lawn garden. (Plans with a lawn shape have beds of their
 * own and never get here.) */
export function bedRules() {
  return { spreadOf: lawnBedSpread, ring: RING_MAX };
}

/**
 * A lawn garden's lawn, m²: the yard less the beds round its plants and the hard ground marked on the survey
 * (backend garden_ai step 4c). plants: lot-metre items {plant_id, x, z, is_existing}; catalog: products.
 */
export function lawnGardenLawn(plants, catalog, w, l, opts = {}) {
  return lawnGardenMeasure(plants, catalog, w, l, opts).lawn;
}

/** lawnGardenLawn's lawn m² and the metres of bed edge against it (what bed edging would cost by): { lawn, edge }. */
export function lawnGardenMeasure(plants, catalog, w, l, { area, outline = null, paved = [], layoutSpacing = null } = {}) {
  const byId = new Map((catalog || []).map((p) => [String(p.id), p]));
  const list = (plants || []).filter((p) => !p.is_existing).map((p) => ({ p, m: byId.get(String(p.plant_id)) }))
    .filter(({ m }) => m && (m.category || 'plant') === 'plant' && !m.is_groundcover)
    .map(({ p, m }) => ({ x: Number(p.x), z: Number(p.z), spread: lawnBedSpread(m, layoutSpacing) }));
  const beds = plantBeds(list, w, l, { outline, ring: RING_MAX });
  const hard = (paved || []).reduce((s, g) => s + Math.max(0, g.x1 - g.x0) * Math.max(0, g.z1 - g.z0), 0);
  return { lawn: Math.max(0, Math.round((area - (beds?.area || 0) - hard) * 10) / 10), edge: beds?.edge || 0 };
}

/**
 * Sun / shade split of the groundcover over these beds (backend groundcover.assign): the shade-loving product under
 * the crowns of tall plants. products: the catalog. → [{ plant_id, name, area_sqm, sunlight }] (whole m²).
 */
export function groundcoverFor(area, products, crowns = 0) {
  const pool = (products || []).filter((p) => p.is_groundcover && Number(p.stock_quantity) > 0 && Number(p.unit_price) > 0 && p.is_active !== false)
    .sort((a, b) => Number(a.unit_price) - Number(b.unit_price) || a.id - b.id);
  if (!pool.length || area < 1) return [];
  const sun = pool.find((p) => p.sunlight === 'full_sun') || pool.find((p) => p.sunlight === 'partial_shade') || pool[0];
  const shade = pool.find((p) => p.sunlight === 'full_shade') || pool.find((p) => p.sunlight === 'partial_shade') || sun;
  const shadeM2 = shade.id !== sun.id ? Math.round(Math.min(crowns * 0.8, area * 0.6)) : 0;
  const sunM2 = Math.floor(area) - shadeM2;
  return [[sun, sunM2], [shade, shadeM2]]
    .filter(([p, m2]) => p && m2 >= 1)
    .map(([p, m2]) => ({ plant_id: String(p.id), name: p.name, area_sqm: Math.min(m2, Number(p.stock_quantity) || m2), sunlight: p.sunlight,
      years_to_mature: p.years_to_mature ?? null }));   // how fast it closes into a carpet (data/groundcoverField.js)
}
