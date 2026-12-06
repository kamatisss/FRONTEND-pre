import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getProjectShowcase } from '../services/api';
import { prefetchStudio } from '../services/prefetch';
import { CompareSlider } from './ProjectHub';

/* Landing page proof: real finished projects, Before ↔ After and 3D design ↔ Built.
   Only real, published, customer-approved photos (the API applies the same privacy rules
   as the project page). Renders nothing until such a project exists.
   A dark forest band, so the photographs carry the colour: the slider is wide on the right,
   the project's story and the project switcher sit in a narrow column on the left. */

const MODES = {
  design: { label: '3D design and built', left: 'render_url', leftLabel: '3D design', note: 'The design the homeowner approved in our 3D Studio, and the garden we built from it.' },
  before: { label: 'Before and after', left: 'before_url', leftLabel: 'Before', note: 'The same yard, before our crew started and after they finished.' },
};

const CSS = `
  .ps { background: var(--gs-forest-deep); color: var(--gs-sand); padding: clamp(80px, 11vw, 144px) 0; }
  .ps-grid { display: grid; grid-template-columns: minmax(0, 4fr) minmax(0, 8fr); gap: 40px clamp(40px, 6vw, 96px); align-items: start; }
  .ps h2 { margin: 0; font-family: var(--gs-font-display); font-weight: 380; font-size: var(--gs-text-h2); line-height: 1.08;
    letter-spacing: -0.015em; font-variation-settings: 'opsz' 96, 'SOFT' 30; text-wrap: balance; max-width: 14ch; }
  .ps-list { list-style: none; margin: clamp(28px, 4vw, 40px) 0 0; padding: 0; border-bottom: 1px solid rgba(245,239,227,0.16); }
  .ps-list li { border-top: 1px solid rgba(245,239,227,0.16); }
  .ps-list button { width: 100%; padding: 16px 0; background: none; border: none; color: var(--gs-sage); font: inherit; text-align: left; cursor: pointer;
    transition: color var(--gs-dur-ui) ease; }
  .ps-list button[aria-pressed="true"] { color: var(--gs-sand); }
  .ps-list .t { display: block; font-family: var(--gs-font-display); font-size: 21px; font-weight: 400; line-height: 1.25; }
  .ps-list .s { display: block; margin-top: 2px; font-size: var(--gs-text-xs); }
  @media (hover: hover) and (pointer: fine) { .ps-list button:hover { color: var(--gs-sand); } }
  .ps-facts { margin: 20px 0 0; font-size: var(--gs-text-sm); line-height: 1.6; color: var(--gs-sage); }
  .ps-facts b { display: block; color: var(--gs-sand); font-weight: 500; }
  .ps-links { display: flex; flex-wrap: wrap; gap: 10px 24px; margin-top: 20px; font-size: var(--gs-text-sm); }
  .ps-links a { color: var(--gs-sand); text-decoration-color: rgba(245,239,227,0.35); }
  .ps-modes { display: inline-grid; grid-auto-flow: column; gap: 3px; padding: 3px; margin-bottom: 14px; border: 1px solid rgba(245,239,227,0.24); border-radius: var(--gs-radius); }
  .ps-modes button { min-height: 36px; padding: 0 14px; border: none; border-radius: 4px; background: transparent; color: var(--gs-sage); font: inherit; font-size: 14px; cursor: pointer;
    transition: background-color var(--gs-dur-ui) ease, color var(--gs-dur-ui) ease, transform var(--gs-dur-press) var(--gs-ease-out); }
  .ps-modes button:active { transform: scale(0.97); }
  .ps-modes button[aria-pressed="true"] { background: var(--gs-sand); color: var(--gs-forest-deep); }
  .ps-note { margin: 12px 0 0; font-size: var(--gs-text-xs); color: var(--gs-sage); }
  .ps-slider > div { border-radius: var(--gs-radius-lg) !important; }
  @media (max-width: 900px) {
    .ps-grid { grid-template-columns: 1fr; }
  }
`;

export default function ProofShowcase() {
  const [projects, setProjects] = useState([]);
  const [idx, setIdx] = useState(0);
  const [mode, setMode] = useState(null);

  useEffect(() => {
    getProjectShowcase(3).then(setProjects).catch(() => {});
  }, []);

  if (!projects.length) return null;
  const p = projects[Math.min(idx, projects.length - 1)];
  const available = Object.keys(MODES).filter(k => p[MODES[k].left]);
  // Prefer the design comparison: it shows what makes us different
  const current = available.includes(mode) ? mode : (available.includes('design') ? 'design' : available[0]);
  const m = MODES[current];

  return (
    <section id="results" className="ps gs-on-dark" aria-labelledby="ps-title">
      <style>{CSS}</style>
      <div className="gs-wrap ps-grid">
        <div className="ps-copy">
          <h2 id="ps-title">Designed in 3D. Built by our crew.</h2>
          {projects.length > 1 && (
            <ul className="ps-list" aria-label="Finished projects">
              {projects.map((proj, i) => (
                <li key={proj.slug}>
                  <button type="button" onClick={() => setIdx(i)} aria-pressed={i === idx}>
                    <span className="t">{proj.title}</span>
                    <span className="s">{proj.service_type}{proj.city ? `, ${proj.city}` : ''}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="ps-facts">
            {projects.length === 1 && <b>{p.title}</b>}
            {[p.service_type, p.city, p.duration_days ? `built in ${p.duration_days} day${p.duration_days > 1 ? 's' : ''}` : null].filter(Boolean).join(', ')}
          </p>
          <div className="ps-links">
            <Link to={`/projects/${p.slug}`} className="gs-textlink">See the full project</Link>
            <Link to="/try-studio" className="gs-textlink" onPointerEnter={prefetchStudio} onFocus={prefetchStudio}>Design yours in 3D</Link>
          </div>
        </div>

        <div>
          {available.length > 1 && (
            <div className="ps-modes" role="group" aria-label="What to compare">
              {available.map(k => (
                <button key={k} type="button" onClick={() => setMode(k)} aria-pressed={current === k}>{MODES[k].label}</button>
              ))}
            </div>
          )}
          <div className="ps-slider">
            <CompareSlider key={`${p.slug}-${current}`} leftUrl={p[m.left]} rightUrl={p.after_url} leftLabel={m.leftLabel} rightLabel="Built" />
          </div>
          <p className="ps-note">{m.note} Drag the line to compare.</p>
        </div>
      </div>
    </section>
  );
}
