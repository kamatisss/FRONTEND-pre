import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

/*
 * The owner's headline numbers for the chosen range (GET /api/analytics/income/, analytics.py), 
 * plain card with the change against the previous period of the same length. Up / down is shown with an arrow and
 * a sign, not colour alone; "Owed to you" has no change (it's a balance right now, not a flow).
 * Phones: the cards scroll sideways, two at a time.
 */
const compact = (n) => {
  const v = Number(n || 0), a = Math.abs(v);
  if (a >= 1e6) return `₱${(v / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e5) return `₱${Math.round(v / 1e3)}K`;
  return `₱${v.toLocaleString('en-PH', { maximumFractionDigits: 0 })}`;
};

function Change({ pct, label }) {
  if (pct == null) return <span className="text-xs text-ink-muted">No earlier period to compare</span>;
  const up = pct > 0, flat = pct === 0;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-1.5 flex-wrap">
      <span className={`inline-flex items-center gap-0.5 h-6 px-2 rounded-full text-xs font-bold ${flat ? 'bg-sunken text-ink-muted' : up ? 'bg-success-bg text-success' : 'bg-danger-bg text-danger'}`}>
        <Icon size={13} aria-hidden="true" />{up ? '+' : ''}{pct}%
      </span>
      <span className="text-caption text-ink-muted">{label}</span>
    </span>
  );
}

export default function KpiCards({ data, rangeLabel }) {
  const vs = `vs previous ${rangeLabel}`;
  const cards = data ? [
    { key: 'collected', label: 'Money collected', value: compact(data.collected?.total), pct: data.collected?.total_change_pct,
      note: 'Landscape and shop, after refunds', tint: 'bg-surface border-line' },
    { key: 'landscape', label: 'Landscape earned', value: compact(data.landscape?.earned), pct: data.landscape?.earned_change_pct,
      note: `${(data.landscape?.earned_count ?? 0).toLocaleString('en-PH')} jobs signed off`, tint: 'bg-surface border-line' },
    { key: 'shop', label: 'Shop sales', value: compact(data.ecommerce?.earned), pct: data.ecommerce?.earned_change_pct,
      note: `${(data.ecommerce?.earned_count ?? 0).toLocaleString('en-PH')} orders`, tint: 'bg-surface border-line' },
    { key: 'requests', label: 'New booking requests', value: (data.demand?.requests ?? 0).toLocaleString('en-PH'),
      pct: data.demand?.requests_change_pct, note: `${(data.demand?.orders ?? 0).toLocaleString('en-PH')} shop orders placed`, tint: 'bg-surface border-line' },
    { key: 'owed', label: 'Owed to you', value: compact(data.owed?.finished), pct: null,
      note: `${data.owed?.finished_count ?? 0} finished jobs not fully paid`, tint: 'bg-surface border-line' },
  ] : [];
  return (
    <div className="-mx-4 px-4 md:mx-0 md:px-0 flex md:grid md:grid-cols-3 xl:grid-cols-5 gap-3 overflow-x-auto md:overflow-visible snap-x snap-mandatory pb-1 md:pb-0 ui-scroll-x" tabIndex={0}
      role="list" aria-label="Key numbers">
      {(data ? cards : Array.from({ length: 5 }, (_, i) => ({ key: i }))).map((c) => (
        <div key={c.key} role="listitem"
          className={`snap-start shrink-0 w-[46%] md:w-auto rounded-card border p-4 ${c.tint || 'bg-canvas border-line animate-pulse min-h-[118px]'}`}>
          {c.label && (
            <>
              <p className="m-0 text-[13px] font-semibold text-ink-muted">{c.label}</p>
              <p className="m-0 mt-1.5 text-2xl md:text-[26px] font-bold text-ink tracking-tight tabular-nums">{c.value}</p>
              {c.pct !== null && <div className="mt-2"><Change pct={c.pct} label={vs} /></div>}
              <p className="m-0 mt-1.5 text-xs text-ink-muted">{c.note}</p>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
