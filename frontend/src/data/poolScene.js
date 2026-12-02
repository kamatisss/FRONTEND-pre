/**
 * A swimming pool the customer already has ("Mark your yard" → Pool, data/yardSurvey.js), drawn in the 3D view.
 * We landscape round pools, we never build them: this only shows the one they have, so the new planting is seen
 * round it.
 *
 *  - The deck: a paved slab DECK_H high round the pool (the width they gave), a step up from the lawn like a real
 *    pool deck. The ground is one flat sheet over the backdrop, so raising the deck (not sinking the water) is
 *    what gives the pool its depth.
 *  - The coping: a light stone lip round the water, its edge a little proud of the deck.
 *  - The water: COPING_H + DECK_H below the coping, tiled walls down to it, deeper blue towards the middle, and a
 *    slow ripple that catches the sun (not on phones in lite mode, nor for people who asked for less motion).
 *
 * Its pump and filter (survey 'pump'): a concrete pad with a sand-filter tank and the pump beside it.
 *
 * The water's box is what they marked (x0..x1, z0..z1); a round pool is the oval in that box. Lot metres:
 * x 0..W left → right, z 0..L back → front. → { group, tick(t), dispose }
 */
import * as THREE from 'three';
import { PUMP_PAD, poolDeck } from './yardSurvey';

export const DECK_H = 0.15;      // m: the deck's step up from the lawn = how far the water sits below the deck
const COPING_W = 0.3;            // m: the stone lip round the water
const COPING_H = 0.025;          // m: the lip stands this much proud of the deck
const WATER_Y = 0.02;            // m: the water, just above the painted paving under it
const COLORS = { deck: '#d9d1c1', deckEdge: '#b9b0a0', coping: '#f1ece2', tile: '#5fb3c9', waterline: '#2f6f86' };

/* ── Shapes: lot (x, z) drawn as shape (x, -z), then laid flat (rotateX −90°: shape y → −z) ───────────── */
function waterShape(p, grow = 0) {
  const s = new THREE.Shape();
  if (p.shape === 'round') {
    const cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2;
    s.absellipse(cx, -cz, (p.x1 - p.x0) / 2 + grow, (p.z1 - p.z0) / 2 + grow, 0, Math.PI * 2, false, 0);
    return s;
  }
  const x0 = p.x0 - grow, x1 = p.x1 + grow, z0 = p.z0 - grow, z1 = p.z1 + grow;
  s.moveTo(x0, -z0); s.lineTo(x1, -z0); s.lineTo(x1, -z1); s.lineTo(x0, -z1); s.closePath();
  return s;
}
function rectShape(b) {
  const s = new THREE.Shape();
  s.moveTo(b.x0, -b.z0); s.lineTo(b.x1, -b.z0); s.lineTo(b.x1, -b.z1); s.lineTo(b.x0, -b.z1); s.closePath();
  return s;
}
function holePath(p, grow = 0) {
  const h = new THREE.Path();
  h.setFromPoints(waterShape(p, grow).getPoints(64));
  return h;
}
/** A flat slab from y0 up `h`, the shape with the water cut out of it */
function slab(outer, p, grow, y0, h) {
  outer.holes.push(holePath(p, grow));
  const geo = new THREE.ExtrudeGeometry(outer, { depth: h, bevelEnabled: false, curveSegments: 48 });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y0, 0);
  return geo;
}

/* ── Textures (made once, shared) ──────────────────────────────────────────── */
let pavers = null;
function paverTexture() {   // square deck pavers, 0.6 m, with joints and a little colour variation
  if (pavers) return pavers;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#a39a8a';
  ctx.fillRect(0, 0, 256, 256);
  const tones = ['#ddd5c6', '#d6cebe', '#e1dacb', '#d2c9b8'];
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = tones[i * 2 + j];
      ctx.fillRect(i * 128 + 3, j * 128 + 3, 122, 122);
    }
  }
  pavers = new THREE.CanvasTexture(c);
  pavers.colorSpace = THREE.SRGBColorSpace;
  pavers.wrapS = pavers.wrapT = THREE.RepeatWrapping;
  pavers.repeat.set(1 / 1.2, 1 / 1.2);   // extrude UVs are in metres: 2 pavers of 0.6 m per tile
  return pavers;
}

let ripples = null;
function rippleNormals() {   // a seamless tile of small crossing waves, as a normal map
  if (ripples) return ripples;
  const n = 128, c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(n, n);
  const waves = [[3, 1, 0.0], [1, 4, 1.3], [5, -2, 2.1], [-2, 3, 0.7]];   // whole numbers: the tile repeats seamlessly
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let dx = 0, dy = 0;
      waves.forEach(([fx, fy, ph]) => {
        const a = ((fx * x + fy * y) / n) * Math.PI * 2 + ph;
        dx += fx * Math.cos(a);
        dy += fy * Math.cos(a);
      });
      const nx = -dx * 0.06, ny = -dy * 0.06, len = Math.hypot(nx, ny, 1);
      const i = (y * n + x) * 4;
      img.data[i] = ((nx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  ripples = new THREE.CanvasTexture(c);
  ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping;
  return ripples;
}

/** The water's colour: light over the shallow edges, deeper blue in the middle (its own, for its shape) */
function waterColors(p) {
  const w = p.x1 - p.x0, d = p.z1 - p.z0, s = 128 / Math.max(w, d);
  const c = document.createElement('canvas');
  c.width = Math.max(8, Math.round(w * s));
  c.height = Math.max(8, Math.round(d * s));
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(c.width / 2, c.height / 2, 0, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.62);
  g.addColorStop(0, '#1c7fa6');
  g.addColorStop(0.6, '#2aa0c4');
  g.addColorStop(1, '#6fcfe3');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ── The tiled walls from the water up to the coping, facing into the pool ── */
function poolWalls(p, top) {
  const pts = waterShape(p, -0.004).getPoints(p.shape === 'round' ? 64 : 1);   // just inside the deck's own cut
  if (pts.length > 1 && pts[0].distanceTo(pts[pts.length - 1]) < 1e-6) pts.pop();
  const pos = [], uv = [];
  let run = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = a.distanceTo(b);
    // shape (x, y) = lot (x, −z); the shape winds anticlockwise, so this order faces the quads inward
    pos.push(a.x, WATER_Y - 0.01, -a.y, b.x, WATER_Y - 0.01, -b.y, b.x, top, -b.y,
      a.x, WATER_Y - 0.01, -a.y, b.x, top, -b.y, a.x, top, -a.y);
    uv.push(run, 0, run + len, 0, run + len, 1, run, 0, run + len, 1, run, 1);
    run += len;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

let tiles = null;
function tileTexture() {   // small pool tiles, a darker wet band where they meet the water
  if (tiles) return tiles;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 32;
  const ctx = c.getContext('2d');
  ctx.fillStyle = COLORS.tile;
  ctx.fillRect(0, 0, 64, 32);
  ctx.fillStyle = COLORS.waterline;
  ctx.fillRect(0, 0, 64, 9);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 64; x += 8) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, 32); ctx.stroke(); }
  [9, 20].forEach((y) => { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(64, y + 0.5); ctx.stroke(); });
  tiles = new THREE.CanvasTexture(c);
  tiles.colorSpace = THREE.SRGBColorSpace;
  tiles.wrapS = THREE.RepeatWrapping;
  tiles.flipY = false;   // canvas top row → v = 0: the band at the foot of the wall, at the water
  tiles.repeat.set(1 / 0.4, 1);
  return tiles;
}

/** A pool pump on its pad: the sand-filter tank (with its valve on top) and the pump and motor beside it */
function buildPump(p, mat, geos) {
  const g = new THREE.Group();
  g.name = 'Pool pump & filter';
  const mesh = (geo, m, x, y, z, name) => {
    geos.push(geo);
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.name = name;
    o.castShadow = true;
    o.receiveShadow = true;
    g.add(o);
    return o;
  };
  mesh(new THREE.BoxGeometry(PUMP_PAD, 0.1, PUMP_PAD), mat.pad, 0, 0.05, 0, 'Pad');
  mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.62, 20), mat.tank, -0.18, 0.41, -0.1, 'Filter tank');
  mesh(new THREE.SphereGeometry(0.26, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat.tank, -0.18, 0.72, -0.1, 'Filter top');
  mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 12), mat.dark, -0.18, 0.99, -0.1, 'Valve');
  const motor = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 16), mat.motor, 0.24, 0.27, 0.2, 'Pump motor');
  motor.rotation.z = Math.PI / 2;
  mesh(new THREE.BoxGeometry(0.2, 0.22, 0.2), mat.dark, 0.02, 0.21, 0.2, 'Pump');
  g.position.set(p.x, 0, p.z);
  return g;
}

/**
 * pools: data/yardScene.poolsOf(survey). w, l: the lot (decks stay inside it). pumps: data/yardScene.pumpsOf(survey).
 * lite: phones (no ripple, simpler deck); still: no moving ripple. → { group, tick(t), dispose }
 */
export function buildPools(pools, w, l, { lite = false, still = false, pumps = [] } = {}) {
  const group = new THREE.Group();
  group.name = pools.length > 1 ? 'Your pools' : 'Your pool';
  const geos = [], mats = [], texs = [];
  const mat = (m) => { mats.push(m); return m; };
  const deckMat = mat(new THREE.MeshStandardMaterial({ map: lite ? null : paverTexture(), color: lite ? COLORS.deck : '#ffffff', roughness: 0.85, metalness: 0 }));
  const edgeMat = mat(new THREE.MeshStandardMaterial({ color: COLORS.deckEdge, roughness: 0.9, metalness: 0 }));
  const copingMat = mat(new THREE.MeshStandardMaterial({ color: COLORS.coping, roughness: 0.7, metalness: 0 }));
  const wallMat = mat(new THREE.MeshStandardMaterial({ map: tileTexture(), roughness: 0.4, metalness: 0, side: THREE.DoubleSide }));
  const ripple = lite ? null : rippleNormals();
  const moving = [];   // each pool's ripple (its own repeat and drift)

  if (pumps.length) {
    const pm = {
      pad: mat(new THREE.MeshStandardMaterial({ color: '#b7b2a8', roughness: 0.95, metalness: 0 })),
      tank: mat(new THREE.MeshStandardMaterial({ color: '#d9dee2', roughness: 0.45, metalness: 0.05 })),
      motor: mat(new THREE.MeshStandardMaterial({ color: '#3d5a73', roughness: 0.5, metalness: 0.2 })),
      dark: mat(new THREE.MeshStandardMaterial({ color: '#2b2f33', roughness: 0.6, metalness: 0.1 })),
    };
    pumps.forEach((p) => group.add(buildPump(p, pm, geos)));
  }
  pools.forEach((p, i) => {
    const pool = new THREE.Group();
    pool.name = `Pool ${i + 1} (${(p.x1 - p.x0).toFixed(1)} × ${(p.z1 - p.z0).toFixed(1)} m)`;
    const deck = poolDeck(p, w, l);
    const wide = Math.min(p.x0 - deck.x0, deck.x1 - p.x1, p.z0 - deck.z0, deck.z1 - p.z1) > COPING_W + 0.05;
    // The deck (or, with no deck, just the coping's width of paving), a step up from the lawn
    const outer = wide ? rectShape(deck) : waterShape(p, COPING_W);
    const deckGeo = slab(outer, p, 0, 0, DECK_H);
    geos.push(deckGeo);
    const deckMesh = new THREE.Mesh(deckGeo, [deckMat, edgeMat]);   // extrude groups: 0 top & bottom, 1 the sides
    deckMesh.name = 'Pool deck';
    deckMesh.receiveShadow = true;
    deckMesh.castShadow = true;
    pool.add(deckMesh);
    // The coping: a light stone lip round the water
    const copingGeo = slab(waterShape(p, COPING_W), p, 0, DECK_H, COPING_H);
    geos.push(copingGeo);
    const coping = new THREE.Mesh(copingGeo, copingMat);
    coping.name = 'Coping';
    coping.receiveShadow = true;
    pool.add(coping);
    // Tiled walls down to the water
    const wallGeo = poolWalls(p, DECK_H + COPING_H);
    geos.push(wallGeo);
    const walls = new THREE.Mesh(wallGeo, wallMat);
    walls.name = 'Pool walls';
    walls.receiveShadow = true;
    pool.add(walls);
    // The water: its own colours, uv 0..1 over its box (the ripple repeats every ~1.5 m)
    const waterGeo = new THREE.ShapeGeometry(waterShape(p), 48);
    waterGeo.rotateX(-Math.PI / 2);
    const a = waterGeo.attributes.position, uv = waterGeo.attributes.uv;
    for (let k = 0; k < a.count; k++) uv.setXY(k, (a.getX(k) - p.x0) / (p.x1 - p.x0), 1 - (a.getZ(k) - p.z0) / (p.z1 - p.z0));
    waterGeo.translate(0, WATER_Y, 0);
    geos.push(waterGeo);
    const colors = waterColors(p);
    texs.push(colors);
    let normalMap = null;
    if (ripple) {
      normalMap = ripple.clone();   // its own repeat for this pool's size, the same picture
      normalMap.repeat.set(Math.max(1, (p.x1 - p.x0) / 1.5), Math.max(1, (p.z1 - p.z0) / 1.5));
      normalMap.needsUpdate = true;
      texs.push(normalMap);
      moving.push(normalMap);
    }
    const waterMat = mat(new THREE.MeshStandardMaterial({ map: colors, normalMap, normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.06, metalness: 0.15 }));
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.name = 'Water';
    water.receiveShadow = true;
    pool.add(water);
    group.add(pool);
  });

  return {
    group,
    tick: (t) => {
      if (still || !moving.length) return;
      moving.forEach((n, k) => n.offset.set((t * 0.018 + k * 0.37) % 1, (t * 0.011) % 1));
    },
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());   // not the shared pavers, ripples and tiles: other pools may be using them
    },
  };
}
