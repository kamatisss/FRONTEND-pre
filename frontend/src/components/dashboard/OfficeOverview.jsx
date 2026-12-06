import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, HardHat, ClipboardCheck, Package, Banknote, ChevronRight, MapPin, Users, Truck, CheckCircle2 } from 'lucide-react';
import api from '../../services/api';
import TodayAttention from '../TodayAttention';
import OfficeWorkMap from '../OfficeWorkMap';
import CrewSyncPanel from '../CrewSyncPanel';
import { SERVICE, TIME_SHORT, statusOf, todayIso, isoDay, clockTime } from '../../data/crewJobs';

/*
 * The office's Overview: a work dashboard, not a results one (money, growth and best customers stay on the
 * owner's Business overview). Same look as the owner's page, different content:
 *   Today's work   five cards: bookings to confirm, bookings that need a crew, jobs to sign off, orders to pack,
 *                  cash to hand in. Counts from GET /api/admin/overview/ (overview.py, the same numbers as the
 *                  tab badges and the owner's page); each opens its queue. Zero reads "All done".
 *   Site visits    every job booked for today, then tomorrow (to plan crews), in time order: who, where, which crew,
 *                  where it's at. Beside it the map of today's jobs (OfficeWorkMap).
 *   Today + Needs attention  the full list: it's the office's to-do list (TodayAttention).
 *   Crew phones    has every crew phone sent its work (CrewSyncPanel).
 */
const BOOKINGS = '/staff-dashboard?tab=bookings';
const WORK = [
  { key: 'awaiting', label: 'Bookings to confirm', sub: 'New requests from customers', Icon: CalendarCheck,
    link: `${BOOKINGS}&queue=awaiting`, tint: 'bg-surface border-line', icon: 'text-ink-icon' },
  { key: 'dispatch', label: 'Need a crew', sub: 'Confirmed, nobody assigned', Icon: HardHat,
    link: `${BOOKINGS}&queue=dispatch`, tint: 'bg-surface border-line', icon: 'text-ink-icon' },
  { key: 'review', label: 'Jobs to sign off', sub: 'The crew marked them finished', Icon: ClipboardCheck,
    link: `${BOOKINGS}&queue=review`, tint: 'bg-surface border-line', icon: 'text-ink-icon' },
  { key: 'to_pack', label: 'Orders to pack', sub: 'Paid or cash on delivery', Icon: Package,
    link: '/staff-dashboard?tab=orders&queue=to_pack', tint: 'bg-surface border-line', icon: 'text-ink-icon' },
  { key: 'cash', label: 'Cash to hand in', sub: 'Collected by the crew', Icon: Banknote,
    link: '/staff-dashboard?tab=cash', tint: 'bg-surface border-line', icon: 'text-ink-icon' },
];

function WorkCards({ overview }) {
  const rows = new Map((overview?.attention || []).map((a) => [a.key, a]));
  return (
    <div className="-mx-4 px-4 md:mx-0 md:px-0 flex md:grid md:grid-cols-3 xl:grid-cols-5 gap-3 overflow-x-auto md:overflow-visible snap-x snap-mandatory pb-1 md:pb-0 ui-scroll-x" tabIndex={0}
      role="list" aria-label="Today's work">
      {WORK.map((w) => {
        const row = rows.get(w.key);
        const n = row?.count || 0;
        return (
          <Link key={w.key} to={row?.link || w.link} role="listitem"
            className={`snap-start shrink-0 w-[46%] md:w-auto rounded-card border p-4 no-underline hover:border-line-input transition-colors ${overview ? w.tint : 'bg-canvas border-line animate-pulse min-h-[118px]'}`}>
            {overview && (
              <>
                <span className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-ink-muted">{w.label}</span>
                  <w.Icon size={17} className={w.icon} aria-hidden="true" />
                </span>
                <span className="block mt-1.5 text-2xl md:text-[26px] font-bold text-ink tabular-nums">{n}</span>
                <span className="block mt-1.5 text-xs text-ink-muted">
                  {n ? (w.key === 'cash' ? row.hint : w.sub) : <span className="inline-flex items-center gap-1 text-accent font-semibold"><CheckCircle2 size={13} /> All done</span>}
                </span>
              </>
            )}
          </Link>
        );
      })}
    </div>
  );
}

// Booked times are a slot ('morning', 'afternoon', 'anytime') or a range ('3:00 PM - 5:00 PM'): sort by start
function startMinutes(t) {
  if (t === 'morning') return 8 * 60;
  if (t === 'afternoon') return 13 * 60;
  const m = /^(\d{1,2}):(\d{2})\s*([AP]M)/i.exec(t || '');
  if (!m) return 24 * 60;   // any time: last
  return ((Number(m[1]) % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0)) * 60 + Number(m[2]);
}
// '1:00 PM - 3:00 PM' → '1–3 PM'; '10:00 AM - 12:00 PM' → '10 AM–12 PM'
function timeLabel(t) {
  if (TIME_SHORT[t]) return TIME_SHORT[t];
  const m = /^(\d{1,2}):(\d{2})\s*([AP]M)\s*-\s*(\d{1,2}):(\d{2})\s*([AP]M)$/i.exec(t || '');
  if (!m) return t || 'Any time';
  const part = (h, mm) => (mm === '00' ? h : `${h}:${mm}`);
  return m[3].toUpperCase() === m[6].toUpperCase()
    ? `${part(m[1], m[2])}–${part(m[4], m[5])} ${m[6].toUpperCase()}`
    : `${part(m[1], m[2])} ${m[3].toUpperCase()}–${part(m[4], m[5])} ${m[6].toUpperCase()}`;
}
const tomorrowIso = () => { const d = new Date(); d.setDate(d.getDate() + 1); return isoDay(d); };
const byTime = (a, b) => startMinutes(a.preferred_time) - startMinutes(b.preferred_time) || a.id - b.id;

function crewLine(b) {
  if (b.crew_arrived_at) return { text: `Crew on site since ${clockTime(b.crew_arrived_at)}`, Icon: MapPin, tone: 'text-accent' };
  if (b.crew_on_way_at) return { text: `Crew on the way since ${clockTime(b.crew_on_way_at)}`, Icon: Truck, tone: 'text-info' };
  return null;
}

function TodayVisits() {
  const [jobs, setJobs] = useState(null);
  useEffect(() => {
    let live = true;
    api.get('/bookings/', { params: { from: todayIso(), to: tomorrowIso() } })
      .then((r) => { if (live) setJobs((Array.isArray(r.data) ? r.data : r.data?.results || []).filter((b) => b.status !== 'Cancelled')); })
      .catch(() => { if (live) setJobs([]); });
    return () => { live = false; };
  }, []);
  const today = todayIso();
  const list = (jobs || []).filter((b) => b.scheduled_date === today).sort(byTime);
  const next = (jobs || []).filter((b) => b.scheduled_date !== today).sort(byTime);
  const left = list.filter((b) => !['Finished', 'For Review'].includes(b.status)).length;
  const noCrewTomorrow = next.filter((b) => !(b.assigned_crew_names || []).length).length;

  return (
    <section className="bg-surface border border-line rounded-card p-4 md:p-5 h-full" aria-labelledby="visits-title">
      <div className="flex items-center gap-3">
        <h2 id="visits-title" className="m-0 text-base font-bold text-ink flex-1">Site visits</h2>
        <Link to={`${BOOKINGS}&queue=all`} className="h-8 px-3 rounded-control border border-line text-xs font-bold text-accent no-underline inline-flex items-center hover:border-sage">
          All bookings
        </Link>
      </div>
      <p className="m-0 mt-0.5 text-xs text-ink-muted">
        {jobs ? (list.length ? `Today: ${list.length} booked · ${left} still to do` : 'Today: nothing booked') : ' '}
      </p>
      {!jobs ? (
        <div className="mt-3 flex flex-col gap-2">{[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-card bg-canvas animate-pulse" />)}</div>
      ) : (
        <div className="max-h-[420px] overflow-y-auto overflow-x-hidden">
          {list.length ? <Visits jobs={list} /> : <p className="m-0 mt-3 text-sm text-ink-muted">No site visits today.</p>}
          <h3 className="m-0 mt-4 mb-1 flex items-baseline gap-2 text-xs font-bold text-ink-muted">
            Tomorrow
            <span className="normal-case tracking-normal font-semibold">
              {next.length ? `${next.length} booked${noCrewTomorrow ? ` · ` : ''}` : 'nothing booked yet'}
              {noCrewTomorrow ? <span className="text-warning">{noCrewTomorrow} without a crew</span> : null}
            </span>
          </h3>
          {next.length > 0 && <Visits jobs={next} />}
        </div>
      )}
    </section>
  );
}

function Visits({ jobs }) {
  return (
        <ol className="m-0 p-0 list-none divide-y divide-line">
          {jobs.map((b) => {
            const st = statusOf(b.status);
            const crew = b.assigned_crew_names || [];
            const moving = crewLine(b);
            const needsCrew = !crew.length && ['Pending', 'Preparing'].includes(b.status);
            return (
              <li key={b.id}>
                <Link to={`${BOOKINGS}&open=${b.id}`} className="flex gap-3 py-2.5 px-1 no-underline text-ink hover:bg-canvas rounded-control">
                  <span className="w-[68px] shrink-0 text-xs font-bold text-ink-2 pt-0.5 leading-snug">{timeLabel(b.preferred_time)}</span>
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-semibold text-ink truncate">{b.customer_name || 'Customer'}</span>
                      <span className={`shrink-0 inline-flex h-5 px-1.5 rounded-full border text-[10.5px] font-bold items-center ${st.chip}`}>{st.label}</span>
                    </span>
                    <span className="block text-xs text-ink-muted truncate">
                      #{b.id} · {SERVICE[b.service_type] || b.service_type}{b.service_address ? ` · ${b.service_address}` : ''}
                    </span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
                      {needsCrew ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-warning"><HardHat size={13} aria-hidden="true" /> No crew yet</span>
                      ) : crew.length ? (
                        <span className="inline-flex items-center gap-1 text-ink-muted min-w-0"><Users size={13} aria-hidden="true" /><span className="truncate">{crew.join(', ')}</span></span>
                      ) : null}
                      {moving && <span className={`inline-flex items-center gap-1 font-semibold ${moving.tone}`}><moving.Icon size={13} aria-hidden="true" /> {moving.text}</span>}
                    </span>
                  </span>
                  <ChevronRight size={16} className="text-ink-subtle shrink-0 self-center" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ol>
  );
}

/* Items the confirmed jobs of the next 7 days still need beyond today's stock (job_materials.short_for_upcoming).
   A calculation, not a reservation: the shop can still sell them. Hidden when nothing is short. */
function ShortForJobs() {
  const [data, setData] = useState(null);
  useEffect(() => {
    let live = true;
    api.get('/bookings/materials-short/').then((r) => { if (live) setData(r.data); }).catch(() => {});
    return () => { live = false; };
  }, []);
  if (!data?.rows?.length) return null;
  return (
    <section className="bg-surface border border-warning-border/50 rounded-card p-4 md:p-5" aria-labelledby="short-title">
      <div className="flex items-center gap-3">
        <h2 id="short-title" className="m-0 text-base font-bold text-ink flex-1 flex items-center gap-2">
          <Package size={17} className="text-warning" /> Short for jobs in the next {data.days} days
        </h2>
        <Link to="/inventory" className="h-8 px-3 rounded-control border border-line text-xs font-bold text-accent no-underline inline-flex items-center hover:border-sage">Inventory</Link>
      </div>
      <p className="m-0 mt-0.5 text-xs text-ink-muted">What the designs of confirmed jobs still need, against what's in stock now. Restock before the crew loads the truck.</p>
      <ul className="m-0 mt-3 p-0 list-none divide-y divide-line">
        {data.rows.map((r) => (
          <li key={r.item_id} className="py-2 flex items-center gap-3 text-sm">
            <span className="flex-1 min-w-0">
              <span className="block font-semibold text-ink">{r.name}</span>
              <span className="block text-xs text-ink-muted">
                {r.jobs.map((j) => `#${j.booking} (${j.quantity}, ${new Date(`${j.date}T00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })})`).join(' · ')}
              </span>
            </span>
            <span className="text-right shrink-0 tabular-nums">
              <span className="block font-bold text-warning">{r.short} short</span>
              <span className="block text-[11px] text-ink-muted">need {r.needed} · have {Math.max(r.in_stock, 0)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function OfficeOverview({ api: apiRoot, headers }) {
  const [overview, setOverview] = useState(null);   // from TodayAttention, so the page asks the server once
  return (
    <div className="flex flex-col gap-5 md:gap-6">
      <WorkCards overview={overview} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 md:gap-6 items-start">
        <TodayVisits />
        <OfficeWorkMap api={apiRoot} headers={headers} />
      </div>
      <TodayAttention onLoaded={setOverview} />
      <ShortForJobs />
      <CrewSyncPanel />
    </div>
  );
}
