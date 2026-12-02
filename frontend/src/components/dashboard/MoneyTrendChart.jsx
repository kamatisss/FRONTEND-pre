import { useEffect, useRef, useState } from 'react';
import { BarChart3, Table2 } from 'lucide-react';

/*
 * Money collected per week (30 / 90 days) or month (12 months, all time): landscape and shop, two lines on one
 * peso axis (analytics.py `trend`: landscape_collected / ecommerce_collected, the Reports "Money in" rules).
 * The series keep the colours they have everywhere else (IncomeAnalytics: landscape blue, e-commerce orange;
 * validated for colour-blind separation). Identity never rests on colour alone: a legend, and each line named at
 * its end. Hover or tab across: a crosshair and the period's two amounts. The period still running (partial) is
 * drawn dashed and marked "so far", so a short week doesn't read as a slump. "Table" shows the same numbers.
 */
const SERIES = [
  { key: 'landscape_collected', label: 'Landscape', color: '#2a78d6' },
  { key: 'ecommerce_collected', label: 'Shop', color: '#eb6834' },
];
const H = 240, PAD = { top: 16, right: 84, bottom: 30, left: 56 };

const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH', { maximumFractionDigits: 0 })}`;
const short = (n) => {
  const a = Math.abs(n);
  if (a >= 1e6) return `₱${+(n / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `₱${Math.round(n / 1e3)}K`;
  return `₱${Math.round(n)}`;
};
const day = (iso, opts) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-PH', opts);
const tickLabel = (b, granularity) => (granularity === 'month' ? day(b.period, { month: 'short' }) : day(b.from, { month: 'short', day: 'numeric' }));
const spanLabel = (b, granularity) => (granularity === 'month'
  ? day(b.period, { month: 'long', year: 'numeric' })
  : `${day(b.from, { month: 'short', day: 'numeric' })} – ${day(b.to, { month: 'short', day: 'numeric' })}`) + (b.partial ? ' (so far)' : '');

// A round top for the axis and four even steps
function niceMax(v) {
  if (v <= 0) return 1000;
  const mag = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= v) || 10 * mag;
}

export default function MoneyTrendChart({ trend, granularity, loading }) {
  const wrap = useRef(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState(null);   // bucket index
  const [asTable, setAsTable] = useState(false);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const rows = trend || [];
  const n = rows.length;
  const top = niceMax(Math.max(0, ...rows.flatMap((b) => SERIES.map((s) => b[s.key] || 0))));
  const plotW = width - PAD.left - PAD.right, plotH = H - PAD.top - PAD.bottom;
  const x = (i) => PAD.left + (n > 1 ? (plotW * i) / (n - 1) : plotW / 2);
  const y = (v) => PAD.top + plotH - (plotH * (v || 0)) / top;
  const lastFull = rows.length && rows[n - 1].partial ? n - 2 : n - 1;   // the solid line ends here
  const path = (key, from, to) => rows.slice(from, to + 1).map((b, k) => `${k ? 'L' : 'M'}${x(from + k).toFixed(1)},${y(b[key]).toFixed(1)}`).join(' ');
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 70))));   // x labels that fit
  const pick = (clientX) => {
    const r = wrap.current?.getBoundingClientRect();
    if (!r || !n) return;
    const i = Math.round(((clientX - r.left - PAD.left) / plotW) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  };
  const hb = hover != null ? rows[hover] : null;

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 md:p-5" aria-labelledby="trend-title">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 id="trend-title" className="m-0 text-base font-bold text-slate-900 flex-1 min-w-[10rem]">Money collected</h2>
        <ul className="m-0 p-0 list-none flex items-center gap-3 text-xs font-semibold text-slate-600" aria-label="Legend">
          {SERIES.map((s) => (
            <li key={s.key} className="inline-flex items-center gap-1.5"><span className="w-3 h-[3px] rounded-full" style={{ background: s.color }} />{s.label}</li>
          ))}
        </ul>
        <button type="button" onClick={() => setAsTable((v) => !v)} aria-pressed={asTable}
          className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 cursor-pointer inline-flex items-center gap-1.5 hover:border-slate-300">
          {asTable ? <><BarChart3 size={14} /> Chart</> : <><Table2 size={14} /> Table</>}
        </button>
      </div>
      <p className="m-0 mt-0.5 text-xs text-slate-500">Per {granularity === 'month' ? 'month' : 'week'}, after refunds. Same figures as Reports.</p>

      <div ref={wrap} className="relative mt-3">
        {loading && !n ? (
          <div className="h-[240px] rounded-xl bg-slate-50 animate-pulse" />
        ) : !n ? (
          <p className="m-0 h-[120px] flex items-center justify-center text-sm text-slate-500">No payments in this period yet.</p>
        ) : asTable ? (
          <div className="overflow-x-auto max-h-[260px]">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-2 pr-3 font-bold">{granularity === 'month' ? 'Month' : 'Week'}</th>
                {SERIES.map((s) => <th key={s.key} className="py-2 pr-3 font-bold text-right">{s.label}</th>)}
                <th className="py-2 font-bold text-right">Total</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((b) => (
                  <tr key={b.period}>
                    <td className="py-1.5 pr-3 text-slate-700 whitespace-nowrap">{spanLabel(b, granularity)}</td>
                    {SERIES.map((s) => <td key={s.key} className="py-1.5 pr-3 text-right tabular-nums">{peso(b[s.key])}</td>)}
                    <td className="py-1.5 text-right font-semibold tabular-nums">{peso((b.landscape_collected || 0) + (b.ecommerce_collected || 0))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <>
            <svg width={width} height={H} role="img" className="block touch-pan-y"
              aria-label={`Money collected per ${granularity}: landscape and shop. Use the Table button for the figures.`}
              onPointerMove={(e) => pick(e.clientX)} onPointerDown={(e) => pick(e.clientX)} onPointerLeave={() => setHover(null)}
              tabIndex={0} onKeyDown={(e) => {
                if (e.key === 'ArrowRight') setHover((h) => Math.min(n - 1, (h ?? -1) + 1));
                if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? n) - 1));
                if (e.key === 'Escape') setHover(null);
              }}
              onBlur={() => setHover(null)}>
              {/* Recessive grid and one peso axis */}
              {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                <g key={f}>
                  <line x1={PAD.left} x2={width - PAD.right} y1={y(top * f)} y2={y(top * f)} stroke={f ? '#eef2f6' : '#cbd5e1'} strokeWidth="1" />
                  <text x={PAD.left - 8} y={y(top * f) + 4} textAnchor="end" fontSize="11" fill="#64748b">{short(top * f)}</text>
                </g>
              ))}
              {rows.map((b, i) => (i % every === 0 || i === n - 1) && (
                <text key={b.period} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill={i === hover ? '#0f172a' : '#64748b'}
                  fontWeight={i === hover ? 700 : 400}>{tickLabel(b, granularity)}</text>
              ))}
              {hb && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} stroke="#94a3b8" strokeWidth="1" strokeDasharray="3 3" />}
              {SERIES.map((s) => (
                <g key={s.key}>
                  {lastFull >= 0 && <path d={path(s.key, 0, lastFull)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
                  {lastFull < n - 1 && n > 1 && (
                    <path d={path(s.key, Math.max(0, lastFull), n - 1)} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray="4 4" strokeLinecap="round" />
                  )}
                  {hb && <circle cx={x(hover)} cy={y(hb[s.key])} r="5" fill={s.color} stroke="#fff" strokeWidth="2" />}
                </g>
              ))}
              {/* Each line named at its end (the labels move apart if the lines end close together) */}
              {(() => {
                const ends = SERIES.map((s) => ({ ...s, ly: y(rows[n - 1][s.key]) })).sort((a, b) => a.ly - b.ly);
                if (ends.length === 2 && ends[1].ly - ends[0].ly < 16) { const mid = (ends[0].ly + ends[1].ly) / 2; ends[0].ly = mid - 9; ends[1].ly = mid + 9; }
                return ends.map((s) => (
                  <text key={s.key} x={x(n - 1) + 8} y={s.ly + 4} fontSize="11.5" fontWeight="600" fill="#334155">{s.label}</text>
                ));
              })()}
            </svg>
            {hb && (
              <div role="status" className="pointer-events-none absolute top-1 z-10 bg-white border border-slate-200 shadow-lg rounded-xl px-3 py-2 text-xs min-w-[11rem]"
                style={{ left: Math.min(Math.max(0, x(hover) - 90), width - 190) }}>
                <p className="m-0 font-bold text-slate-900">{spanLabel(hb, granularity)}</p>
                {SERIES.map((s) => (
                  <p key={s.key} className="m-0 mt-1 flex items-center gap-2 text-slate-600">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: s.color }} />
                    <span className="flex-1">{s.label}</span><b className="text-slate-900 tabular-nums">{peso(hb[s.key])}</b>
                  </p>
                ))}
                <p className="m-0 mt-1 pt-1 border-t border-slate-100 flex justify-between text-slate-600">
                  Total <b className="text-slate-900 tabular-nums">{peso((hb.landscape_collected || 0) + (hb.ecommerce_collected || 0))}</b>
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
