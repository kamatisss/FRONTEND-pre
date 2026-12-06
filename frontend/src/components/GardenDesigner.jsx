import { useRef, useMemo, useEffect, Suspense, useCallback, useState } from 'react';
import { useLawnLook } from '../data/lawnLook';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { OrbitControls, ContactShadows, Environment, Html, Preload } from '@react-three/drei';
import { EffectComposer, N8AO, Bloom, Vignette, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import {
  Upload, AlertTriangle, Mountain, Sun, X, Pencil, Lock, CloudOff, Save, Sprout, BrickWall, Armchair, Ruler
} from 'lucide-react';
import LotSizePanel from './LotSizePanel';
import { lotOf, itemsOutsideLot, insideLot } from '../data/lot';
import GrowthStagePicker from './GrowthStagePicker';

import { useDesign } from '../context/DesignContext';
import { generateDepthMap, getInventoryItems } from '../services/api';
import GardenBackground from './GardenBackground';
import { bedSpread } from '../data/plantBeds';
import { grownHeight, layoutSpacing } from '../data/pricing';
import { setSway } from '../data/plantSway';
import PlacedObject from './PlacedObject';
import AssetLibrarySidebar from './AssetLibrarySidebar';
import StudioItemPanel from './StudioItemPanel';
import StudioItemTray from './StudioItemTray';
import ProjectSummaryPanel from './ProjectSummaryPanel';
import SaveLoadPanel from './SaveLoadPanel';
import PlacementPreview from './PlacementPreview';
import PlacementControls from './PlacementControls';
import ObjectTransformPanel from './ObjectTransformPanel';
import ErrorBoundary from './ErrorBoundary';
import StudioAITeaser from './StudioAITeaser';
import { useIsPhone } from './ui/useMediaQuery';
import { saveStudioDraft, loadStudioDraft, clearStudioDraft, trackFunnel } from '../services/guestSession';
import { DEFAULT_TIME_OF_DAY, TIME_PRESETS } from '../data/studioLight';
import { sunDirection, SUN_SEASONS, surveyFacing } from '../data/sunPath';
import { MEDIA_BASE_URL as MEDIA_ROOT } from '../config';
import { PHOTO_ACCEPT, photoProblem } from '../services/fileCheck';

import { loadDesignForStudio } from '../data/studioDesign';
// ─────────────────────────────────────────────────────────────────────────────
// SKY COLOR LOOKUP TABLE
// ─────────────────────────────────────────────────────────────────────────────
// [hour, sky overhead, horizon, haze (fog), ambient, ground bounce, sun intensity]
// Daytime haze is a soft blue-grey, never white: it is what the eye sees around the lot.
const SKY_KEYFRAMES = [
  [  0,   '#050b1f', '#0c1430', '#0a1226', '#1a2040', '#050810', 0.12 ],
  [  5,   '#101a33', '#1d2a45', '#1a2438', '#1e3050', '#0a1020', 0.25 ],
  [  6,   '#3c5f8a', '#e0a878', '#8f8c8c', '#7088a8', '#2a2a24', 0.8  ],
  [  7,   '#4f86bf', '#d9c7a8', '#9eacb4', '#94a8c0', '#3a4030', 1.3  ],
  [  8,   '#4f93cf', '#a9cbe3', '#9cb4c4', '#a8bcd2', '#3f5534', 1.7  ],
  [ 10,   '#4a90d0', '#a3c8e2', '#98b2c2', '#aec0d4', '#46603a', 1.95 ],
  [ 12,   '#4689cc', '#9fc4e0', '#96b0c0', '#b0c2d6', '#4a643c', 2.05 ],
  [ 15,   '#4d8dcc', '#a8c8de', '#9cb2c0', '#b4c2d2', '#48603a', 1.95 ],
  [ 16,   '#5a8fc8', '#c6c6b6', '#a2aca8', '#c4bca8', '#4a5434', 1.8  ],
  [ 16.5, '#6290c4', '#d0c6ae', '#a6aaa2', '#ccb898', '#4a5032', 1.7  ],
  [ 17,   '#6a8cbc', '#dcbc98', '#aaa49a', '#d0ac88', '#46482e', 1.5  ],
  [ 18,   '#4a5f8e', '#d9906a', '#7c7280', '#a08890', '#2e2a24', 0.85 ],
  [ 19,   '#24284e', '#5a4060', '#2c2c46', '#4a4a6e', '#141220', 0.4  ],
  [ 20,   '#0d1030', '#1a1a44', '#121430', '#2a2e52', '#080a14', 0.2  ],
  [ 24,   '#050b1f', '#0c1430', '#0a1226', '#1a2040', '#050810', 0.12 ],
];

function lerpColor(hexA, hexB, t) {
  const cA = new THREE.Color(hexA);
  const cB = new THREE.Color(hexB);
  return new THREE.Color().lerpColors(cA, cB, t);
}

function getSkyColors(t) {
  const time = Number(t);
  const clampedTime = Math.max(SKY_KEYFRAMES[0][0], Math.min(SKY_KEYFRAMES[SKY_KEYFRAMES.length - 1][0], time));
  let lo = SKY_KEYFRAMES[0];
  let hi = SKY_KEYFRAMES[SKY_KEYFRAMES.length - 1];
  for (let i = 0; i < SKY_KEYFRAMES.length - 1; i++) {
    if (clampedTime >= SKY_KEYFRAMES[i][0] && clampedTime <= SKY_KEYFRAMES[i + 1][0]) {
      lo = SKY_KEYFRAMES[i];
      hi = SKY_KEYFRAMES[i + 1];
      break;
    }
  }
  const alpha = lo[0] === hi[0] ? 0 : (clampedTime - lo[0]) / (hi[0] - lo[0]);
  return {
    sky:          lerpColor(lo[1], hi[1], alpha),
    horizon:      lerpColor(lo[2], hi[2], alpha),
    fog:          lerpColor(lo[3], hi[3], alpha),
    ambient:      lerpColor(lo[4], hi[4], alpha),
    hemiGnd:      lerpColor(lo[5], hi[5], alpha),
    sunIntensity: lo[6] + (hi[6] - lo[6]) * alpha,
  };
}

// solar: { day, facing } puts the sun on its real path over this yard (data/sunPath.js: Quezon's latitude,
// the backend's sun path), so the shadows fall where they will; facing null = the back taken to face north.
// The Studio's lot is centred on the origin with the same axes as the lot (back of the yard at −z).
function getSunPosition(timeOfDay, solar = null) {
  if (solar) {
    const d = sunDirection(timeOfDay, solar.day, solar.facing ?? 0);
    return [d.dx * 100, d.dy * 100, d.dz * 100];
  }
  // 12:00 -> elevation 90 (straight up)
  // 06:00 -> elevation 0 (horizon)
  // 18:00 -> elevation 0 (horizon)
  // 20:00 -> elevation -30 (below horizon)
  const elevation = 90 - Math.abs(timeOfDay - 12) * 15;
  const azimuth = (timeOfDay - 12) * 15; // moves from east to west

  const phi = THREE.MathUtils.degToRad(90 - elevation);
  const theta = THREE.MathUtils.degToRad(azimuth);

  const r = 100;
  const x = r * Math.sin(phi) * Math.sin(theta);
  const y = r * Math.cos(phi);
  const z = r * Math.sin(phi) * Math.cos(theta);

  return [x, y, z];
}

// ─────────────────────────────────────────────────────────────────────────────
// SKY DOME — overhead → horizon gradient from SKY_KEYFRAMES, with a soft sun glow
// ─────────────────────────────────────────────────────────────────────────────
const SKY_VERTEX = `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const SKY_FRAGMENT = `
  uniform vec3 top; uniform vec3 horizon; uniform vec3 sunColor; uniform vec3 sunDir; uniform float sunGlow;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    vec3 col = mix(horizon, top, pow(smoothstep(-0.02, 0.32, d.y), 0.7));
    col = mix(horizon * 0.8, col, smoothstep(-0.25, 0.0, d.y));   // below the horizon: a little darker
    float s = max(dot(d, normalize(sunDir)), 0.0);
    col += sunColor * (pow(s, 400.0) * 0.9 + pow(s, 10.0) * 0.18) * sunGlow;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

// Frame the whole lot whenever its size changes (and on first load): far enough back to see
// every edge on this screen's shape, phones in portrait included. Eased, then hands control back.
function LotFraming({ width, length, onFogRange }) {
  const { camera, controls, size } = useThree();
  const goal = useRef(null);
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const halfV = THREE.MathUtils.degToRad(camera.fov / 2);
    const fitWidth = (width / 2) / (Math.tan(halfV) * aspect) * 1.3;
    const d = Math.max(length * 1.05, fitWidth) + 6;
    // Aim a little in front of the lot so it sits higher on screen, clear of the panels that
    // float over the bottom of the canvas (AI card, project summary, phone buttons)
    const lead = length * 0.22 + 1;
    goal.current = new THREE.Vector3(0, d * 0.55, d + lead);
    if (controls) {
      controls.target.set(0, 0, lead);
      controls.maxDistance = Math.max(50, d * 2.2);
    }
    // Haze starts beyond the lot from this viewpoint (a fixed 18–55 m greyed out big lots on phones)
    const dist = Math.hypot(d * 0.55, d);
    onFogRange?.([Math.max(18, Math.round(dist * 0.9)), Math.max(55, Math.round(dist * 2.6))]);
    // size is read, not watched: resizing the window shouldn't yank the camera
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, length, controls, camera, onFogRange]);
  useFrame(() => {
    if (!goal.current) return;
    camera.position.lerp(goal.current, 0.12);
    controls?.update?.();
    if (camera.position.distanceTo(goal.current) < 0.05) goal.current = null;
  });
  return null;
}

function SkyDome({ timeOfDay, solar = null }) {
  const materialRef = useRef();
  const [uniforms] = useState(() => ({
    top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
    sunColor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, sunGlow: { value: 0 },
  }));
  useEffect(() => {
    const u = materialRef.current?.uniforms;
    if (!u) return;
    const { sky, horizon } = getSkyColors(timeOfDay);
    const [x, y, z] = getSunPosition(timeOfDay, solar);
    u.top.value.copy(sky);
    u.horizon.value.copy(horizon);
    u.sunDir.value.set(x, y, z).normalize();
    const elevation = y / 100;
    u.sunGlow.value = THREE.MathUtils.clamp((elevation + 0.05) * 6, 0, 1);
    u.sunColor.value.set(elevation > 0.35 ? '#fff4e0' : '#ffc890');
  }, [timeOfDay, solar]);
  return (
    <mesh renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[400, 32, 16]} />
      <shaderMaterial ref={materialRef} vertexShader={SKY_VERTEX} fragmentShader={SKY_FRAGMENT} uniforms={uniforms}
        side={THREE.BackSide} depthWrite={false} fog={false} />
    </mesh>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SUN LIGHT
// ─────────────────────────────────────────────────────────────────────────────
function SunLight({ timeOfDay = DEFAULT_TIME_OF_DAY, solar = null }) {
  const lightRef = useRef();
  useFrame(() => {
    if (!lightRef.current) return;
    const { sunIntensity, ambient } = getSkyColors(timeOfDay);
    // At night, don't emit negative light
    lightRef.current.intensity = Math.max(0, sunIntensity);
    lightRef.current.color.copy(ambient).lerp(new THREE.Color('#fffaf0'), 0.7);
  });
  // (the light itself stays just above the ground: a sun under the horizon would light the plants from below)
  const position = useMemo(() => {
    const [x, y, z] = getSunPosition(timeOfDay, solar);
    return [x, Math.max(2, y), z];
  }, [timeOfDay, solar]);
  const { sunIntensity } = useMemo(() => getSkyColors(timeOfDay), [timeOfDay]);
  return (
    <directionalLight
      ref={lightRef} position={position} intensity={Math.max(0, sunIntensity)} color="#fffaf0" castShadow
      shadow-mapSize={[2048, 2048]} shadow-bias={-0.0001}
      shadow-camera-far={150} shadow-camera-left={-30}
      shadow-camera-right={30} shadow-camera-top={30} shadow-camera-bottom={-30}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// AMBIENT + HEMISPHERE LIGHT UPDATER
// ─────────────────────────────────────────────────────────────────────────────
function DynamicAmbience({ timeOfDay }) {
  const ambientRef = useRef();
  const hemiRef    = useRef();
  useFrame(() => {
    const { ambient, hemiGnd, sky } = getSkyColors(timeOfDay);
    if (ambientRef.current) {
      ambientRef.current.color.copy(ambient);
      ambientRef.current.intensity = 0.3 + getSkyColors(timeOfDay).sunIntensity * 0.15;
    }
    if (hemiRef.current) {
      hemiRef.current.color.copy(sky);
      hemiRef.current.groundColor.copy(hemiGnd);
    }
  });
  // Starting colours only (first render); useFrame above keeps them in step with timeOfDay
  const [init] = useState(() => getSkyColors(timeOfDay));
  return (
    <>
      <ambientLight ref={ambientRef} intensity={0.45} color={`#${init.ambient.getHexString()}`} />
      <hemisphereLight
        ref={hemiRef}
        args={[`#${init.sky.getHexString()}`, `#${init.hemiGnd.getHexString()}`, 0.5]}
        position={[0, 50, 0]}
      />
    </>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   INLINE STYLE OBJECTS — bypass Tailwind JIT issues
   ═══════════════════════════════════════════════════════════════════════════ */
const S = {
  root: {
    position: 'relative', width: '100%', height: '100%', overflow: 'hidden',
    background: '#F5EFE3', fontFamily: "'Instrument Sans', 'Instrument Sans Fallback', system-ui, sans-serif",
    display: 'flex',
  },
  /* ── Slim sidebar ── */
  sidebar: {
    width: 60, flexShrink: 0, background: '#FBF8F2', borderRight: '1px solid #E3D9C6',
    display: 'flex', flexDirection: 'column', alignItems: 'center',
    padding: '24px 0', zIndex: 30, boxShadow: '1px 0 4px rgba(0,0,0,0.04)',
  },
  sidebarTop: { display: 'flex', flexDirection: 'column', gap: 8, flex: 1 },
  sidebarBtn: (active) => ({
    width: 44, height: 44, borderRadius: 12, border: 'none', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    transition: 'all 0.2s',
    background: active ? '#1F3D2C' : 'transparent',
    color: active ? '#FBF8F2' : '#857B6E',
  }),
  /* ── Drawer ── */
  drawer: (open) => ({
    position: 'absolute', top: 0, left: 60, height: '100%', width: 300,
    background: '#FBF8F2', borderRight: '1px solid #E3D9C6', zIndex: 20,
    boxShadow: open ? '4px 0 24px rgba(0,0,0,0.08)' : 'none',
    transform: open ? 'translateX(0)' : 'translateX(-100%)',
    transition: 'transform 0.3s ease-in-out',
    display: 'flex', flexDirection: 'column',
  }),
  drawerInner: { height: '100%', display: 'flex', flexDirection: 'column', padding: 24 },
  drawerHeader: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24,
  },
  drawerTitle: { fontFamily: "'Fraunces', 'Fraunces Fallback', Georgia, serif", fontSize: 22, fontWeight: 400, lineHeight: 1.15, letterSpacing: '-0.01em', color: '#1F3D2C', margin: 0, fontVariationSettings: "'opsz' 48, 'SOFT' 30" },
  drawerCloseBtn: {
    width: 32, height: 32, borderRadius: 8, border: 'none', cursor: 'pointer',
    background: '#EFE8DA', color: '#6B6155', display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  drawerContent: { flex: 1, overflowY: 'auto', paddingRight: 4 },
  /* ── Environment drawer sliders ── */
  sliderGroup: { marginBottom: 28 },
  sliderHeader: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    fontSize: '0.85rem', fontWeight: 600, color: '#3A332C', marginBottom: 12,
  },
  sliderLabel: { display: 'flex', alignItems: 'center', gap: 8 },
  sliderValue: { color: '#1F3D2C', fontWeight: 700 },
  sliderInput: {
    width: '100%', height: 6, borderRadius: 4, appearance: 'none', cursor: 'pointer',
    background: '#E3D9C6', accentColor: '#2A4F3A', outline: 'none',
  },
  /* ── Top toolbar ── */
  toolbar: {
    height: 52, background: 'rgba(251,248,242,0.85)', backdropFilter: 'blur(12px)',
    borderBottom: '1px solid #E3D9C6', padding: '0 24px',
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    zIndex: 10, flexShrink: 0,
  },
  toolbarLeft: { display: 'flex', alignItems: 'center', gap: 16 },
  projectBadge: {
    background: '#EFE8DA', padding: '2px 8px', borderRadius: 4,
    fontSize: 12, fontWeight: 700, color: '#5E554A',
  },
  projectName: { color: '#1E1A16', fontWeight: 700, fontSize: '0.9rem' },
  uploadBtn: {
    display: 'flex', alignItems: 'center', gap: 8,
    padding: '6px 14px', background: '#F2F3EC', border: '1px solid #C9D0BE',
    borderRadius: 8, cursor: 'pointer', color: '#1F3D2C',
    fontSize: '0.8rem', fontWeight: 600, transition: 'all 0.15s',
  },
  toolbarRight: { display: 'flex', alignItems: 'center', gap: 8 },
  /* ── Main content area ── */
  mainArea: { flex: 1, position: 'relative', display: 'flex', flexDirection: 'column' },
  canvasWrap: { flex: 1, position: 'relative' },
  /* ── Overlays ── */
  loadingOverlay: {
    position: 'absolute', inset: 0, zIndex: 50,
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
    background: 'rgba(251,248,242,0.6)', backdropFilter: 'blur(4px)',
  },
  spinner: {
    width: 48, height: 48, border: '4px solid #2A4F3A', borderTopColor: 'transparent',
    borderRadius: '50%', animation: 'spin 1s linear infinite', marginBottom: 16,
  },
  loadingText: { color: '#1E1A16', fontWeight: 700, fontSize: '1.1rem' },
  fabWrap: {
    position: 'absolute', bottom: 24, right: 24, zIndex: 10,
    display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 16,
    pointerEvents: 'auto',
  },
  transformWrap: { position: 'absolute', top: 16, right: 16, zIndex: 10, pointerEvents: 'auto' },
  errorBar: {
    position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 50,
    background: '#F8E6DF', border: '1px solid #EBC3B6', color: '#9C3424',
    padding: '8px 16px', borderRadius: 8, boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
    display: 'flex', alignItems: 'center', gap: 12, fontSize: '0.85rem', fontWeight: 600,
  },
  analysisBar: {
    position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 50,
    background: '#FBF8F2', border: '1px solid #C9D0BE', color: '#16301F',
    padding: '16px 24px', borderRadius: 12, boxShadow: '0 8px 24px rgba(0,0,0,0.1)',
  },
  analysisTitle: { fontWeight: 700, marginBottom: 4, display: 'flex', alignItems: 'center', fontSize: '1.05rem' },
  analysisBody: { color: '#5E554A', fontSize: '0.9rem' },
  analysisWarn: { color: '#7A4E00', fontSize: '0.8rem', fontWeight: 500, marginTop: 4 },
  imgPreviewWrap: { display: 'flex', gap: 8 },
  /* ── Phones: tools in a bottom tab bar, libraries in a bottom sheet ── */
  phoneRoot: { flexDirection: 'column' },
  phoneSidebar: {
    order: 2, width: '100%', height: 64, flexDirection: 'row', justifyContent: 'space-around',
    padding: '0 8px', borderRight: 'none', borderTop: '1px solid #E3D9C6', boxShadow: '0 -1px 4px rgba(0,0,0,0.04)',
  },
  phoneSidebarTop: { flexDirection: 'row', flex: 'none', gap: 0, justifyContent: 'space-around', width: '60%' },
  canvasTopLeft: {
    position: 'absolute', top: 12, left: 12, right: 12, zIndex: 10, display: 'flex', flexWrap: 'wrap',
    alignItems: 'center', gap: 8, pointerEvents: 'none',
  },
  lotChip: {
    pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: 6,
    minHeight: 36, padding: '6px 12px', borderRadius: 999, border: '1px solid #A8B5A0',
    background: 'rgba(251,248,242,0.94)', color: '#16301F', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
    boxShadow: '0 2px 10px rgba(0,0,0,0.1)', backdropFilter: 'blur(6px)',
  },
  tabBtn: (active) => ({
    minWidth: 64, height: 54, borderRadius: 12, border: 'none', cursor: 'pointer', padding: '4px 6px',
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3,
    background: active ? '#ECEEE4' : 'transparent', color: active ? '#1F3D2C' : '#6B6155',
  }),
  tabLabel: { fontSize: 11, fontWeight: 700, lineHeight: 1 },
  phoneDrawer: (open, fit) => ({
    top: 'auto', left: 0, right: 0, bottom: 64, width: '100%', height: fit ? 'auto' : '62%', maxHeight: '62%',
    borderRight: 'none', borderTop: '1px solid #E3D9C6', borderRadius: '20px 20px 0 0',
    boxShadow: open ? '0 -8px 32px rgba(0,0,0,0.12)' : 'none',
    transform: open ? 'translateY(0)' : 'translateY(110%)',
  }),
  phoneToolbar: { padding: '0 10px', gap: 8 },
  imgPreview: {
    width: '50%', height: 96, objectFit: 'cover', borderRadius: 8,
    border: '1px solid #EFE8DA', boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
  },
};

// Catalog tools in the sidebar (bottom bar on phones, with labels there)
const LIBRARY_TOOLS = [
  { key: 'plant',     label: 'Plants',    Icon: Sprout },
  { key: 'hardscape', label: 'Hardscape', Icon: BrickWall },
  { key: 'furniture', label: 'Furniture', Icon: Armchair },
];

// ── Main Component ────────────────────────────────────────────
// guest: the free Studio on /try-studio. Everything that needs an account
// (photo terrain, saving, checkout, AI) calls onGate(intent) instead, and the
// work-in-progress is kept on this device until the visitor signs in.
// The wind for the Studio's plants (data/plantSway.js): set every frame, before this canvas draws
function SwayClock() {
  useFrame(({ clock }) => setSway(true, clock.elapsedTime));
  return null;
}

export default function GardenDesigner({ guest = false, onGate = () => {} }) {
  const { state, dispatch, ground } = useDesign();
  const [openDrawer, setOpenDrawer] = useState(null);
  // Phones: catalogs open as a one-row tray over the garden; "See all" opens the full library sheet
  const [fullLibrary, setFullLibrary] = useState(false);
  const phone = useIsPhone();
  const [summaryOpen, setSummaryOpen] = useState(false);   // the Project Summary opened (phones: the AI chip steps aside)

  // A guest draft is restored on /try-studio, or moved into the account on /studio.
  // (After an in-app sign-in the items are often still in memory, so only load when empty.)
  const [guestDraft] = useState(() => {
    if (new URLSearchParams(window.location.search).get('design_id')) return null;
    const draft = loadStudioDraft();
    // sizeOnly: the landing estimate passed just the visitor's yard size, no items yet
    return draft?.placedItems.length || draft?.sizeOnly ? draft : null;
  });
  // Guests always get their own draft; a signed-in user's in-memory work wins over it
  const [draftToRestore] = useState(() => (guestDraft && (guest || !state.placedItems.length) ? guestDraft : null));
  const [showImportBanner, setShowImportBanner] = useState(!guest && !!guestDraft?.placedItems.length);

  useEffect(() => {
    if (!guest && guestDraft) clearStudioDraft();
    // Guest with no draft: anything still in memory belongs to whoever used this
    // browser before (logout doesn't clear the Studio), so start clean
    if (guest && !guestDraft && (state.placedItems.length || state.designId)) dispatch({ type: 'RESET' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- mount only

  useEffect(() => {
    if (!draftToRestore) return;
    dispatch({
      type: 'LOAD_DESIGN',
      payload: {
        designId: null,
        designName: draftToRestore.designName || 'My Garden',
        placedItems: draftToRestore.placedItems,
        dimensions: draftToRestore.dimensions || { width: 10, length: 15, terrainType: 'flat' },
        terrainHeight: draftToRestore.terrainHeight ?? 1.5,
        timeOfDay: draftToRestore.timeOfDay ?? DEFAULT_TIME_OF_DAY,
        depthData: null,
        originalImageUrl: null,
      },
    });
    // Now it lives in the signed-in Studio; mark unsaved so the save button nags
    if (!guest) dispatch({ type: 'SET_DESIGN_META', payload: { isDirty: true } });
  }, [draftToRestore, guest, dispatch]);

  // Guests: keep the draft on this device as they work
  useEffect(() => {
    if (!guest) return;
    const draft = {
      designName: state.designName, placedItems: state.placedItems, dimensions: state.dimensions,
      terrainHeight: state.terrainHeight, timeOfDay: state.timeOfDay,
    };
    const t = setTimeout(() => saveStudioDraft(draft), 400);
    return () => clearTimeout(t);
  }, [guest, state.placedItems, state.designName, state.dimensions, state.terrainHeight, state.timeOfDay]);

  // Funnel: a guest placing an item. A restore or reset on mount changes the item
  // count too, so ignore changes until the count settles at the expected value.
  const settleAtRef = useRef(
    draftToRestore ? draftToRestore.placedItems.length
      : guest && !guestDraft && (state.placedItems.length || state.designId) ? 0 : null,
  );
  const itemCountRef = useRef(state.placedItems.length);
  useEffect(() => {
    const count = state.placedItems.length;
    if (settleAtRef.current !== null) {
      if (count === settleAtRef.current) settleAtRef.current = null;
    } else if (guest && count > itemCountRef.current) {
      trackFunnel('first_item_placed');
    }
    itemCountRef.current = count;
  }, [guest, state.placedItems.length]);

  // Fetch live inventory items/products so placed objects can lookup model paths
  useEffect(() => {
    async function fetchProducts() {
      try {
        const data = await getInventoryItems();
        dispatch({ type: 'SET_PRODUCTS', payload: data });
      } catch (err) {
        console.error('Failed to load inventory items:', err);
      }
    }
    if (state.products.length === 0) {
      fetchProducts();
    }
  }, [state.products.length, dispatch]);

  // Load design from query parameter if present
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const designIdParam = params.get('design_id');
    if (designIdParam) {
      const designId = parseInt(designIdParam, 10);
      if (designId && designId !== state.designId) {
        const autoLoadDesign = async () => {
          try {
            dispatch({ type: 'SET_LOADING', payload: true });
            // Both design formats (AI Designer and Studio), extra items kept (data/studioDesign.js)
            const { payload, products } = await loadDesignForStudio(designId, []);   // fetches the catalog only if an AI design needs it
            if (products) dispatch({ type: 'SET_PRODUCTS', payload: products });
            dispatch({ type: 'LOAD_DESIGN', payload });
          } catch (err) {
            console.error('Auto-load design failed:', err);
            dispatch({ type: 'SET_ERROR', payload: 'Failed to auto-load design: ' + err.message });
          } finally {
            dispatch({ type: 'SET_LOADING', payload: false });
          }
        };
        autoLoadDesign();
      }
    }
  }, [state.designId, dispatch]);

  const formattedTime = useMemo(() => {
    const hours = Math.floor(state.timeOfDay);
    const minutes = Math.round((state.timeOfDay - hours) * 60);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
  }, [state.timeOfDay]);

  const [analysisResult, setAnalysisResult] = useState(null);
  const [terrainDepth, setTerrainDepth] = useState(3.0);
  const fileInputRef = useRef(null);
  const canvasRef = useRef();
  const terrainRef = useRef();
  const orbitRef = useRef();

  const isPlacing = state.placementMode !== 'idle';

  // The customer's lot: drawn in 3D, enforced for placement, used by the estimate (data/lot.js)
  const lot = lotOf(state.dimensions);
  const selectedItem = state.selectedItemId ? state.placedItems.find(i => i.id === state.selectedItemId) : null;
  // The placed plants for the groundcover's shade (lot metres from the back-left corner; grown height and spread)
  const groundPlants = useMemo(() => {
    const W = lot.width, L = lot.length;
    const byId = new Map(state.products.map(p => [p.id, p]));
    return state.placedItems.map(i => ({ i, p: byId.get(i.productId) })).filter(({ p }) => p?.category === 'plant' && !p.is_groundcover)
      .map(({ i, p }) => ({ x: (Number(i.position?.x) || 0) + W / 2, z: (Number(i.position?.z) || 0) + L / 2,
        h: grownHeight(p), s: bedSpread(p, layoutSpacing) }));
  }, [state.placedItems, state.products, lot.width, lot.length]);
  const [fogRange, setFogRange] = useState([18, 55]);   // follows the lot framing (LotFraming)
  const [showGrid, setShowGrid] = useState(false);
  // The sun's real path over the yard: the season picked in the Light drawer (a view setting) and the facing
  // marked in Mark your yard (dimensions.sunFacing, carried from the AI Designer; null = north assumed)
  const [sunSeason, setSunSeason] = useState('mar');
  const sunFacing = state.dimensions?.sunFacing ?? surveyFacing(state.dimensions?.siteSurvey);
  const sunDay = SUN_SEASONS.find(x => x.key === sunSeason)?.day ?? 80;
  const solar = useMemo(() => ({ day: sunDay, facing: sunFacing }), [sunDay, sunFacing]);
  const [lawnLook, setLawnLook] = useLawnLook();   // how long the grass looks (remembered in this browser)
  const outside = itemsOutsideLot(state.placedItems, lot);
  // A shaped yard: only items beyond the whole lot can be fixed by enlarging it
  const outsideBox = outside.some(it => !insideLot(Number(it.position.x), Number(it.position.z), { ...lot, outline: null }));

  const getMediaUrl = (path) => path ? `${MEDIA_ROOT}${path}` : null;

  // ── Image Upload ──────────────────────────────────────────
  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';   // picking the same file again after an error still triggers this
    if (!file) return;
    // Checked by its bytes, not the type the browser reports (a renamed file or an iPhone HEIC fooled that)
    const problem = await photoProblem(file, 15);
    if (problem) {
      dispatch({ type: 'SET_ERROR', payload: problem });
      return;
    }

    dispatch({ type: 'SET_LOADING', payload: true });
    dispatch({ type: 'SET_ERROR', payload: '' });
    dispatch({ type: 'SET_IMAGE', payload: URL.createObjectURL(file) });

    try {
      const result = await generateDepthMap(file);
      if (!result.depth_map_url) throw new Error('Missing depth map');
      dispatch({
        type: 'SET_DEPTH_DATA',
        payload: {
          depth_map_url: result.depth_map_url,
          normal_map_url: result.normal_map_url || result.depth_map_url,
          rock_mask_url: result.rock_mask_url || result.depth_map_url,
          grass_mask_url: result.grass_mask_url || result.depth_map_url,
        },
      });

      if (result.detected_objects && result.detected_objects.length > 0) {
        const validObjects = [];
        let ignoredCount = 0;
        result.detected_objects.forEach(obj => {
          const matchedProduct = state.products.find(p => {
            const objName = (obj.model_type || obj.name || '').toLowerCase();
            const pPath = (p.model_path || '').toLowerCase();
            const pName = (p.name || '').toLowerCase();
            return (pPath === objName || objName.includes(pName) || pName.includes(objName)) && p.model_path;
          });
          if (matchedProduct) {
            validObjects.push({ ...obj, matchedProduct });
          } else {
            ignoredCount++;
          }
        });

        // Detected objects land on the customer's lot (the photo covers the lot)
        const TERRAIN_Y_OFFSET = 0;
        validObjects.forEach((obj, idx) => {
          const worldX = obj.position.norm_x * (lot.width / 2);
          const worldZ = obj.position.norm_z * (lot.length / 2);
          const yNorm = (obj.position.norm_z + 1) / 2;
          const groundHeight = 0.1 + 0.05 * Math.sin(yNorm * Math.PI * 0.5);
          const worldY = TERRAIN_Y_OFFSET + (groundHeight + 0.015) * (state.terrainHeight * 5);
          dispatch({
            type: 'ADD_ITEM',
            payload: {
              id: Date.now() + idx + Math.random(),
              productId: obj.matchedProduct.id,
              name: obj.matchedProduct.name,
              modelType: obj.matchedProduct.model_path,
              price: Number(obj.matchedProduct.unit_price || 0),
              position: { x: worldX, y: worldY, z: worldZ },
              rotation: { x: 0, y: Math.random() * Math.PI * 2, z: 0 },
              scale: { x: obj.scale, y: obj.scale, z: obj.scale },
              autoDetected: true,
            },
          });
        });
        setAnalysisResult({ added: validObjects.length, ignored: ignoredCount });
        setTimeout(() => setAnalysisResult(null), 8000);
      }
    } catch (err) {
      dispatch({ type: 'SET_ERROR', payload: err.message || 'Failed to generate terrain.' });
      dispatch({ type: 'SET_DEPTH_DATA', payload: null });
    } finally {
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  };

  const handleTerrainClick = useCallback(() => {
    if (isPlacing && state.previewValid) {
      dispatch({ type: 'CONFIRM_PLACEMENT' });
    }
  }, [isPlacing, state.previewValid, dispatch]);

  useEffect(() => {
    const handleKey = (e) => {
      if (isPlacing) return;
      // Not while a dialog is open (e.g. checkout: Backspace on one of its buttons must not delete a plant)
      if (document.querySelector('[aria-modal="true"]')) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (state.selectedItemId) dispatch({ type: 'REMOVE_ITEM', payload: state.selectedItemId });
      }
      if (e.key === 'Escape') {
        dispatch({ type: 'DESELECT_ALL' });
        dispatch({ type: 'SELECT_PRODUCT', payload: null });
        setOpenDrawer(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [state.selectedItemId, dispatch, isPlacing]);

  const toggleDrawer = (category) => {
    setOpenDrawer(openDrawer === category ? null : category);
    setFullLibrary(false);
  };
  const isSettings = openDrawer === 'environment' || openDrawer === 'lot';
  const trayOpen = phone && !!openDrawer && !isSettings && !fullLibrary;
  const sheetOpen = !!openDrawer && !trayOpen;

  const drawerTitle = openDrawer === 'environment'
    ? 'Environment Settings'
    : openDrawer === 'lot' ? 'Lot Size'
    : openDrawer ? `${openDrawer.charAt(0).toUpperCase() + openDrawer.slice(1)} library` : '';

  return (
    <div style={phone ? { ...S.root, ...S.phoneRoot } : S.root}>

      {/* ── SLIM LEFT SIDEBAR (bottom tab bar on phones) ── */}
      <div style={phone ? { ...S.sidebar, ...S.phoneSidebar } : S.sidebar}>
        <div style={phone ? { ...S.sidebarTop, ...S.phoneSidebarTop } : S.sidebarTop}>
          {LIBRARY_TOOLS.map(({ key, label, Icon }) => (
            <button key={key} onClick={() => toggleDrawer(key)} style={phone ? S.tabBtn(openDrawer === key) : S.sidebarBtn(openDrawer === key)}
              title={label} aria-label={label} aria-pressed={openDrawer === key}>
              <Icon size={phone ? 21 : 24} />{phone && <span style={S.tabLabel}>{label}</span>}
            </button>
          ))}
        </div>
        <button onClick={() => toggleDrawer('lot')} style={phone ? S.tabBtn(openDrawer === 'lot') : S.sidebarBtn(openDrawer === 'lot')}
          title="Lot size" aria-label="Lot size" aria-pressed={openDrawer === 'lot'}>
          <Ruler size={phone ? 21 : 24} />{phone && <span style={S.tabLabel}>Lot</span>}
        </button>
        <button onClick={() => toggleDrawer('environment')} style={phone ? S.tabBtn(openDrawer === 'environment') : S.sidebarBtn(openDrawer === 'environment')}
          title="Light and terrain" aria-label="Light and terrain" aria-pressed={openDrawer === 'environment'}>
          <Sun size={phone ? 21 : 24} />{phone && <span style={S.tabLabel}>Light</span>}
        </button>
      </div>

      {/* ── SLIDE-OUT DRAWER ── */}
      <div style={phone ? { ...S.drawer(sheetOpen), ...S.phoneDrawer(sheetOpen, isSettings) } : S.drawer(!!openDrawer)}>
        <div style={phone ? { ...S.drawerInner, padding: '16px 16px 8px' } : S.drawerInner}>
          <div style={S.drawerHeader}>
            <h3 style={S.drawerTitle}>{drawerTitle}</h3>
            <button onClick={() => { setOpenDrawer(null); setFullLibrary(false); }} style={S.drawerCloseBtn} aria-label="Close">
              <X size={18} />
            </button>
          </div>

          <div style={S.drawerContent}>
            {openDrawer === 'lot' ? (
              <LotSizePanel showGrid={showGrid} onToggleGrid={() => setShowGrid(g => !g)} lawnLook={lawnLook} onLawnLook={setLawnLook} />
            ) : openDrawer === 'environment' ? (
              <div>
                {/* Reference image previews */}
                {state.originalImageUrl && (
                  <div style={{ marginBottom: 24 }}>
                    <p style={{ fontSize: 11, fontWeight: 700, color: '#6B6155', letterSpacing: 0, marginBottom: 8 }}>
                      Reference Images
                    </p>
                    <div style={S.imgPreviewWrap}>
                      <img src={state.originalImageUrl} alt="Original" style={S.imgPreview} />
                      {state.depthData?.depth_map_url && (
                        <img src={getMediaUrl(state.depthData.depth_map_url)} alt="Depth"
                          style={{ ...S.imgPreview, filter: 'grayscale(100%)' }} />
                      )}
                    </div>
                  </div>
                )}

                {/* Terrain Depth */}
                <div style={S.sliderGroup}>
                  <div style={S.sliderHeader}>
                    <span style={S.sliderLabel}>
                      <Mountain size={14} style={{ color: '#2A4F3A' }} /> Terrain Depth
                    </span>
                    <span style={S.sliderValue}>{terrainDepth.toFixed(1)}</span>
                  </div>
                  <input type="range" min="0" max="10" step="0.1" value={terrainDepth}
                    onChange={e => setTerrainDepth(+e.target.value)} style={S.sliderInput} />
                </div>

                {/* Terrain Height */}
                <div style={S.sliderGroup}>
                  <div style={S.sliderHeader}>
                    <span style={S.sliderLabel}>
                      <Mountain size={14} style={{ color: '#2A4F3A' }} /> Terrain Height
                    </span>
                    <span style={S.sliderValue}>{state.terrainHeight.toFixed(1)}m</span>
                  </div>
                  <input type="range" min="0.5" max="5" step="0.1" value={state.terrainHeight}
                    onChange={e => dispatch({ type: 'SET_TERRAIN_HEIGHT', payload: +e.target.value })}
                    style={S.sliderInput} />
                </div>

                {/* Time of Day */}
                <div style={S.sliderGroup}>
                  <div style={S.sliderHeader}>
                    <span style={S.sliderLabel}>
                      <Sun size={14} style={{ color: '#2A4F3A' }} /> Time of Day
                    </span>
                    <span style={S.sliderValue}>{formattedTime}</span>
                  </div>
                  <input type="range" min="6" max="20" step="0.1" value={state.timeOfDay}
                    onChange={e => dispatch({ type: 'SET_TIME_OF_DAY', payload: +e.target.value })}
                    style={S.sliderInput} aria-label="Time of day" />
                  <div role="radiogroup" aria-label="Time of year" style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                    {SUN_SEASONS.map(x => {
                      const on = sunSeason === x.key;
                      return (
                        <button key={x.key} type="button" role="radio" aria-checked={on} aria-label={x.label}
                          onClick={() => setSunSeason(x.key)}
                          style={{ flex: 1, minHeight: 36, borderRadius: 10, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                            border: on ? '1.5px solid #1F3D2C' : '1px solid #E3D9C6', background: on ? '#ECEEE4' : '#FBF8F2',
                            color: on ? '#16301F' : '#5E554A' }}>
                          {x.short}
                        </button>
                      );
                    })}
                  </div>
                  <p style={{ margin: '8px 0 0', fontSize: 12, lineHeight: 1.45, color: '#6B6155' }}>
                    {sunFacing != null
                      ? 'The real sun over your yard: its shadows fall where they will. Move the years slider to see the shade grow.'
                      : 'The real sun at our latitude, with the back of the yard taken to face north. Designs from the AI Designer bring the direction you marked.'}
                  </p>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6, marginTop: 10 }}>
                    {TIME_PRESETS.map(p => {
                      const on = Math.abs(state.timeOfDay - p.hour) < 0.2;
                      return (
                        <button key={p.label} type="button" aria-pressed={on}
                          onClick={() => dispatch({ type: 'SET_TIME_OF_DAY', payload: p.hour })}
                          style={{ minHeight: 36, borderRadius: 10, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                            border: on ? '1.5px solid #1F3D2C' : '1px solid #E3D9C6', background: on ? '#ECEEE4' : '#FBF8F2',
                            color: on ? '#16301F' : '#5E554A' }}>
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : openDrawer ? (
              <AssetLibrarySidebar category={openDrawer} onPick={phone ? () => setFullLibrary(false) : undefined} />
            ) : null}
          </div>
        </div>
      </div>

      {/* ── MAIN CONTENT AREA ── */}
      <div style={{ ...S.mainArea, minWidth: 0, minHeight: 0 }}>

        {/* ── TOP TOOLBAR ── */}
        <div style={phone ? { ...S.toolbar, ...S.phoneToolbar } : S.toolbar}>
          <div style={{ ...S.toolbarLeft, gap: phone ? 8 : 16, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              {!phone && <span style={S.projectBadge}>Project</span>}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, position: 'relative', minWidth: 0 }}>
                <input
                  type="text"
                  value={state.designName || ''}
                  onChange={e => dispatch({ type: 'SET_DESIGN_META', payload: { designName: e.target.value } })}
                  placeholder="Untitled Design"
                  style={{
                    background: 'transparent', border: 'none', outline: 'none',
                    color: '#1E1A16', fontWeight: 700, fontSize: '0.9rem',
                    padding: '4px 8px', borderRadius: 6, width: phone ? '100%' : 180, minWidth: 0,
                    transition: 'box-shadow 0.2s, background 0.2s',
                  }}
                  onFocus={e => { e.target.style.boxShadow = '0 0 0 2px #2A4F3A'; e.target.style.background = '#FBF8F2'; }}
                  onBlur={e => { e.target.style.boxShadow = 'none'; e.target.style.background = 'transparent'; }}
                />
                {!phone && <Pencil size={14} style={{ color: '#6B6155', flexShrink: 0 }} />}
              </div>
            </div>
            {guest ? (
              <button style={{ ...S.uploadBtn, flexShrink: 0 }} onClick={() => onGate('photo')} title="Turn a photo of your own yard into 3D terrain (free account needed)"
                aria-label="Use my yard photo">
                <Lock size={14} />
                {phone ? 'Photo' : 'Use my yard photo'}
              </button>
            ) : (
              <label style={{ ...S.uploadBtn, flexShrink: 0 }} title="Upload photo">
                <Upload size={16} aria-hidden="true" />
                {!phone && 'Upload photo'}
                <input ref={fileInputRef} type="file" accept={PHOTO_ACCEPT} aria-label="Upload a photo of your yard"
                  onChange={handleImageUpload} disabled={state.loading} className="sr-only" />
              </label>
            )}
          </div>
          <div style={{ ...S.toolbarRight, flexShrink: 0 }}>
            {guest ? (
              <>
                {!phone && (
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#6B6155', fontWeight: 600 }}
                        title="Your design is kept in this browser until you save it to an account">
                    <CloudOff size={14} /> Draft on this device
                  </span>
                )}
                <button onClick={() => onGate('save')} style={{
                  display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: 'none',
                  background: '#1F3D2C', color: '#FBF8F2', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                }}>
                  <Save size={14} /> {phone ? 'Save' : 'Save to my account'}
                </button>
              </>
            ) : (
              <SaveLoadPanel toolbarVariant />
            )}
          </div>
        </div>

        {/* ── 3D CANVAS ── */}
        <div style={S.canvasWrap} id="canvas-container">
          <ErrorBoundary onReset={() => window.location.reload()}>
            <Canvas
              ref={canvasRef} shadows dpr={[1, 2]}
              camera={{ position: [0, 12, 22], fov: 50, near: 0.1, far: 1000 }}
              gl={{ toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.9,
                    antialias: true, powerPreference: 'high-performance' }}
              onPointerMissed={() => {
                if (!isPlacing) dispatch({ type: 'DESELECT_ALL' });
              }}
            >
              <SkyDome timeOfDay={state.timeOfDay} solar={solar} />

              <fog attach="fog" args={[getSkyColors(state.timeOfDay).fog, fogRange[0], fogRange[1]]} />

              <DynamicAmbience timeOfDay={state.timeOfDay} />
              <SunLight timeOfDay={state.timeOfDay} solar={solar} />
              {/* Removed the secondary static directionalLight to let SunLight and Environment control lighting */}
              {/* Reflections only: at full strength the "park" map washed the whole garden out */}
              <SwayClock />
              <Environment preset="park" background={false}
                environmentIntensity={0.12 + 0.33 * Math.min(1, getSkyColors(state.timeOfDay).sunIntensity / 2)} />

              <Suspense fallback={null}>
                <GardenBackground
                  ref={terrainRef}
                  originalImageUrl={state.originalImageUrl}
                  depthMapUrl={state.depthData ? getMediaUrl(state.depthData.depth_map_url) : null}
                  normalMapUrl={state.depthData ? getMediaUrl(state.depthData.normal_map_url) : null}
                  displacementScale={terrainDepth}
                  onTerrainClick={handleTerrainClick}
                  lotWidth={lot.width}
                  lotLength={lot.length}
                  outline={lot.outline}
                  showGrid={showGrid}
                  gardenPlan={state.dimensions?.gardenPlan}
                  ground={ground}
                  groundPlants={groundPlants}
                  growthStage={state.growthStage}
                  lite={phone}
                  lawnLook={lawnLook}
                />
                {state.placedItems.map(item => (
                  item.id === state.editingItemId ? null : (
                    <PlacedObject key={item.id} item={item} orbitControlsRef={orbitRef} />
                  )
                ))}
                {isPlacing && <PlacementPreview terrainRef={terrainRef} />}
              </Suspense>

              {/* The composer turns the renderer's own tone mapping off, so it is applied here (last).
                  NEUTRAL keeps plant and stone colours true; ACES/none blew daylight out to white. */}
              <EffectComposer multisampling={phone ? 0 : 4}>
                {!phone ? <N8AO aoRadius={1.2} intensity={2.2} distanceFalloff={0.8} halfRes /> : <></>}
                <Bloom luminanceThreshold={0.9} intensity={0.25} mipmapBlur levels={6} />
                <Vignette eskil={false} offset={0.12} darkness={0.45} />
                <ToneMapping mode={ToneMappingMode.NEUTRAL} />
              </EffectComposer>

              <OrbitControls ref={orbitRef} makeDefault enablePan={!isPlacing} enableZoom enableRotate
                panSpeed={0.5} zoomSpeed={0.6} rotateSpeed={0.4}
                minPolarAngle={Math.PI / 4} maxPolarAngle={Math.PI / 2.1}
                minDistance={5} maxDistance={50}
                enableDamping dampingFactor={0.1}
              />
              <LotFraming width={lot.width} length={lot.length} onFogRange={setFogRange} />
              <Preload all />
            </Canvas>
          </ErrorBoundary>

          {/* Items outside the lot (lot made smaller, or a design for a lot over 50 m) */}
          {!isPlacing && outside.length > 0 && (
            <div role="status" style={{ position: 'absolute', top: 56, left: '50%', transform: 'translateX(-50%)', zIndex: 12,
              width: phone ? 'calc(100% - 24px)' : 'auto', maxWidth: 560, boxSizing: 'border-box',
              display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 14,
              background: '#F7ECD2', border: '1px solid #D9A54A', boxShadow: '0 6px 20px rgba(0,0,0,0.12)' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: '#5E3C00', flex: '1 1 200px', minWidth: 0 }}>
                <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                {outside.length} item{outside.length > 1 ? 's are' : ' is'} outside your {lot.outline ? "yard's shape" : `${lot.width} × ${lot.length} m lot`}
              </span>
              <span style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button type="button" onClick={() => dispatch({ type: 'MOVE_ITEMS_INTO_LOT' })}
                  style={{ minHeight: 36, padding: '0 12px', borderRadius: 10, border: 'none', background: '#1F3D2C', color: '#FBF8F2', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                  Move inside
                </button>
                {(!lot.outline || outsideBox) && (
                  <button type="button" onClick={() => dispatch({ type: 'FIT_LOT_TO_ITEMS' })}
                    style={{ minHeight: 36, padding: '0 12px', borderRadius: 10, border: '1px solid #D9A54A', background: '#FBF8F2', color: '#5E3C00', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                    Enlarge lot
                  </button>
                )}
              </span>
            </div>
          )}

          {/* Lot size at a glance (opens the Lot drawer) + how grown the plants are shown */}
          {!isPlacing && (
            <div style={S.canvasTopLeft}>
              <button type="button" style={S.lotChip} onClick={() => toggleDrawer('lot')}
                aria-label={`Lot ${lot.width} by ${lot.length} metres. Change lot size`}>
                <Ruler size={14} /> Lot {lot.width} × {lot.length} m
              </button>
              <GrowthStagePicker value={state.growthStage} short={phone}
                onChange={(key) => dispatch({ type: 'SET_GROWTH_STAGE', payload: key })} />
            </div>
          )}

          {/* The selected item's details and Move / Turn / Remove, docked outside the plant (a sheet on phones;
              hidden there while a tool drawer is open) */}
          {!isPlacing && selectedItem && !(phone && openDrawer) && (
            <StudioItemPanel key={selectedItem.id} item={selectedItem} lot={lot} phone={phone} />
          )}

          {/* Placement controls overlay */}
          {isPlacing && !(trayOpen && state.placementMode === 'placing') && <PlacementControls />}

          {trayOpen && (
            <StudioItemTray category={openDrawer} onCategory={setOpenDrawer}
              onClose={() => setOpenDrawer(null)} onSeeAll={() => setFullLibrary(true)} />
          )}

          {/* Loading overlay */}
          {state.loading && (
            <div style={S.loadingOverlay}>
              <div style={S.spinner} />
              <p style={S.loadingText}>Creating your 3D garden...</p>
            </div>
          )}

          {/* FAB for Project Summary */}
          <div style={phone ? { ...S.fabWrap, bottom: trayOpen ? (isPlacing ? 74 : 204) : 12, right: 12 } : S.fabWrap}>
            <ProjectSummaryPanel onCheckout={guest ? () => onGate('checkout') : undefined} compact={phone}
              onOpenChange={setSummaryOpen} />
          </div>

          {/* Let AI design this yard: carries lot size + chosen plants to the AI Designer. On phones it steps aside
              while the summary is open (it sat on top of the Checkout button) */}
          {!isPlacing && !(phone && summaryOpen) && <StudioAITeaser guest={guest} onGate={onGate} />}

          {/* Signed in after starting as a guest: the draft was moved in */}
          {showImportBanner && (
            <div style={{ ...S.analysisBar, display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px' }}>
              <span style={{ fontSize: '0.9rem', color: '#16301F', fontWeight: 600 }}>
                We brought over the design you started. Click <b>Save</b> to keep it in your account.
              </span>
              <button onClick={() => setShowImportBanner(false)} aria-label="Dismiss"
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6B6155', padding: 0 }}>
                <X size={16} />
              </button>
            </div>
          )}

          {/* Object Transform (floating top-right) */}
          {/* <div style={S.transformWrap}>
            <ObjectTransformPanel />
          </div> */}

          {/* Error messages */}
          {state.error && (
            <div style={S.errorBar}>
              <AlertTriangle size={16} />
              <span>{state.error}</span>
              <button onClick={() => dispatch({ type: 'SET_ERROR', payload: '' })}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#7E2A1D', padding: 0 }}>
                <X size={16} />
              </button>
            </div>
          )}

          {/* Analysis feedback */}
          {analysisResult && (
            <div style={S.analysisBar}>
              <p style={S.analysisTitle}>
                <svg style={{ width: 20, height: 20, marginRight: 8, color: '#2A4F3A' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                </svg>
                Terrain Analysis Complete
              </p>
              <p style={S.analysisBody}>Added <strong>{analysisResult.added}</strong> matching plants from inventory.</p>
              {analysisResult.ignored > 0 && (
                <p style={S.analysisWarn}>Ignored {analysisResult.ignored} unrecognized items.</p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Keyframe animation for spinner */}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}