import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight, ShoppingBag, Wallet, CalendarCheck, CheckCircle2, RotateCcw, Users,
  Package, PenTool, Receipt, ClipboardCheck, Banknote, HardHat, Clock, AlertTriangle,
} from 'lucide-react';
import api from '../services/api';

/*
 * Today + Needs attention — the top of both the owner's Business overview and the office's Overview,
 * from one source (GET /api/admin/overview/, BACKEND overview.py) so "3 to pack" means the same 3
 * everywhere. Refreshed every minute while visible, and whenever `reloadKey` changes (Refresh button).
 */
const TONE = {
  red: 'bg-danger-bg text-danger',
  violet: 'bg-info-bg text-info',
  amber: 'bg-warning-bg text-warning',
  blue: 'bg-info-bg text-info',
};
const ICON = {
  needs_refund: RotateCcw, review: ClipboardCheck, delayed_projects: AlertTriangle, awaiting: CalendarCheck, dispatch: HardHat,
  to_pack: Package, designs: PenTool, low_stock: Package, unpaid: Receipt, cash: Banknote, open_shifts: Clock,
};
const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH', { maximumFractionDigits: 0 })}`;

function Tile({ icon, label, value, sub }) {
  const Icon = icon;
  return (
    <div className="bg-surface border border-line rounded-card p-3.5 md:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="m-0 text-caption md:text-xs font-bold text-ink-muted">{label}</p>
        <span className="w-8 h-8 md:w-9 md:h-9 rounded-card bg-sage-wash text-accent hidden sm:flex items-center justify-center shrink-0"><Icon size={17} /></span>
      </div>
      <p className="m-0 mt-1.5 text-2xl md:text-3xl font-bold text-ink tabular-nums">{value}</p>
      {sub && <p className="m-0 mt-0.5 text-xs md:text-sm text-ink-muted leading-snug">{sub}</p>}
    </div>
  );
}

// compact (the owner's Business overview, under its key numbers): one card — today's four numbers in a row and
// every waiting queue as a chip with its count, each a link to that queue. The office's Overview keeps the full view.
export default function TodayAttention({ reloadKey = 0, onLoaded, compact = false }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => api.get('/admin/overview/')
    .then(r => { setData(r.data); setError(''); onLoaded?.(r.data); })
    .catch(() => setError('Could not load the overview. Check the connection and refresh.')), [onLoaded]);

  useEffect(() => {
    load();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60000);
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [load, reloadKey]);

  const t = data?.today;
  if (compact) {
    const stats = t ? [
      ['Money received', peso(t.money_received)], ['Orders placed', t.orders], ['Visits today', t.visits], ['Crew on shift', t.crew_on_shift],
    ] : [];
    return (
      <section aria-labelledby="ov-today" className="bg-surface border border-line rounded-card p-4 md:p-5">
        {error && <p role="alert" className="m-0 mb-3 text-sm font-semibold text-danger">{error}</p>}
        <div className="flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-6">
          <div className="shrink-0">
            <h2 id="ov-today" className="m-0 mb-2 text-xs font-bold text-ink-muted">Today</h2>
            <dl className="m-0 grid grid-cols-4 gap-x-5 gap-y-1">
              {(t ? stats : [['', ''], ['', ''], ['', ''], ['', '']]).map(([label, value], i) => (
                <div key={label || i} className="min-w-0">
                  <dt className="text-[11px] text-ink-muted whitespace-nowrap">{label || ' '}</dt>
                  <dd className={`m-0 text-lg font-bold text-ink tabular-nums ${t ? '' : 'h-6 w-12 rounded bg-sunken animate-pulse'}`}>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="flex-1 min-w-0 lg:border-l lg:border-line lg:pl-6">
            <h2 className="m-0 mb-2 text-xs font-bold text-ink-muted">Needs attention</h2>
            {!data ? <div className="h-9 rounded-card bg-canvas animate-pulse" />
              : !data.attention.length ? (
                <p className="m-0 text-sm text-ink-2 inline-flex items-center gap-2"><CheckCircle2 size={18} className="text-accent" /> <b>All clear.</b> Nothing is waiting right now.</p>
              ) : (
                <ul className="m-0 p-0 list-none flex flex-wrap gap-2">
                  {data.attention.map(a => {
                    const Icon = ICON[a.key] || Package;
                    return (
                      <li key={a.key}>
                        <Link to={a.link} title={a.hint}
                          className="inline-flex items-center gap-2 h-9 pl-1.5 pr-2.5 rounded-card border border-line bg-surface no-underline text-ink hover:border-line-2 hover:bg-canvas">
                          <span className={`w-6 h-6 rounded-control flex items-center justify-center ${TONE[a.tone] || TONE.blue}`}><Icon size={14} /></span>
                          <span className="text-[13px] font-semibold whitespace-nowrap">{a.label}</span>
                          <span className="text-[13px] font-bold tabular-nums">{a.count}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
          </div>
        </div>
      </section>
    );
  }
  return (
    <>
      {error && <p role="alert" className="m-0 text-sm font-semibold text-danger bg-danger-bg border border-danger-border/50 rounded-card px-4 py-3">{error}</p>}

      <section aria-labelledby="ov-today">
        <h2 id="ov-today" className="m-0 mb-3 text-xs font-bold text-ink-muted">Today</h2>
        {!t ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[0, 1, 2, 3].map(i => <div key={i} className="h-24 md:h-28 bg-surface border border-line rounded-card animate-pulse" />)}</div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Tile icon={Wallet} label="Money received" value={peso(t.money_received)} sub="Online, cash on delivery, project payments" />
            <Tile icon={ShoppingBag} label="Orders placed" value={t.orders} sub={t.orders ? `${peso(t.orders_value)} total` : 'None yet today'} />
            <Tile icon={CalendarCheck} label="Visits today" value={t.visits} sub="Bookings scheduled today" />
            <Tile icon={Users} label="Crew on shift" value={t.crew_on_shift} sub="Clocked in right now" />
          </div>
        )}
      </section>

      <section aria-labelledby="ov-attention">
        <h2 id="ov-attention" className="m-0 mb-3 text-xs font-bold text-ink-muted">Needs attention</h2>
        {!data ? <div className="h-40 bg-surface border border-line rounded-card animate-pulse" />
          : !data.attention.length ? (
            <div className="bg-surface border border-line rounded-card p-5 flex items-center gap-3">
              <CheckCircle2 size={22} className="text-accent shrink-0" />
              <p className="m-0 text-[15px] text-ink-2"><b className="text-ink">All clear.</b> Nothing is waiting on anyone right now.</p>
            </div>
          ) : (
            <ul className="m-0 p-0 list-none bg-surface border border-line rounded-card divide-y divide-line overflow-hidden">
              {data.attention.map(a => {
                const Icon = ICON[a.key] || Package;
                return (
                  <li key={a.key}>
                    <Link to={a.link} className="flex items-center gap-3 px-4 py-3 min-h-[60px] no-underline hover:bg-canvas">
                      <span className={`w-10 h-10 rounded-card flex items-center justify-center shrink-0 ${TONE[a.tone] || TONE.blue}`}><Icon size={18} /></span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[15px] font-bold text-ink">{a.label}</span>
                        <span className="block text-sm text-ink-muted truncate">{a.hint}</span>
                      </span>
                      <span className="text-xl font-bold text-ink tabular-nums">{a.count}</span>
                      <ChevronRight size={18} className="text-ink-subtle shrink-0" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
      </section>
    </>
  );
}
