import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ─── Planted, not potted ──────────────────────────────────────────────────────
// Several catalog models are nursery plants in their pot. In a garden the crew plants them out of
// the pot, so the 3D views (Studio, AI Designer, staff/crew) show them in the ground: the pot and
// soil parts are taken out BEFORE the model is measured, so its height is the plant's own height
// and it grows from the ground (not from a pot that grows with it). Shop photos keep the pot (that
// is how the plant is sold).
//
// Checked 2026-11-08 by rendering each model cut at several heights (models with no entry have no pot:
// the narrow base of the croton is its woody trunk, the geranium is a single stem):
//   removeMaterials / removeMeshes: separate pot and soil parts, by material or mesh name
//   cutBelow: the pot is fused into one mesh, so triangles below this share of the model's height go
const PLANTED = {
  'peace_lilies.glb': { removeMaterials: ['Vase', 'Ground'] },          // vase = bottom 45% of the model
  'strelitzia.glb': { cutBelow: 0.175 },                                 // a small terracotta pot
  'hibiscus.glb': { removeMeshes: [/POT/i, /Dirt/i], removeMaterials: ['PaletteMaterial003', 'Dirt'] },
  'livistona.glb': { removeMaterials: ['PLANTER_BOTTOM_CROSS_Mat'] },
};

const fileOf = (url) => decodeURIComponent(String(url || '').split('?')[0].split('/').pop() || '');

/** True when this model file has a pot to take out. */
export const hasPot = (url) => !!PLANTED[fileOf(url)];

// Cut geometry, made once per source geometry and shared by every copy (never mutate the cached model)
const cutCache = new WeakMap();

function cutGeometry(mesh, minY, h, share) {
  const src = mesh.geometry;
  const key = `${share}`;
  const cached = cutCache.get(src)?.[key];
  if (cached) return cached;
  const pos = src.attributes.position;
  const index = src.index ? src.index.array : Array.from({ length: pos.count }, (_, i) => i);
  const v = new THREE.Vector3();
  const y = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) y[i] = v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).y;
  const cutY = minY + share * h;
  const keep = [];
  for (let t = 0; t + 2 < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2];
    if ((y[a] + y[b] + y[c]) / 3 >= cutY) keep.push(a, b, c);   // a triangle stays when its middle is above the rim
  }
  const geo = src.clone();
  geo.setIndex(keep);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  geo.userData.planted = true;
  cutCache.set(src, { ...(cutCache.get(src) || {}), [key]: geo });
  return geo;
}

/**
 * Take the pot out of a model (a clone, or the shared template of the AI view) in place.
 * Call before measuring it. Returns the same object. Models without a pot are left untouched.
 */
export function plantOut(object, url) {
  const rule = PLANTED[fileOf(url)];
  if (!rule || object.userData.plantedOut) return object;
  object.updateMatrixWorld(true);
  const drop = [];
  object.traverse((m) => {
    if (!m.isMesh) return;
    const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((x) => x?.name || '');
    if ((rule.removeMaterials || []).some((n) => mats.includes(n)) || (rule.removeMeshes || []).some((re) => re.test(m.name))) drop.push(m);
  });
  drop.forEach((m) => m.parent?.remove(m));
  if (rule.cutBelow) {
    const box = new THREE.Box3().setFromObject(object, true);
    const h = box.max.y - box.min.y;
    object.traverse((m) => { if (m.isMesh && h > 0) m.geometry = cutGeometry(m, box.min.y, h, rule.cutBelow); });
  }
  object.userData.plantedOut = true;
  return object;
}

// ─── Rigged models, drawn as plain meshes ─────────────────────────────────────
// A few catalog models are rigged (a skeleton of bones moves their mesh: the hibiscus's stems and petals). The
// views copy one loaded model for every plant with clone(), and a cloned skinned mesh keeps following the
// ORIGINAL model's bones — so each copy was drawn where the template sits (the lot's corner), unscaled: a speck
// instead of a shrub. Nothing here animates them, so each skinned mesh is baked once, in the pose it was saved
// in, into an ordinary mesh; from then on the model clones, measures, loses its pot and sways like any other.

/** Bake every skinned mesh of a loaded model into a plain mesh, in place (once per model). Returns the object. */
export function bakeSkinned(root) {
  if (!root || root.userData.skinBaked) return root;
  root.userData.skinBaked = true;
  const skinned = [];
  root.traverse((o) => { if (o.isSkinnedMesh) skinned.push(o); });
  if (!skinned.length) return root;
  root.updateMatrixWorld(true);   // the bones' world matrices, and each mesh's bind matrices, for this pose
  const v = new THREE.Vector3(), tip = new THREE.Vector3(), n = new THREE.Vector3();
  skinned.forEach((sm) => {
    const src = sm.geometry, pos = src.attributes.position, nor = src.attributes.normal;
    const out = new Float32Array(pos.count * 3), outN = nor ? new Float32Array(pos.count * 3) : null;
    const eps = 1e-3 * (src.boundingSphere?.radius || src.computeBoundingSphere() || src.boundingSphere.radius || 1);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (nor) tip.copy(v).addScaledVector(n.fromBufferAttribute(nor, i).normalize(), eps);
      sm.applyBoneTransform(i, v);   // where the bones put this point, in the mesh's own space
      out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z;
      if (nor) {
        // Its normal turned the same way: a point just off the surface, moved by the same bones (recomputed
        // normals turn black on paper-thin leaves and petals)
        sm.applyBoneTransform(i, tip);
        n.subVectors(tip, v);
        if (n.lengthSq() > 0) n.normalize(); else n.set(0, 1, 0);
        outN[i * 3] = n.x; outN[i * 3 + 1] = n.y; outN[i * 3 + 2] = n.z;
      }
    }
    const geo = src.clone();
    geo.setAttribute('position', new THREE.BufferAttribute(out, 3));
    if (outN) geo.setAttribute('normal', new THREE.BufferAttribute(outN, 3));
    else geo.computeVertexNormals();
    geo.deleteAttribute('skinIndex');
    geo.deleteAttribute('skinWeight');
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, sm.material);
    mesh.name = sm.name;
    mesh.position.copy(sm.position);
    mesh.quaternion.copy(sm.quaternion);
    mesh.scale.copy(sm.scale);
    mesh.userData = { ...sm.userData };
    sm.parent.add(mesh);
    sm.parent.remove(sm);
  });
  root.updateMatrixWorld(true);
  return root;
}

// ─── A cutting drawn as a shrub ───────────────────────────────────────────────
// Some catalog models are one cutting, not the plant: the hibiscus is a single stem with three leaves and one
// flower. Stretched to a 1.2 m shrub its leaves came out ~25 cm and its flower 30-40 cm (a real hibiscus: 7-12 cm
// leaves, 10-15 cm flowers). These are drawn as a clump instead: the cutting copied into three tiers of stems (a
// wide low ring, a middle ring, a small top), leaning out like a shrub's, with flowers on some of them. The clump
// is about twice a cutting's height, so once it's sized to the plant's height its leaves and flowers are near
// their real size. Built once per loaded model: its detail is lightened (meshoptimizer) and each part's copies
// merged into one mesh, so a garden of them costs little more than the cutting did. Replace the model with a real
// shrub and take its entry out.
const CLUMPS = {
  'hibiscus.glb': { flowers: ['Petale', 'Pistil', 'Sepale', 'PaletteMaterial002'] },
};
// n stems in a ring of radius r (× the cutting's width) at height y (× its height), leaning out by `tilt` (radians),
// at scale s; `bloom`: which of them keep their flower
const TIERS = [   // a rounded bush about as wide as it is tall (a hibiscus: 0.9 m wide at 1.2 m)
  { n: 6, y: 0, r: 0.6, tilt: 0.8, s: 1, bloom: [0, 3] },
  { n: 4, y: 0.42, r: 0.4, tilt: 0.5, s: 0.95, bloom: [1] },
  { n: 3, y: 0.82, r: 0.16, tilt: 0.25, s: 0.88, bloom: [0, 2] },
];
// Share of its triangles each part keeps: a 1.2 m shrub seen across a garden (the cutting's petals alone are 120k
// triangles); with the copies about 70k triangles a shrub, the weight of one of the other plant models
const DETAIL = { flower: 0.04, other: 0.08 };
const DETAIL_ERROR = 0.1;   // how far (share of a part's own size) the lighter shape may stray: invisible at that size

const matsOf = (m) => (Array.isArray(m.material) ? m.material : [m.material]).map((x) => x?.name || '');

/** True when this model file is drawn as a clump of its cutting. */
export const isClump = (url) => !!CLUMPS[fileOf(url)];

// meshoptimizer's simplifier, loaded on demand (it's in the bundle only for these models and the upload tools)
let simplifier = null, simplifierJob = null;
/** Start loading the simplifier (resolves when it's ready; a failure just leaves the detail as it is). */
export function loadSimplifier() {
  simplifierJob ||= import('meshoptimizer')
    .then(async ({ MeshoptSimplifier }) => { await MeshoptSimplifier.ready; simplifier = MeshoptSimplifier; })
    .catch(() => { simplifier = null; });
  return simplifierJob;
}

// A copy of a geometry with plain float attributes (quantized ones can't take a transform) and its own index
function floatCopy(src) {
  const geo = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(src.attributes)) {
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c);
    geo.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  if (src.index) geo.setIndex(Array.from(src.index.array));
  return geo;
}

// Fewer triangles (a share `keep` of them), and only the vertices they still use
function lighter(geo, keep) {
  if (!simplifier) return geo;
  if (!geo.index || geo.attributes.position.count > geo.index.count * 0.8) {
    // Loose triangles (each with its own three corners): join their shared corners first, so there is a surface
    // to simplify (by position: each corner's own normal would keep them apart; the joined surface gets its
    // normals back after)
    const bare = geo.clone();
    bare.deleteAttribute('normal');
    const joined = mergeVertices(bare);
    bare.dispose();
    joined.computeVertexNormals();
    geo.dispose();
    geo = joined;
  }
  const idx = Uint32Array.from(geo.index.array);
  const target = Math.max(3, Math.floor((idx.length * keep) / 3) * 3);
  if (target >= idx.length) return geo;
  const [kept] = simplifier.simplify(idx, geo.attributes.position.array, 3, target, DETAIL_ERROR);
  const remap = new Map(), order = [];
  const index = Array.from(kept, (v) => {
    if (!remap.has(v)) { remap.set(v, order.length); order.push(v); }
    return remap.get(v);
  });
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(geo.attributes)) {
    const arr = new Float32Array(order.length * a.itemSize);
    order.forEach((v, i) => { for (let c = 0; c < a.itemSize; c++) arr[i * a.itemSize + c] = a.array[v * a.itemSize + c]; });
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
  }
  out.setIndex(index);
  geo.dispose();
  return out;
}

/**
 * Draw a cutting as a shrub (CLUMPS), in place, once per loaded model; any other model is returned as it is.
 * Takes its pot out first (plantOut). Call after bakeSkinned and before measuring it. Uses the simplifier when
 * loadSimplifier() has finished (the clump is right without it, only heavier).
 */
export function clumpOut(root, url) {
  const rule = CLUMPS[fileOf(url)];
  if (!rule || !root || root.userData.clumped) return root;
  plantOut(root, url);
  root.updateMatrixWorld(true);
  const parts = [];
  root.traverse((m) => { if (m.isMesh) parts.push(m); });
  if (!parts.length) return root;
  const box = new THREE.Box3().setFromObject(root, true);
  const h = box.max.y - box.min.y, w = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  if (!(h > 0)) return root;
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  // Each part in the root's own space, the cutting's foot at the origin, lightened once
  const base = parts.map((m) => {
    const pb = new THREE.Box3().setFromObject(m, true);
    const flower = rule.flowers.some((n) => matsOf(m).includes(n)) || pb.min.y > box.min.y + 0.7 * h;   // (and its small parts)
    const geo = floatCopy(m.geometry);
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, m.matrixWorld));
    geo.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    return { geo: lighter(geo, flower ? DETAIL.flower : DETAIL.other), material: m.material, flower, name: m.name };
  });
  // Every stem of the clump: its part copies, placed (fixed variety: the same shrub every time)
  const copies = base.map(() => []);
  const q = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4();
  TIERS.forEach((t, ti) => {
    for (let k = 0; k < t.n; k++) {
      const a = ((k + ti * 0.5) / t.n) * Math.PI * 2;
      const spin = (((k * 7 + ti * 13) % 10) / 10) * Math.PI * 2;
      const s = t.s * (1 + ((((k * 5 + ti * 3) % 7) - 3) * 0.02));
      // spin on its own axis, lean out (+y towards +z), then face out along the ring
      const lean = new THREE.Quaternion().setFromEuler(e.set(t.tilt, 0, 0));
      q.setFromEuler(e.set(0, a, 0)).multiply(lean).multiply(new THREE.Quaternion().setFromEuler(e.set(0, spin, 0)));
      m4.compose(new THREE.Vector3(Math.sin(a) * t.r * w, t.y * h, Math.cos(a) * t.r * w), q, new THREE.Vector3(s, s, s));
      base.forEach((b, i) => {
        if (b.flower && !t.bloom.includes(k)) return;
        copies[i].push(b.geo.clone().applyMatrix4(m4));
      });
    }
  });
  parts.forEach((m) => m.parent?.remove(m));
  base.forEach((b, i) => {
    if (copies[i].length) {
      const merged = mergeGeometries(copies[i]);
      copies[i].forEach((g) => g.dispose());
      if (merged) {
        merged.computeBoundingBox();
        merged.computeBoundingSphere();
        const mesh = new THREE.Mesh(merged, b.material);
        mesh.name = b.name;
        root.add(mesh);   // (its geometry is already in the root's own space)
      }
    }
    b.geo.dispose();
  });
  root.userData.clumped = true;
  root.updateMatrixWorld(true);
  return root;
}
