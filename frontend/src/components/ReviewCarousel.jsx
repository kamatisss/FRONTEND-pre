import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getReviewHighlights, getTrackRecord } from '../services/api';

/*
 * Landing page "what homeowners say": real reviews from signed-off projects and delivered orders
 * (GET /api/review-highlights/) and the live track record (GET /portfolio/track-record/).
 * Hidden entirely when there are no reviews.
 *
 * Less chrome, more quotes: the garden-work rating and the number of gardens built are set large,
 * one review is set as a pull quote (the visitor steps through the rest, nothing auto-advances),
 * and three more sit underneath. The full rating breakdown is one click away. Garden projects come
 * before product orders, featured reviews first.
 */

// Service types read as the work that was done
function projectLabel(label = '') {
  if (/softscape|planting/i.test(label)) return 'Planting project';
  if (/hardscap/i.test(label)) return 'Hardscaping project';
  if (/mainten/i.test(label)) return 'Garden maintenance';
  if (/consult/i.test(label)) return 'Consultation & site visit';
  return label;
}
// The town only: some entries carry a landmark after a "·"
const townOf = (city = '') => city.split('·')[0].trim();
const monthYear = (d) => (d ? new Date(d).toLocaleDateString('en-PH', { month: 'short', year: 'numeric' }) : '');

function whatAndWhere(review) {
  const ctx = review.context || {};
  const what = ctx.kind === 'project' ? projectLabel(ctx.label) : `Ordered: ${ctx.label}`;
  const town = townOf(ctx.city);
  return town ? `${what}, ${town}` : what;
}

const STAR = 'M12 2.6l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.4l-5.9 3.3 1.3-6.6L2.5 9.5l6.6-.8z';
function Stars({ value, size = 14 }) {
  const row = (cls) => (
    <span className={cls}>{[0, 1, 2, 3, 4].map(i => (
      <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} /></svg>
    ))}</span>
  );
  return (
    <span className="cs-stars" role="img" aria-label={`${value} out of 5 stars`} style={{ '--pct': `${(value / 5) * 100}%` }}>
      {row('base')}{row('fill')}
    </span>
  );
}

function Breakdown({ label, data }) {
  if (!data?.count) return null;
  const max = Math.max(...Object.values(data.distribution), 1);
  return (
    <div className="cs-bd">
      <p className="cs-bd-head">{label}: {data.average} from {data.count.toLocaleString()} reviews</p>
      {Object.entries(data.distribution).sort((a, b) => b[0] - a[0]).map(([star, count]) => (
        <div key={star} className="cs-bd-row">
          <span>{star} star{star === '1' ? '' : 's'}</span>
          <span className="cs-bd-bar" aria-hidden="true"><i style={{ width: `${(count / max) * 100}%` }} /></span>
          <span className="cs-bd-n">{count.toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
}

const CSS = `
  .cs { background: var(--gs-sand-deep); padding: clamp(80px, 11vw, 144px) 0; }
  .cs-top { display: grid; grid-template-columns: minmax(0, 4fr) minmax(0, 8fr); gap: 48px clamp(48px, 7vw, 112px); align-items: start; }
  .cs-vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

  .cs-avg { margin: 0; font-family: var(--gs-font-display); font-weight: 320; font-size: clamp(88px, 11vw, 144px); line-height: 0.85;
    letter-spacing: -0.03em; color: var(--gs-forest); font-variant-numeric: lining-nums; font-variation-settings: 'opsz' 144, 'SOFT' 30; }
  .cs-stars { position: relative; display: inline-block; line-height: 0; vertical-align: middle; }
  .cs-stars > span { display: inline-flex; gap: 2px; }
  .cs-stars svg { fill: currentColor; flex-shrink: 0; }
  .cs-stars .base { color: var(--gs-line); }
  .cs-stars .fill { position: absolute; inset: 0 auto 0 0; width: var(--pct); overflow: hidden; color: var(--gs-clay); }
  .cs-avg-stars { margin-top: 18px; }
  .cs-avg-of { margin: 10px 0 0; font-size: var(--gs-text-sm); color: var(--gs-ink-muted); }
  .cs-built { margin-top: 32px; padding-top: 24px; border-top: 1px solid var(--gs-line); }
  .cs-built b { display: block; font-family: var(--gs-font-display); font-weight: 350; font-size: clamp(40px, 4.5vw, 56px); line-height: 1;
    color: var(--gs-forest); font-variant-numeric: lining-nums tabular-nums; letter-spacing: -0.02em; }
  .cs-built span { display: block; margin-top: 8px; font-size: var(--gs-text-sm); color: var(--gs-ink-muted); }
  .cs-other { margin: 24px 0 0; font-size: var(--gs-text-xs); color: var(--gs-ink-muted); line-height: 1.6; }
  .cs-links { display: flex; flex-wrap: wrap; gap: 10px 24px; margin-top: 20px; font-size: var(--gs-text-sm); }
  .cs-links .gs-textlink { color: var(--gs-ink); }

  .cs-details { margin-top: 20px; font-size: var(--gs-text-sm); }
  .cs-details summary { cursor: pointer; color: var(--gs-ink); width: fit-content; text-decoration: underline; text-underline-offset: 4px;
    text-decoration-color: var(--gs-line); list-style: none; }
  .cs-details summary::-webkit-details-marker { display: none; }
  .cs-bd { margin-top: 16px; }
  .cs-bd-head { margin: 0 0 8px; font-size: var(--gs-text-xs); color: var(--gs-ink); }
  .cs-bd-row { display: grid; grid-template-columns: 52px 1fr 40px; align-items: center; gap: 10px; font-size: var(--gs-text-xs); color: var(--gs-ink-muted); padding: 2px 0; }
  .cs-bd-bar { height: 4px; border-radius: 2px; background: var(--gs-line); overflow: hidden; }
  .cs-bd-bar i { display: block; height: 100%; background: var(--gs-forest); }
  .cs-bd-n { text-align: right; font-variant-numeric: tabular-nums; }

  /* The pull quote */
  .cs-quote { margin: 0; }
  .cs-quote blockquote { margin: 0; font-family: var(--gs-font-display); font-weight: 350; font-size: clamp(28px, 3.4vw, 44px); line-height: 1.18;
    letter-spacing: -0.012em; color: var(--gs-ink); font-variation-settings: 'opsz' 96, 'SOFT' 50; text-wrap: pretty; max-width: 26ch;
    padding-left: 0.3em; text-indent: -0.3em; }  /* the opening mark hangs; every line starts on one edge */
  .cs-quote-body { animation: cs-swap 240ms var(--gs-ease-out); }
  @keyframes cs-swap { from { opacity: 0; transform: translateY(4px); } }
  @keyframes cs-fade { from { opacity: 0; } }
  .cs-who { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; margin-top: 28px; }
  .cs-who-name { font-size: var(--gs-text-base); font-weight: 500; color: var(--gs-ink); }
  .cs-who-ctx { width: 100%; font-size: var(--gs-text-sm); color: var(--gs-ink-muted); }
  .cs-reply { margin: 20px 0 0; max-width: 56ch; padding-left: 14px; border-left: 2px solid var(--gs-line); font-size: var(--gs-text-sm); line-height: 1.6; color: var(--gs-ink-muted); }
  .cs-step { display: flex; align-items: center; gap: 16px; margin-top: 32px; font-size: var(--gs-text-sm); color: var(--gs-ink-muted); font-variant-numeric: tabular-nums; }

  /* Three more voices */
  .cs-more { list-style: none; margin: clamp(56px, 8vw, 96px) 0 0; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px clamp(24px, 4vw, 56px); }
  .cs-more li { border-top: 1px solid var(--gs-line); padding-top: 20px; display: flex; flex-direction: column; }
  .cs-more p.q { margin: 12px 0 16px; font-size: var(--gs-text-base); line-height: 1.55; color: var(--gs-ink); }
  .cs-more .who { margin-top: auto; font-size: var(--gs-text-sm); color: var(--gs-ink); font-weight: 500; }
  .cs-more .ctx { font-size: var(--gs-text-xs); color: var(--gs-ink-muted); margin-top: 2px; }

  @media (max-width: 900px) {
    .cs-top { grid-template-columns: 1fr; }
    .cs-more { grid-template-columns: 1fr; }
  }
  @media (prefers-reduced-motion: reduce) { .cs-quote-body { animation: cs-fade 200ms ease; } }
`;

export default function ReviewCarousel({ hasProjects = false }) {
  const [data, setData] = useState(null);
  const [stats, setStats] = useState(null);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    getReviewHighlights('all').then(setData).catch(() => setData({ summary: null, results: [] }));
    getTrackRecord().then(d => setStats(d.stats)).catch(() => {});
  }, []);

  // Garden projects first, then featured, then the fuller reviews
  const pool = useMemo(() => (data?.results || [])
    .filter(r => r.comment?.trim())
    .slice()
    .sort((a, b) => (Number(b.source === 'service') - Number(a.source === 'service'))
      || (Number(b.is_featured) - Number(a.is_featured))
      || (b.rating - a.rating)
      || (b.comment.length - a.comment.length)), [data]);

  if (!pool.length) return null;
  const service = data.summary?.service;
  const product = data.summary?.product;
  const lead = service?.count ? service : product;
  const big = pool[idx % pool.length];
  const more = [1, 2, 3].map(k => pool[(idx + k) % pool.length]).filter((r, k, list) => r !== big && list.indexOf(r) === k);

  return (
    <section className="cs" aria-labelledby="cs-title">
      <style>{CSS}</style>
      <div className="gs-wrap">
        <h2 id="cs-title" className="cs-vh">What homeowners say</h2>
        <div className="cs-top">
          <div>
            {lead && (
              <>
                <p className="cs-avg">{lead.average}</p>
                <div className="cs-avg-stars"><Stars value={lead.average} size={20} /></div>
                <p className="cs-avg-of">
                  from {lead.count.toLocaleString()} reviews of {lead === service ? 'our garden work' : 'our plants and products'}
                </p>
              </>
            )}
            {stats?.projects_completed > 0 && (
              <p className="cs-built">
                <b>{stats.projects_completed.toLocaleString()}</b>
                <span>projects completed by our crew</span>
              </p>
            )}
            {lead === service && product?.count > 0 && (
              <p className="cs-other">Plants and products: {product.average} from {product.count.toLocaleString()} reviews.</p>
            )}
            {(service?.count > 0 || product?.count > 0) && (
              <details className="cs-details">
                <summary>See the rating breakdown</summary>
                <Breakdown label="Garden work" data={service} />
                <Breakdown label="Plants and products" data={product} />
              </details>
            )}
            <div className="cs-links">
              <Link to="/track-record" className="gs-textlink">Our track record</Link>
              {hasProjects && <Link to="/projects" className="gs-textlink">See finished gardens</Link>}
            </div>
          </div>

          <div>
            <figure className="cs-quote">
              <div key={big.id} className="cs-quote-body" aria-live="polite">
                <blockquote>“{big.comment.trim()}”</blockquote>
                <figcaption className="cs-who">
                  <Stars value={big.rating} size={14} />
                  <span className="cs-who-name">{big.name}</span>
                  <span className="cs-who-ctx">{whatAndWhere(big)}{big.date ? `, ${monthYear(big.date)}` : ''}</span>
                </figcaption>
                {big.reply && <p className="cs-reply">Our reply: {big.reply}</p>}
              </div>
            </figure>
            {pool.length > 1 && (
              <div className="cs-step">
                <button type="button" className="gs-btn gs-btn-ghost gs-btn-sm" onClick={() => setIdx(i => (i + 1) % pool.length)}>
                  Next review
                </button>
                <span aria-hidden="true">{(idx % pool.length) + 1} of {pool.length}</span>
              </div>
            )}
          </div>
        </div>

        {more.length > 0 && (
          <ul className="cs-more" aria-label="More reviews">
            {more.map(r => (
              <li key={r.id}>
                <Stars value={r.rating} size={13} />
                <p className="q">“{r.comment.trim()}”</p>
                <span className="who">{r.name}</span>
                <span className="ctx">{whatAndWhere(r)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
