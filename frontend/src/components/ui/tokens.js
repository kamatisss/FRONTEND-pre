// Design tokens for inline-styled screens. The values live in one place, index.css
// (@theme static); these are references to the same CSS variables, so a screen styled
// with `ui.*` and one styled with Tailwind classes (bg-surface, text-ink-muted …) match.
// Use them only inside style objects and CSS strings: a var() can't be given to three.js,
// to <canvas>, or have an alpha suffix appended. For those, use `hex` below.

const v = (name) => `var(--${name})`;

export const ui = {
  // surfaces
  canvas: v('color-canvas'), surface: v('color-surface'), sunken: v('color-sunken'), overlay: v('color-overlay'),
  line: v('color-line'), line2: v('color-line-2'), lineInput: v('color-line-input'),
  // text
  ink: v('color-ink'), ink2: v('color-ink-2'), inkMuted: v('color-ink-muted'), inkSubtle: v('color-ink-subtle'), inkIcon: v('color-ink-icon'),
  // accent: primary action, active and selected states only
  accent: v('color-accent'), accentHover: v('color-accent-hover'), accentStrong: v('color-accent-strong'),
  accentSubtle: v('color-accent-subtle'), onAccent: v('color-on-accent'),
  focus: v('color-focus'), focusOnDark: v('color-focus-on-dark'),
  // status
  danger: v('color-danger'), dangerBg: v('color-danger-bg'), dangerBorder: v('color-danger-border'),
  warning: v('color-warning'), warningBg: v('color-warning-bg'), warningBorder: v('color-warning-border'),
  success: v('color-success'), successBg: v('color-success-bg'), successBorder: v('color-success-border'),
  info: v('color-info'), infoBg: v('color-info-bg'), infoBorder: v('color-info-border'),
  // type
  fontUi: v('font-ui'), fontDisplay: v('font-display'),
  text: { caption: v('text-caption'), uiSm: v('text-ui-sm'), ui: v('text-ui'), body: v('text-body'), bodyLg: v('text-body-lg'),
    titleSm: v('text-title-sm'), title: v('text-title'), page: v('text-page') },
  // shape and depth
  radius: { chip: v('radius-chip'), control: v('radius-control'), card: v('radius-card'), panel: v('radius-panel') },
  shadow: { raised: v('shadow-raised'), float: v('shadow-float'), overlay: v('shadow-overlay') },
  // motion
  ease: v('ease-ui'), easeInOut: v('ease-ui-in-out'),
  duration: { press: v('duration-press'), ui: v('duration-ui'), overlay: v('duration-overlay') },
  size: { control: v('size-control'), controlSm: v('size-control-sm') },
};

// The same palette as literal hex, for places a CSS variable can't go (three.js materials,
// canvas drawing, `${hex.forest}33` alpha suffixes, the PWA manifest). Keep in step with index.css.
export const hex = {
  paper: '#FBF8F2', sand: '#F5EFE3', sand2: '#EFE8DA', line: '#E3D9C6', line2: '#D8CCB6', lineInput: '#8A7F6E',
  ink: '#1E1A16', inkMuted: '#5E554A', inkSubtle: '#6B6155', inkIcon: '#857B6E',
  forest: '#1F3D2C', forestHover: '#2A4F3A', forestDeep: '#16301F', sage: '#A8B5A0', sageWash: '#ECEEE4',
  clay: '#B4532A', clayInk: '#9C4422', claySoft: '#E39B73', danger: '#9C3424', warning: '#7A4E00', info: '#2C5470',
};

/* ─── Older names, kept so existing screens keep working; their values now come from the
   tokens above (literal hex, because some callers add alpha suffixes like `${color.brand}20`). ─── */

export const color = {
  brand: '#1F3D2C',
  brandDark: '#16301F',
  brandDeep: '#16301F',
  brandSurface: '#ECEEE4',
  brandBorder: '#C9D0BE',
  ink: '#1E1A16',
  text: '#3A332C',
  muted: '#5E554A',
  subtle: '#6B6155',
  border: '#E3D9C6',
  divider: '#EFE8DA',
  bg: '#F5EFE3',
  white: '#FBF8F2',
  warning: '#7A4E00',
  danger: '#9C3424',
};

export const font = "'Instrument Sans', 'Instrument Sans Fallback', system-ui, sans-serif";

export const heroGradient = '#1F3D2C';
export const heroShadow = '0 1px 2px rgba(30,26,22,0.06), 0 8px 24px -12px rgba(30,26,22,0.18)';

export const radius = { hero: 14, card: 10, control: 6, button: 6 };

// Form controls: the same look as .ui-label / .ui-input in index.css
export const labelStyle = {
  display: 'block',
  fontSize: '0.875rem',
  fontWeight: 600,
  color: color.ink,
  marginBottom: '6px',
};

export const inputStyle = {
  width: '100%',
  minHeight: 44,
  padding: '10px 12px',
  borderRadius: `${radius.control}px`,
  border: '1px solid #8A7F6E',
  background: color.white,
  color: color.ink,
  fontSize: '0.9375rem',
  fontWeight: 400,
  outline: 'none',
  boxSizing: 'border-box',
  transition: 'border-color 0.2s, box-shadow 0.2s',
};

export const cardStyle = {
  background: color.white,
  border: `1px solid ${color.border}`,
  borderRadius: `${radius.card}px`,
};
