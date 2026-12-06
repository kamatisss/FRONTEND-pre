import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CustomerEditsNote from './CustomerEditsNote';
import { useSearchParams } from 'react-router-dom';
import {
  Search, X, Inbox, RefreshCw, AlertTriangle, Phone, Mail, MapPin, Layers, FileDown, UserCheck,
  CalendarCheck, Truck, HardHat, ClipboardCheck, Archive, List, CalendarDays, ChevronLeft, ChevronRight,
  CheckCircle2, Calendar, Download, Printer, SlidersHorizontal, ChevronDown,
} from 'lucide-react';
import CrewAvailabilityDialog from './CrewAvailabilityDialog';
import { KIND_LABEL, PART_SHORT, PART_WORD, offRulesOut, partOfTime } from '../data/crewSchedule';
import Pager from './ui/Pager';
import LiveBanner from './ui/LiveBanner';
import { useLiveCounts } from './ui/useLiveCounts';
import { downloadWithAuth } from './ui/download';
import { esc, openPrintWindow, printedAt } from './ui/printWindow';
import ProgressPhotos from './ProgressPhotos';
import ProjectTimeline from './ProjectTimeline';
import JobMaterials from './JobMaterials';
import ConfirmDialog from './ui/ConfirmDialog';
import AddressPicker from './AddressPicker';
import { addressReady, toPayload, firstError } from '../data/address';

import { OfficeDesignApproval } from './DesignApproval';
import { SectionHeader } from './ui/QueueSections';
import { queueTotal, sectionItems, toggledShow } from '../data/queueSections';
/* Staff bookings, organised as work queues plus a weekly dispatch calendar.
   Lists are paged by the server (BACKEND work_queues.py), so this stays fast at any volume.
   Flow: Pending → (office confirms) Preparing → (crew checks in on site) Installing
         → (crew submits) For Review → (office signs off) Finished. */

const PAGE_SIZE = 25;

const QUEUES = [
  { key: 'awaiting',  label: 'To confirm',   Icon: CalendarCheck,  hint: 'New requests. Check the details and design, then confirm. Soonest visit first.' },
  { key: 'dispatch',  label: 'Needs crew',   Icon: Truck,          hint: 'Confirmed jobs with nobody assigned. Pick a crew; the week view shows who is free.', alert: true },
  { key: 'active',    label: 'In the field', Icon: HardHat,        hint: 'Crew assigned and working. Progress updates as the crew completes stages.' },
  { key: 'review',    label: 'To sign off',  Icon: ClipboardCheck, hint: 'The crew marked these finished. Check the photos, then approve or send back.', alert: true },
  { key: 'completed', label: 'Completed',    Icon: Archive,        hint: 'Finished and cancelled bookings, newest first.' },
  { key: 'all',       label: 'All',          Icon: List,           hint: 'Every booking, newest visit first.' },
];

const SERVICES = { maintenance: 'Maintenance', consultation: 'Consultation', hardscaping: 'Full Hardscaping', Softscape: 'Softscape / Planting' };
const TIMES = { anytime: 'Anytime', morning: 'Morning (8AM–12PM)', afternoon: 'Afternoon (1PM–5PM)' };
const TIMES_SHORT = { anytime: 'Any', morning: 'AM', afternoon: 'PM' };

const STATUS_STYLES = {
  Pending:      'bg-warning-bg text-warning border-warning-border/50',
  Preparing:    'bg-info-bg text-info border-info-border/50',
  Installing:   'bg-warning-bg text-warning border-warning-border/50',
  'For Review': 'bg-info-bg text-info border-info-border/50',
  Finished:     'bg-sage-wash text-accent border-sage-soft',
  Cancelled:    'bg-danger-bg text-danger border-danger-border/50',
};
const STATUS_LABEL = { 'For Review': 'Awaiting sign-off' };
const OPEN = ['Pending', 'Preparing', 'Installing', 'For Review'];

const peso = (v) => `₱${Number(v || 0).toLocaleString('en-PH', { maximumFractionDigits: 2 })}`;

/* ── Dates: scheduled_date is a plain YYYY-MM-DD, so stay in local time ── */
const parseDay = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const startOfWeek = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -((x.getDay() + 6) % 7)); }; // Monday
const daysFromToday = (s) => Math.round((parseDay(s) - new Date(new Date().toDateString())) / 86400000);
const fmtDay = (s, opts = { weekday: 'short', month: 'short', day: 'numeric' }) => parseDay(s).toLocaleDateString('en-PH', opts);

const needsCrew = (b) => ['Preparing', 'Installing'].includes(b.status) && !(b.assigned_crew || []).length;

// The one thing the office should do next with this booking
function nextStep(b) {
  if (b.status === 'Pending') return { key: 'confirm', label: 'Confirm', cls: 'bg-accent hover:bg-accent-hover text-on-accent border-transparent' };
  if (needsCrew(b)) return { key: 'crew', label: 'Assign crew', cls: 'bg-accent hover:bg-accent-hover text-white border-transparent' };
  if (b.status === 'For Review') return { key: 'review', label: 'Review', cls: 'bg-accent hover:bg-accent-hover text-on-accent border-transparent' };
  return { key: 'view', label: 'View', cls: 'bg-surface hover:bg-canvas text-ink-muted border-line' };
}

function crewRecommendation(b) {
  if ((b.service_type || '').toLowerCase().startsWith('consultation')) return { count: 1, label: '1 estimator' };
  const d = b.design_details?.dimensions;
  const area = d?.width && d?.length ? parseFloat(d.width) * parseFloat(d.length) : 0;
  if (!area) return null;
  if (area < 100) return { count: 1, label: '1 crew member', area };
  if (area <= 200) return { count: 2, label: '2 crew members', area };
  return { count: 3, label: '3 or more crew members', area };
}

/* ─── Small pieces ───────────────────────────────────────────────────────── */
function StatusPill({ status }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold border whitespace-nowrap ${STATUS_STYLES[status] || 'bg-sunken text-ink-muted border-line'}`}>
      {STATUS_LABEL[status] || status}
    </span>
  );
}

function WhenTag({ booking }) {
  const n = daysFromToday(booking.scheduled_date);
  let text = n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n > 1 ? `in ${n}d` : `${-n}d ago`;
  let cls = 'text-ink-subtle';
  if (booking.status === 'Pending' && n < 0) { text = `Overdue ${-n}d`; cls = 'text-danger font-bold'; }
  else if (OPEN.includes(booking.status) && n === 0) cls = 'text-accent font-bold';
  else if (OPEN.includes(booking.status) && n === 1) cls = 'text-warning font-bold';
  return <span className={`text-xs whitespace-nowrap ${cls}`}>{text}</span>;
}

const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');

function CrewChips({ booking }) {
  const names = booking.assigned_crew_names || [];
  if (!names.length) {
    return needsCrew(booking)
      ? <span className="inline-flex items-center gap-1 text-xs font-bold text-warning"><AlertTriangle size={12} /> Unassigned</span>
      : <span className="text-xs text-line-2">—</span>;
  }
  return (
    <div className="flex items-center" title={names.join(', ')}>
      {names.slice(0, 3).map((n, i) => (
        <span key={n + i} className="w-7 h-7 -ml-1.5 first:ml-0 rounded-full bg-sage-tint text-accent text-[10px] font-bold flex items-center justify-center border-2 border-white">{initials(n)}</span>
      ))}
      {names.length > 3 && <span className="ml-1 text-xs text-ink-muted font-semibold">+{names.length - 3}</span>}
    </div>
  );
}

function BillingChip({ tracker }) {
  if (!tracker) return <span className="text-xs text-line-2">—</span>;
  if (tracker.remaining_balance > 0) return <span className="text-xs font-bold text-warning whitespace-nowrap">{peso(tracker.remaining_balance)} due</span>;
  if (tracker.total_price > 0) return <span className="text-xs font-bold text-accent whitespace-nowrap">Paid in full</span>;
  return <span className="text-xs font-bold text-ink-subtle whitespace-nowrap">No price set</span>;
}

function ProgressBar({ pct }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-sunken rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${pct >= 100 ? 'bg-accent-hover' : 'bg-warning-border'}`} style={{ width: `${Math.min(100, pct || 0)}%` }} />
      </div>
      <span className="text-[11px] font-bold text-ink-muted w-8 text-right">{pct || 0}%</span>
    </div>
  );
}

/* ─── Main ───────────────────────────────────────────────────────────────── */
export default function BookingQueue({ api, headers, toast, onCounts, onOpenDesign, onOpenBilling, reloadKey = 0 }) {
  const [params, setParams] = useSearchParams();
  const queue   = QUEUES.some(x => x.key === params.get('queue')) ? params.get('queue') : 'awaiting';
  const view    = params.get('view') === 'week' ? 'week' : 'list';
  const q       = params.get('q') || '';
  const service = SERVICES[params.get('service')] ? params.get('service') : '';
  const from    = params.get('from') || '';
  const to      = params.get('to') || '';
  const page    = Math.max(1, Number(params.get('page')) || 1);
  const showSec = params.get('show');   // which time sections are open (null = the server's default)

  const token = headers?.Authorization;
  const authHeaders = useMemo(() => ({ Authorization: token }), [token]);

  const [data, setData]     = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState('');
  const [busy, setBusy]     = useState(false);
  const [search, setSearch] = useState(q);
  // Phones: the search box shows; service and dates fold behind "Filters" (open when one is in use)
  const [showFilters, setShowFilters] = useState(() => !!(params.get('service') || params.get('from') || params.get('to')));
  const [stamp, setStamp]   = useState(0);
  const [open, setOpen]     = useState(null);   // { id, focus } — booking shown in the side panel
  // ?open=<id> (a notification link) opens that booking once
  const urlOpen = Number(params.get('open')) || null;
  const [seenOpen, setSeenOpen] = useState(null);
  if (urlOpen !== seenOpen) {
    setSeenOpen(urlOpen);
    if (urlOpen) setOpen({ id: urlOpen });
  }

  const update = useCallback((patch) => {
    setParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'bookings');
      Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, String(v)) : next.delete(k)));
      if (!('page' in patch)) next.delete('page');
      return next;
    }, { replace: true });
  }, [setParams]);

  useEffect(() => { setSearch(q); }, [q]);
  useEffect(() => {
    if (search === q) return undefined;
    const t = setTimeout(() => update({ q: search.trim() }), 350);
    return () => clearTimeout(t);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  const reload = () => setStamp(s => s + 1);
  const allStamp = stamp + reloadKey;   // the billing modal (owned by the dashboard) can ask for a reload too

  // Badges stay live; new bookings are announced, never pushed into the list unasked
  const { counts, fresh } = useLiveCounts({ url: `${api}/bookings/counts/`, authHeaders, stamp: allStamp, onCounts });

  useEffect(() => {
    if (view !== 'list') return undefined;
    let cancelled = false;
    const qs = new URLSearchParams({ page, page_size: PAGE_SIZE, grouped: 1 });
    if (queue !== 'all') qs.set('queue', queue);
    if (showSec !== null) qs.set('show', showSec);
    if (q) qs.set('q', q);
    if (service) qs.set('service', service);
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    setLoading(true);
    setError('');
    fetch(`${api}/bookings/?${qs}`, { headers: authHeaders })
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(d => {
        if (cancelled) return;
        setData(d);
        if (d.page !== page) update({ page: d.page > 1 ? d.page : '' });
      })
      .catch(() => { if (!cancelled) setError('Could not load bookings. Check your connection and try again.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [api, authHeaders, view, queue, q, service, from, to, page, showSec, allStamp]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Actions (shared by rows and the side panel) ── */
  // Every status change asks first (StatusDialog): confirm, cancel (reason required), approve & close
  // (checklist), send back (note required). setStatus resolves true once it's done, false if called off,
  // so the rows and the side panel keep their simple `await onStatus(b, status)`.
  const [ask, setAsk] = useState(null);   // { booking, status, resolve }
  const setStatus = (booking, status) => new Promise(resolve => setAsk({ booking, status, resolve }));
  const endAsk = (done) => { ask?.resolve(done); setAsk(null); };

  const doStatus = async (booking, status, { reason = '', note = '' } = {}) => {
    setBusy(true);
    try {
      const r = await fetch(`${api}/bookings/${booking.id}/update_status/`, {
        method: 'PATCH', headers: { ...authHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify({ status, reason, note }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        const links = d.withdrawn_requests ? ` ${d.withdrawn_requests} open payment link${d.withdrawn_requests === 1 ? ' was' : 's were'} cancelled.` : '';
        toast({
          Preparing: `Booking #${booking.id} confirmed.${d.downpayment_request
            ? ` The ${d.downpayment_request.label.toLowerCase()} link (₱${Number(d.downpayment_request.amount).toLocaleString('en-PH')}) was sent to the customer.` : ''} Next: assign a crew.`,
          Finished: `Booking #${booking.id} signed off. The customer can now leave a review.`,
          Installing: `Booking #${booking.id} sent back to the crew.`,
          Cancelled: `Booking #${booking.id} cancelled. The customer was told why.${links}`,
          Pending: `Booking #${booking.id} reopened. It's back in “To confirm”.`,
        }[status] || `Booking #${booking.id}: ${status}.`);
        reload();
        setBusy(false);
        return true;
      }
      toast(d.error || d.detail || 'Could not update the booking.', 'error');
    } catch {
      toast('Network error. Please try again.', 'error');
    }
    setBusy(false);
    return false;
  };

  const onRowStep = (b) => {
    const step = nextStep(b);
    if (step.key === 'confirm') setStatus(b, 'Preparing');
    else setOpen({ id: b.id, initial: b, focus: step.key === 'crew' ? 'crew' : null });
  };

  const rows = data?.results || [];
  // Under time headers (Overdue · Today · Tomorrow · This week · Later …): ui/QueueSections
  const items = sectionItems(rows, data?.sections, { page: data?.page || 1, pages: data?.pages || 1 });
  const toggleSection = (key) => update({ show: toggledShow(data?.sections, key) });
  const meta = QUEUES.find(x => x.key === queue);
  const filtersOn = q || service || from || to;
  const queueCount = counts?.[queue];
  // Someone else moved bookings in or out of this queue since it loaded
  const stale = !filtersOn && data && queueCount != null && queueCount !== queueTotal(data);

  const exportCsv = async () => {
    const qs = new URLSearchParams({ ...(queue !== 'all' && { queue }), ...(q && { q }), ...(service && { service }), ...(from && { from }), ...(to && { to }) });
    setBusy(true);
    const err = await downloadWithAuth(`${api}/bookings/export/?${qs}`, authHeaders, 'bookings.csv');
    if (err) toast(err, 'error');
    setBusy(false);
  };

  return (
    <div className="space-y-4">
      {/* Queue tabs + view switch */}
      <div className="flex flex-wrap items-center gap-2">
        {view === 'list' ? (
          <div className="order-2 sm:order-1 basis-full sm:basis-0 flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 flex-1 min-w-0" role="tablist" aria-label="Booking queues">
            {QUEUES.map(({ key, label, Icon, alert }) => {
              const n = counts?.[key];
              const on = queue === key;
              const hot = alert && n > 0;
              return (
                <button key={key} role="tab" aria-selected={on} onClick={() => update({ queue: key, show: '' })}
                  className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-card text-sm font-semibold border cursor-pointer transition-colors
                    ${on ? 'bg-ink border-ink text-white' : hot ? 'bg-warning-bg border-warning-border/50 text-warning hover:bg-warning-bg' : 'bg-surface border-line text-ink-muted hover:bg-canvas'}`}>
                  <Icon size={15} />
                  {label}
                  {n != null && !['completed', 'all'].includes(key) && (
                    <span className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold inline-flex items-center justify-center
                      ${on ? 'bg-surface/20 text-white' : hot ? 'bg-warning-border text-white' : 'bg-sunken text-ink-muted'}`}>{n > 999 ? '999+' : n}</span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="order-2 sm:order-1 basis-full sm:basis-0 flex-1 text-sm text-ink-muted">Who is working where this week. Click a job to open it; amber cells mean a crew member has more than one job that day.</p>
        )}
        <div className="order-1 sm:order-2 ml-auto inline-flex h-10 p-1 bg-surface border border-line rounded-card shrink-0" role="group" aria-label="View">
          {[['list', 'List', List], ['week', 'Week', CalendarDays]].map(([v, l, Icon]) => (
            <button key={v} onClick={() => update({ view: v === 'list' ? '' : v })} aria-pressed={view === v}
              className={`inline-flex items-center gap-1.5 px-3 rounded-control text-xs font-bold border-none cursor-pointer ${view === v ? 'bg-ink text-white' : 'bg-transparent text-ink-muted hover:text-ink'}`}>
              <Icon size={14} /> {l}
            </button>
          ))}
        </div>
      </div>

      {view === 'week' ? (
        <WeekSchedule api={api} authHeaders={authHeaders} weekParam={params.get('week')} stamp={allStamp} toast={toast}
          banner={<LiveBanner fresh={fresh} noun="booking" onShow={reload} />}
          onWeek={(w) => update({ week: w })} onOpen={(id) => setOpen({ id })} />
      ) : (
        <div className="bg-surface border border-line rounded-card shadow-sm">
          {/* Toolbar */}
          <div className="p-3 md:p-4 border-b border-line space-y-3">
            <p className="text-xs text-ink-muted flex items-start gap-1.5"><meta.Icon size={14} className="shrink-0 mt-px text-ink-subtle" />{meta.hint}</p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative flex-1 min-w-0 sm:min-w-[200px]">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
                <span className="sr-only">Search bookings</span>
                <input type="search" value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="Booking #, customer, phone, address"
                  className="w-full h-10 pl-9 pr-3 rounded-card border border-line bg-canvas text-sm focus:bg-surface focus:outline-none focus:ring-2 focus:ring-focus/30 focus:border-accent" />
              </label>
              <button onClick={() => setShowFilters(o => !o)} aria-expanded={showFilters}
                className={`sm:hidden h-10 px-3 inline-flex items-center gap-1.5 rounded-card border text-sm font-semibold cursor-pointer
                  ${showFilters || service || from || to ? 'border-sage bg-sage-wash text-accent' : 'border-line bg-surface text-ink-2'}`}>
                <SlidersHorizontal size={15} /> Filters{[service, from || to].filter(Boolean).length ? ` · ${[service, from || to].filter(Boolean).length}` : ''}
              </button>
              <div className={`${showFilters ? 'flex' : 'hidden'} sm:contents w-full flex-wrap items-center gap-2`}>
              <select value={service} onChange={e => update({ service: e.target.value })} aria-label="Service"
                className="h-10 px-3 rounded-card border border-line bg-surface text-sm text-ink-muted cursor-pointer">
                <option value="">All services</option>
                {Object.entries(SERVICES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <input type="date" value={from} max={to || undefined} onChange={e => update({ from: e.target.value })} aria-label="Visit from"
                  className="flex-1 min-w-0 sm:flex-none h-10 px-2 rounded-card border border-line bg-surface text-xs text-ink-muted" />
                <span className="text-ink-subtle text-xs">to</span>
                <input type="date" value={to} min={from || undefined} onChange={e => update({ to: e.target.value })} aria-label="Visit until"
                  className="flex-1 min-w-0 sm:flex-none h-10 px-2 rounded-card border border-line bg-surface text-xs text-ink-muted" />
              </div>
              {filtersOn && (
                <button onClick={() => { setSearch(''); update({ q: '', service: '', from: '', to: '' }); }}
                  className="h-10 px-3 rounded-card text-xs font-bold text-ink-muted hover:text-ink bg-transparent border-none cursor-pointer">Clear filters</button>
              )}
              <button onClick={exportCsv} disabled={busy || !data?.count} title="Download these bookings as a spreadsheet (CSV)"
                className="ml-auto h-10 px-3 inline-flex items-center gap-2 rounded-card border border-line bg-surface text-sm font-semibold text-ink-2 hover:bg-canvas cursor-pointer disabled:opacity-50">
                <Download size={15} /> Export
              </button>
              </div>
              <button onClick={reload} title="Refresh" aria-label="Refresh bookings"
                className="h-10 w-10 inline-flex items-center justify-center rounded-card border border-line bg-surface text-ink-muted hover:bg-canvas cursor-pointer">
                <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          <LiveBanner fresh={fresh} stale={stale} noun="booking" onShow={reload} />

          {/* List */}
          <div className={`transition-opacity ${loading && data ? 'opacity-60' : ''}`}>
            {error ? (
              <div className="p-8 text-center">
                <AlertTriangle size={28} className="mx-auto text-warning mb-2" />
                <p className="text-sm text-ink-muted mb-3">{error}</p>
                <button onClick={reload} className="h-9 px-4 rounded-control bg-ink text-white text-sm font-bold border-none cursor-pointer">Try again</button>
              </div>
            ) : !data ? (
              <div className="divide-y divide-line">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="flex items-center gap-3 p-4 animate-pulse">
                    <div className="w-10 h-10 rounded-control bg-sunken" />
                    <div className="flex-1 space-y-2"><div className="h-3 w-1/3 bg-sunken rounded" /><div className="h-3 w-1/2 bg-sunken rounded" /></div>
                  </div>
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="py-14 px-6 text-center">
                <Inbox size={34} strokeWidth={1.5} className="mx-auto text-line-2 mb-3" />
                <p className="font-bold text-ink-2">{filtersOn ? 'No bookings match these filters' : {
                  awaiting: 'No new requests to confirm', dispatch: 'Every confirmed job has a crew', active: 'No jobs in the field right now',
                  review: 'Nothing waiting for sign-off',
                }[queue] || 'No bookings here'}</p>
                <p className="text-sm text-ink-subtle mt-1">{filtersOn ? 'Try a different search or clear the filters.' : 'New bookings will appear here automatically.'}</p>
              </div>
            ) : (
              <>
                {/* Laptop / desktop: one row per booking */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-caption text-ink-subtle border-b border-line">
                        <th className="px-4 py-3 font-bold">Booking</th>
                        <th className="px-3 py-3 font-bold">Visit</th>
                        <th className="px-3 py-3 font-bold">Customer</th>
                        <th className="px-3 py-3 font-bold">Crew</th>
                        <th className="px-3 py-3 font-bold hidden xl:table-cell">Billing</th>
                        <th className="px-3 py-3 font-bold hidden xl:table-cell">Status</th>
                        <th className="px-4 py-3 font-bold text-right">Next step</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {items.map(it => it.type === 'header' ? (
                        <tr key={`h-${it.section.key}`}><td colSpan={7} className="p-0">
                          <SectionHeader section={it.section} continued={it.continued} onToggle={() => toggleSection(it.section.key)} />
                        </td></tr>
                      ) : (b => {
                        const step = nextStep(b);
                        return (
                          <tr key={b.id} onClick={() => setOpen({ id: b.id, initial: b })} className="cursor-pointer hover:bg-canvas">
                            <td className="px-4 py-3">
                              <div className="font-bold text-ink">#{b.id}</div>
                              <div className="text-xs text-ink-muted whitespace-nowrap">{SERVICES[b.service_type] || b.service_type}</div>
                            </td>
                            <td className="px-3 py-3">
                              <div className="font-semibold text-ink whitespace-nowrap">{fmtDay(b.scheduled_date)}</div>
                              <div className="flex items-center gap-2"><span className="text-xs text-ink-subtle">{TIMES_SHORT[b.preferred_time] || b.preferred_time || ''}</span><WhenTag booking={b} /></div>
                            </td>
                            <td className="px-3 py-3 max-w-[220px]">
                              <div className="font-semibold text-ink truncate">{b.customer_name}</div>
                              <div className="text-xs text-ink-subtle truncate">{b.service_address || b.contact_number || '—'}</div>
                            </td>
                            <td className="px-3 py-3">
                              <CrewChips booking={b} />
                              {['Preparing', 'Installing'].includes(b.status) && (b.assigned_crew || []).length > 0 && (
                                <div className="w-28 mt-1.5"><ProgressBar pct={b.progress_pct} /></div>
                              )}
                            </td>
                            <td className="px-3 py-3 hidden xl:table-cell"><BillingChip tracker={b.tracker} /></td>
                            <td className="px-3 py-3 hidden xl:table-cell"><StatusPill status={b.status} /></td>
                            <td className="px-4 py-3 text-right" onClick={e => e.stopPropagation()}>
                              <button onClick={() => onRowStep(b)} disabled={busy}
                                className={`h-8 px-3 rounded-control text-xs font-bold border cursor-pointer disabled:opacity-50 whitespace-nowrap ${step.cls}`}>{step.label}</button>
                            </td>
                          </tr>
                        );
                      })(it.row))}
                    </tbody>
                  </table>
                </div>

                {/* Phones and tablets: compact cards */}
                <ul className="lg:hidden divide-y divide-line">
                  {items.map(it => it.type === 'header' ? (
                    <li key={`h-${it.section.key}`} className="sticky top-0 z-[1]">
                      <SectionHeader section={it.section} continued={it.continued} onToggle={() => toggleSection(it.section.key)} />
                    </li>
                  ) : (b => {
                    const step = nextStep(b);
                    return (
                      <li key={b.id} className="p-3 flex items-start gap-3">
                        <button onClick={() => setOpen({ id: b.id, initial: b })} className="flex-1 min-w-0 text-left bg-transparent border-none p-0 cursor-pointer">
                          <p className="m-0 font-bold text-ink truncate">#{b.id} <span className="font-semibold text-ink-2">· {b.customer_name}</span></p>
                          <div className="flex items-center gap-2 mt-0.5 text-xs text-ink-muted min-w-0">
                            <span className="font-semibold text-ink-2 shrink-0">{fmtDay(b.scheduled_date)}</span>
                            <span className="shrink-0">{TIMES_SHORT[b.preferred_time] || ''}</span>
                            <WhenTag booking={b} />
                          </div>
                          <p className="m-0 text-xs text-ink-subtle truncate mt-0.5">{SERVICES[b.service_type] || b.service_type}{b.service_address ? ` · ${b.service_address}` : ''}</p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            <StatusPill status={b.status} />
                            <CrewChips booking={b} />
                            <BillingChip tracker={b.tracker} />
                          </div>
                        </button>
                        {step.key !== 'view' && (
                          <button onClick={() => onRowStep(b)} disabled={busy}
                            className={`shrink-0 h-11 px-3.5 rounded-card text-sm font-bold border cursor-pointer disabled:opacity-50 ${step.cls}`}>{step.label}</button>
                        )}
                      </li>
                    );
                  })(it.row))}
                </ul>
              </>
            )}
          </div>

          <div className="px-3 md:px-4 pb-4"><Pager meta={data} onPage={(p) => update({ page: p > 1 ? p : '' })} /></div>
        </div>
      )}

      {open && (
        <BookingDrawer key={open.id} api={api} authHeaders={authHeaders} toast={toast} open={open} busy={busy} stamp={allStamp}
          onClose={() => { setOpen(null); if (urlOpen) update({ open: '' }); }} onStatus={setStatus} onChanged={reload}
          onOpenDesign={onOpenDesign} onOpenBilling={onOpenBilling} />
      )}
      {ask && (
        <StatusDialog key={`${ask.booking.id}-${ask.status}`} api={api} authHeaders={authHeaders} booking={ask.booking}
          status={ask.status} busy={busy}
          onConfirm={async (extra) => { if (await doStatus(ask.booking, ask.status, extra)) endAsk(true); }}
          onCancel={() => { if (!busy) endAsk(false); }} />
      )}
    </div>
  );
}

/* ─── Status changes: one dialog per kind, the friction matching the risk ───────────────────────────
   Preparing   confirm: when and where; the customer is told it's confirmed
   Cancelled   a reason is required (the customer reads it); what happens to crew, payments and pay links
   Finished    approve & close: a checklist (stages, photos, payment, problems the crew reported)
   Installing  send back: a note for the crew is required
   The server enforces the reason and the note too (update_status); the checklist is bookings/:id/checklist/. */
const CANCEL_REASONS = ['Customer asked to cancel', 'Customer can’t be reached', 'Outside our service area',
  'Duplicate booking', 'Weather or site not ready', 'Other'];

function CheckRow({ ok, warn, children }) {
  return (
    <li className="flex gap-2.5 items-start">
      <span className={`shrink-0 mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[12px] font-bold ${ok ? 'bg-sage-tint text-accent' : warn ? 'bg-warning-bg text-warning' : 'bg-sunken text-ink-muted'}`}>
        {ok ? '✓' : warn ? '!' : 'i'}
      </span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}

function StatusDialog({ api, authHeaders, booking, status, busy, onConfirm, onCancel }) {
  const b = booking;
  const needsCheck = !['Preparing', 'Pending'].includes(status);   // confirm and reopen need no checklist
  const [check, setCheck] = useState(needsCheck ? null : {});
  const [failed, setFailed] = useState(false);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!needsCheck) return undefined;
    let live = true;
    fetch(`${api}/bookings/${b.id}/checklist/`, { headers: authHeaders })
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(d => { if (live) setCheck(d); })
      .catch(() => { if (live) { setFailed(true); setCheck({}); } });
    return () => { live = false; };
  }, [api, authHeaders, b.id, needsCheck]);

  const when = `${fmtDay(b.scheduled_date, { weekday: 'long', month: 'long', day: 'numeric' })} · ${TIMES[b.preferred_time] || b.preferred_time || 'any time'}`;
  const crew = check?.crew_names || b.assigned_crew_names || [];
  const money = check?.money;
  const loading = !check;
  const loadingLine = <p className="m-0 mt-3 flex items-center gap-2 text-ink-muted text-[13.5px]"><RefreshCw size={14} className="animate-spin" /> Checking the booking…</p>;
  const failLine = failed && <p className="m-0 mt-3 text-[13px] text-warning">Couldn’t load the details for this check. You can still go ahead.</p>;

  if (status === 'Preparing') {
    const past = daysFromToday(b.scheduled_date) < 0;
    const dp = b.tracker?.downpayment;
    return (
      <ConfirmDialog open tone="primary" title={`Confirm booking #${b.id}?`} confirmLabel="Confirm booking" busy={busy}
        onConfirm={() => onConfirm({})} onCancel={onCancel}>
        <ul className="m-0 p-0 list-none space-y-1.5">
          <CheckRow ok>{SERVICES[b.service_type] || b.service_type} for <b>{b.customer_name}</b></CheckRow>
          <CheckRow ok={!past} warn={past}>{when}{past && <b className="block text-warning">This date has already passed. Check the date with the customer first.</b>}</CheckRow>
          <CheckRow ok={!!b.service_address} warn={!b.service_address}>{b.service_address || 'No address yet'}</CheckRow>
          <CheckRow ok={!!b.design_details}>{b.design_details ? `Design: ${b.design_details.name || 'Garden design'}` : 'No design attached'}</CheckRow>
          {/* The downpayment is worked out from the contract price and the rate card (billing.py), and sent on confirm */}
          {dp?.amount > 0 && !dp.paid && (
            <CheckRow ok>{dp.open_request ? 'A downpayment link is already open'
              : <>Downpayment link sent to the customer: <b>₱{Number(Math.min(dp.due, b.tracker.remaining_balance)).toLocaleString('en-PH')}</b> ({dp.percent}% of the contract price)</>}</CheckRow>
          )}
        </ul>
        <p className="mt-3 mb-0">The customer gets a notification that it’s confirmed. Next, assign a crew.</p>
      </ConfirmDialog>
    );
  }

  if (status === 'Cancelled') {
    const ready = reason && (reason !== 'Other' || note.trim());
    const told = reason ? (reason === 'Other' ? note.trim() : `${reason}${note.trim() ? ` — ${note.trim()}` : ''}`) : '';
    return (
      <ConfirmDialog open title={`Cancel booking #${b.id}?`} confirmLabel="Cancel booking" cancelLabel="Keep booking" busy={busy}
        confirmDisabled={!ready} onConfirm={() => onConfirm({ reason, note })} onCancel={onCancel}>
        <fieldset className="m-0 p-0 border-0">
          <legend className="text-[13px] font-bold text-ink-muted mb-1.5">Why is it cancelled? <span className="text-danger">*</span></legend>
          <div className="grid gap-1.5">
            {(check?.cancel_reasons || CANCEL_REASONS).map(r => (
              <label key={r} className={`flex items-center gap-2.5 px-3 min-h-[40px] rounded-control border cursor-pointer text-[14px] ${reason === r ? 'border-danger-border bg-danger-bg text-danger font-semibold' : 'border-line text-ink-2'}`}>
                <input type="radio" name="cancel-reason" value={r} checked={reason === r} onChange={() => setReason(r)} disabled={busy} className="accent-danger w-4 h-4" />
                {r}
              </label>
            ))}
          </div>
        </fieldset>
        <label htmlFor="cancel-note" className="block mt-3 text-[13px] font-bold text-ink-muted mb-1">
          {reason === 'Other' ? <>Reason for the customer <span className="text-danger">*</span></> : 'Message for the customer (optional)'}
        </label>
        <input id="cancel-note" type="text" value={note} onChange={e => setNote(e.target.value)} maxLength={250} disabled={busy}
          className="w-full rounded-control border border-line-2 px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-focus/40" />
        {told && <p className="mt-2 mb-0 text-[13px] text-ink-muted">The customer reads: “Your booking #{b.id} … was cancelled: {told}”</p>}
        {loading ? loadingLine : (
          <ul className="mt-3 mb-0 p-0 list-none space-y-1.5 text-[13.5px]">
            {crew.length > 0 && <CheckRow>{crew.join(', ')} {crew.length === 1 ? 'is' : 'are'} told they no longer need to go.</CheckRow>}
            {money?.paid > 0 && <CheckRow warn>The customer has paid <b>{peso(money.paid)}</b>. Refund it in PayMongo (or return the cash) and record it in billing.</CheckRow>}
            {money?.open_requests?.length > 0 && <CheckRow warn>{money.open_requests.length} open payment link{money.open_requests.length === 1 ? '' : 's'} ({peso(money.open_requests.reduce((s, r) => s + r.amount, 0))}) will be cancelled, so they can’t be paid.</CheckRow>}
            <CheckRow>The booking, its payments and history are kept.</CheckRow>
          </ul>
        )}
        {failLine}
      </ConfirmDialog>
    );
  }

  if (status === 'Pending') {
    // Reopen a cancelled booking: back to "To confirm"; the server unassigns the crew and tells the customer
    const past = daysFromToday(b.scheduled_date) < 0;
    const hadCrew = (b.assigned_crew_names || []).length > 0;
    return (
      <ConfirmDialog open tone="primary" title={`Reopen booking #${b.id}?`} confirmLabel="Reopen booking" busy={busy}
        reason={{ label: 'Note for the customer (optional)', placeholder: 'e.g. Glad we could sort it out' }}
        onConfirm={({ reason: msg }) => onConfirm({ note: msg })} onCancel={onCancel}>
        <ul className="m-0 p-0 list-none space-y-1.5 text-[14px]">
          {b.cancel_reason && <CheckRow>It was cancelled: <i>{b.cancel_reason}</i></CheckRow>}
          <CheckRow ok>It goes back to <b>To confirm</b>. The customer is told it’s active again.</CheckRow>
          {hadCrew && <CheckRow warn>{b.assigned_crew_names.join(', ')} {b.assigned_crew_names.length === 1 ? 'was' : 'were'} told not to go, so {b.assigned_crew_names.length === 1 ? 'they are' : 'they’re'} unassigned. Assign the crew again after you confirm.</CheckRow>}
          {past && <CheckRow warn>Its date ({fmtDay(b.scheduled_date)}) has passed. Reschedule it after reopening.</CheckRow>}
          <CheckRow>Payment links cancelled with the booking stay cancelled. Send new ones from billing if needed.</CheckRow>
        </ul>
      </ConfirmDialog>
    );
  }

  if (status === 'Installing') {
    return (
      <ConfirmDialog open title={`Send booking #${b.id} back to the crew?`} confirmLabel="Send back" tone="primary" busy={busy}
        confirmDisabled={!note.trim()} onConfirm={() => onConfirm({ note })} onCancel={onCancel}>
        <label htmlFor="sendback-note" className="block text-[13px] font-bold text-ink-muted mb-1">What still needs doing? <span className="text-danger">*</span></label>
        <textarea id="sendback-note" rows={3} value={note} onChange={e => setNote(e.target.value)} maxLength={300} disabled={busy}
          placeholder="e.g. Mulch the front bed and re-take the After photo"
          className="w-full rounded-control border border-line-2 px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-focus/40" />
        <p className="mt-2 mb-0 text-[13px] text-ink-muted">
          {crew.length ? `${crew.join(', ')} get${crew.length === 1 ? 's' : ''} this in their notification.` : 'The assigned crew get this in their notification.'} The job moves back to “In the field”.
        </p>
      </ConfirmDialog>
    );
  }

  // Finished: approve & close
  const ph = check?.photos || {};
  const stages = check?.stages;
  return (
    <ConfirmDialog open tone="primary" title={`Approve & close booking #${b.id}?`} confirmLabel="Approve & close" busy={busy}
      onConfirm={() => onConfirm({})} onCancel={onCancel}>
      {loading ? loadingLine : (
        <ul className="m-0 p-0 list-none space-y-2 text-[14px]">
          {stages && (
            <CheckRow ok={!stages.missing.length} warn={stages.missing.length > 0}>
              {stages.missing.length ? <>Crew stages not done: <b>{stages.missing.join(', ')}</b></> : `All crew stages done (${stages.done.join(', ')})`}
            </CheckRow>
          )}
          {check?.photos && (
            <CheckRow ok={ph.AFTER > 0} warn={!ph.AFTER}>
              Photos: {ph.BEFORE} before · {ph.DURING} during · <b>{ph.AFTER} after</b>{!ph.AFTER && ' — no photo of the finished garden'}
            </CheckRow>
          )}
          {money && (
            <CheckRow ok={money.remaining <= 0} warn={money.remaining > 0}>
              {money.remaining > 0 ? <><b>{peso(money.remaining)}</b> of {peso(money.total)} is still unpaid{money.open_requests.length ? ` (${money.open_requests.length} payment link${money.open_requests.length === 1 ? '' : 's'} open)` : ''}</> : `Fully paid (${peso(money.paid)})`}
            </CheckRow>
          )}
          {check?.problems?.length > 0 && (
            <CheckRow warn>
              The crew reported: {check.problems.map(p => p.text).join(' · ')}
            </CheckRow>
          )}
        </ul>
      )}
      {failLine}
      <p className="mt-3 mb-0">The customer is told the project is complete and can leave a review. A portfolio draft is made from the photos.</p>
    </ConfirmDialog>
  );
}

/* ─── Reschedule: date, time and a reason (the customer and the crew are told it) ──────────────────
   Shows the assigned crew's other jobs on the new day and refuses past or blocked days (the server checks too:
   POST bookings/:id/reschedule/). */
function RescheduleDialog({ api, authHeaders, booking, toast, onDone, onCancel }) {
  const b = booking;
  const today = isoDay(new Date());
  const [date, setDate] = useState(b.scheduled_date >= today ? b.scheduled_date : today);
  // Older bookings keep a free-text time ("8:00 AM - 10:00 AM"): offer to keep it, so moving the date
  // doesn't quietly change the time too (the server accepts the booking's own time unchanged)
  const legacyTime = b.preferred_time && !TIMES[b.preferred_time] ? b.preferred_time : '';
  const [time, setTime] = useState(TIMES[b.preferred_time] ? b.preferred_time : (legacyTime || 'anytime'));
  const [reason, setReason] = useState('');
  const [blocked, setBlocked] = useState(null);   // Set of YYYY-MM-DD
  const [day, setDay] = useState(null);           // the new day's schedule
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`${api}/blackout-dates/`).then(r => (r.ok ? r.json() : [])).then(rows => setBlocked(new Set(rows.map(x => x.date))))
      .catch(() => setBlocked(new Set()));
  }, [api]);
  useEffect(() => {
    if (!date) return undefined;
    let live = true;
    fetch(`${api}/bookings/schedule/?from=${date}&to=${date}`, { headers: authHeaders })
      .then(r => (r.ok ? r.json() : null)).then(d => { if (live) setDay(d); }).catch(() => { if (live) setDay(null); });
    return () => { live = false; };
  }, [api, authHeaders, date]);

  const isPast = !!date && date < today;
  const isBlocked = !!date && !!blocked?.has(date);
  const unchanged = date === b.scheduled_date && time === b.preferred_time;
  const crewIds = b.assigned_crew || [];
  const busy = day ? crewIds.map(id => ({
    name: (day.crew || []).find(c => c.id === id)?.name || 'Crew member',
    jobs: (day.bookings || []).filter(x => x.id !== b.id && x.crew.includes(id) && OPEN.includes(x.status)).length,
    off: offRulesOut(day.days?.[String(id)]?.[date], time) ? day.days[String(id)][date].label : '',
    half: (() => {   // off the other half, or off half a day and the visit is any time: a warning
      const cell = day.days?.[String(id)]?.[date];
      return cell?.state === 'off' && cell.part && !offRulesOut(cell, time) ? cell : null;
    })(),
  })) : [];

  const save = async () => {
    setSaving(true); setError('');
    try {
      const r = await fetch(`${api}/bookings/${b.id}/reschedule/`, {
        method: 'POST', headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ scheduled_date: date, preferred_time: time, reason }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setError(firstError(d)); setSaving(false); return; }
      toast(`Booking #${b.id} moved to ${fmtDay(date)}. The customer and the crew were told why.`);
      if (d.crew_busy?.length) toast(`${d.crew_busy.map(c => c.name).join(', ')} already ${d.crew_busy.length === 1 ? 'has' : 'have'} other jobs that day.`, 'error');
      if (d.crew_unavailable?.length) toast(`${d.crew_unavailable.map(c => `${c.name} (${c.reason})`).join(', ')} can’t work then. Reassign the crew.`, 'error');
      onDone(d);
    } catch {
      setError('Network error. Please try again.');
      setSaving(false);
    }
  };

  const input = 'w-full rounded-control border border-line-2 px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-focus/40';
  return (
    <ConfirmDialog open tone="primary" title={`Reschedule booking #${b.id}`} confirmLabel="Move booking" busy={saving}
      confirmDisabled={!date || isPast || isBlocked || unchanged || !reason.trim()} onConfirm={save} onCancel={onCancel}>
      <p className="m-0 mb-3 text-[13.5px]">Now: <b>{fmtDay(b.scheduled_date, { weekday: 'long', month: 'long', day: 'numeric' })}</b> · {TIMES[b.preferred_time] || b.preferred_time || 'Any time'}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="rs-date" className="block text-[13px] font-bold text-ink-muted mb-1">New date</label>
          <input id="rs-date" type="date" min={today} value={date} onChange={e => setDate(e.target.value)} disabled={saving} className={input} />
        </div>
        <div>
          <label htmlFor="rs-time" className="block text-[13px] font-bold text-ink-muted mb-1">Time</label>
          <select id="rs-time" value={time} onChange={e => setTime(e.target.value)} disabled={saving} className={`${input} bg-surface`}>
            {legacyTime && <option value={legacyTime}>Keep {legacyTime}</option>}
            {Object.entries(TIMES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
      </div>
      {isPast && <p className="m-0 mt-2 text-[13px] text-danger">Pick today or a later date.</p>}
      {isBlocked && <p className="m-0 mt-2 text-[13px] text-danger">That day is blocked in Availability.</p>}
      {unchanged && !isPast && <p className="m-0 mt-2 text-[13px] text-ink-muted">Pick a different date or time.</p>}
      {crewIds.length > 0 && date && !isPast && (
        <ul className="mt-3 mb-0 p-0 list-none space-y-1.5 text-[13.5px]">
          {!day ? <li className="text-ink-muted">Checking the crew’s day…</li> : busy.map(c => (
            <CheckRow key={c.name} ok={!c.jobs && !c.off && !c.half} warn={c.jobs > 0 || !!c.off || !!c.half}>
              {c.name}: {c.off ? `${c.off}. Reassign after moving`
                : c.half ? `${PART_WORD[c.half.part]} off${partOfTime(time) ? '' : `: pick the ${c.half.part === 'am' ? 'afternoon' : 'morning'}`}`
                  + (c.jobs ? `, ${c.jobs} other job${c.jobs === 1 ? '' : 's'}` : '')
                : c.jobs ? `${c.jobs} other job${c.jobs === 1 ? '' : 's'} that day` : 'free that day'}
            </CheckRow>
          ))}
        </ul>
      )}
      <label htmlFor="rs-reason" className="block mt-3 text-[13px] font-bold text-ink-muted mb-1">Why is it moving? <span className="text-danger">*</span></label>
      <input id="rs-reason" type="text" value={reason} onChange={e => setReason(e.target.value)} maxLength={200} disabled={saving}
        placeholder="e.g. The plants arrive a day late" className={input} />
      <p className="m-0 mt-2 text-[13px] text-ink-muted">The customer and the assigned crew get the new date and this reason.</p>
      {error && <p role="alert" className="m-0 mt-2 text-[13px] font-semibold text-danger">{error}</p>}
    </ConfirmDialog>
  );
}

/* ─── Edit the booking's details: contact number, customer notes, address (with its map pin) ──────
   Plain PATCH bookings/:id/ (office): each change is logged; a new address is sent to the crew and customer. */
function DetailsEditor({ api, authHeaders, booking, toast, onSaved, onCancel }) {
  const b = booking;
  const startAddress = b.address_detail?.city_code
    ? { city_code: b.address_detail.city_code, barangay_code: b.address_detail.barangay_code, street: b.address_detail.street || '',
        landmark: b.address_detail.landmark || '', lat: b.address_detail.lat ?? b.site_lat, lng: b.address_detail.lng ?? b.site_lng, source: 'pin' }
    : null;
  const [contact, setContact] = useState(b.contact_number || '');
  const [notes, setNotes] = useState(b.notes || '');
  const [address, setAddress] = useState(startAddress);
  const [editAddress, setEditAddress] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const addressChanged = editAddress && JSON.stringify(address && toPayload(address)) !== JSON.stringify(startAddress && toPayload(startAddress));
  const workStarted = ['Installing', 'For Review'].includes(b.status);

  const save = async (e) => {
    e.preventDefault();
    const changes = {};
    if (contact.trim() !== (b.contact_number || '')) changes.contact_number = contact.trim();
    if (notes !== (b.notes || '')) changes.notes = notes;
    if (addressChanged) {
      if (!addressReady(address)) { setError('Finish the address: town, barangay, street and the map pin.'); return; }
      changes.address = toPayload(address);
    }
    if (!Object.keys(changes).length) { onCancel(); return; }
    setSaving(true); setError('');
    try {
      const r = await fetch(`${api}/bookings/${b.id}/`, {
        method: 'PATCH', headers: { ...authHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify(changes),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setError(firstError(d)); setSaving(false); return; }
      toast(changes.address ? 'Details saved. The crew and the customer were told about the new address.' : 'Details saved.');
      onSaved(d);
    } catch {
      setError('Network error. Please try again.');
      setSaving(false);
    }
  };

  const input = 'w-full rounded-control border border-line-2 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-focus/40';
  return (
    <form onSubmit={save} className="mt-2 space-y-3 rounded-card border border-line bg-canvas p-3">
      <div>
        <label htmlFor="ed-contact" className="block text-[12px] font-bold text-ink-muted mb-1">Contact number</label>
        <input id="ed-contact" type="tel" value={contact} onChange={e => setContact(e.target.value)} maxLength={20} className={input} />
      </div>
      <div>
        <label htmlFor="ed-notes" className="block text-[12px] font-bold text-ink-muted mb-1">Customer notes</label>
        <textarea id="ed-notes" rows={2} value={notes} onChange={e => setNotes(e.target.value)} className={input} />
      </div>
      {!editAddress ? (
        <button type="button" onClick={() => setEditAddress(true)} className="text-sm font-semibold text-accent bg-transparent border-none p-0 cursor-pointer underline">
          Change the address…
        </button>
      ) : (
        <div>
          {workStarted && <p className="m-0 mb-2 text-[12.5px] text-warning font-semibold">Work has started: the crew checked in at the current pin. Change it only to fix a mistake.</p>}
          <AddressPicker value={address} onChange={setAddress} signedIn={false} allowSave={false} mapHeight={200} />
          <p className="m-0 mt-1.5 text-[12px] text-ink-muted">The crew and the customer are told the new address.</p>
        </div>
      )}
      {error && <p role="alert" className="m-0 text-[13px] font-semibold text-danger">{error}</p>}
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={onCancel} disabled={saving} className="h-9 px-3 rounded-control border border-line-2 bg-surface text-sm font-semibold text-ink-2 cursor-pointer">Cancel</button>
        <button type="submit" disabled={saving} className="h-9 px-4 rounded-control border-none bg-accent hover:bg-accent-hover text-white text-sm font-bold cursor-pointer disabled:opacity-50">
          {saving ? 'Saving…' : 'Save details'}
        </button>
      </div>
    </form>
  );
}

/* ─── History: everything that happened to the booking, newest first (GET bookings/:id/history/) ────
   One list for the booking and its project: who confirmed, moved, assigned, finished stages, signed off,
   cancelled (and why), reopened; payments; what the crew reported; the customer's own changes. */
const HISTORY_GROUPS = [['all', 'All'], ['office', 'Office'], ['crew', 'Crew'], ['customer', 'Customer'], ['money', 'Money']];
const HISTORY_LOOK = {
  office: { dot: 'bg-info-bg text-info', label: 'Office' },
  crew: { dot: 'bg-warning-bg text-warning', label: 'Crew' },
  customer: { dot: 'bg-warning-bg text-warning', label: 'Customer' },
  money: { dot: 'bg-sage-tint text-accent', label: 'Money' },
};
const HISTORY_SHOWN = 12;

function BookingHistory({ api, authHeaders, bookingId, stamp }) {
  const [state, setState] = useState({ key: null, rows: [], error: '' });
  const [show, setShow] = useState('all');
  const [all, setAll] = useState(false);
  const key = `${bookingId}:${stamp}`;
  useEffect(() => {
    let live = true;
    fetch(`${api}/bookings/${bookingId}/history/`, { headers: authHeaders })
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(d => { if (live) setState({ key, rows: d.results || [], error: '' }); })
      .catch(() => { if (live) setState({ key, rows: [], error: 'Could not load the history.' }); });
    return () => { live = false; };
  }, [api, authHeaders, bookingId, key]);

  const loading = state.key !== key && !state.rows.length;
  const rows = state.rows.filter(r => show === 'all' || r.group === show);
  const shown = all ? rows : rows.slice(0, HISTORY_SHOWN);
  const dayOf = (iso) => new Date(iso).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  return (
    <section>
      <h3 className="text-caption font-bold text-ink-subtle mb-2">History</h3>
      <div role="group" aria-label="Show" className="flex gap-1.5 overflow-x-auto pb-1 mb-2">
        {HISTORY_GROUPS.map(([k, label]) => {
          const n = k === 'all' ? state.rows.length : state.rows.filter(r => r.group === k).length;
          return (
            <button key={k} type="button" aria-pressed={show === k} onClick={() => { setShow(k); setAll(false); }}
              className={`shrink-0 h-8 px-3 rounded-full border text-xs font-semibold cursor-pointer ${show === k ? 'bg-ink border-ink text-white' : 'bg-surface border-line text-ink-muted'}`}>
              {label} <span className={show === k ? 'text-line-2' : 'text-ink-subtle'}>{n}</span>
            </button>
          );
        })}
      </div>
      {loading ? <div className="h-16 rounded-card bg-canvas animate-pulse" />
        : state.error ? <p className="m-0 text-sm text-ink-muted">{state.error}</p>
        : !rows.length ? <p className="m-0 text-sm text-ink-muted">Nothing here yet.</p>
        : (
          <>
            <ol className="m-0 p-0 list-none">
              {shown.map((r, i) => {
                const day = dayOf(r.at);
                const header = i === 0 || dayOf(shown[i - 1].at) !== day;
                const look = HISTORY_LOOK[r.group] || HISTORY_LOOK.office;
                return (
                  <li key={r.key}>
                    {header && <p className={`m-0 ${i ? 'mt-3' : ''} mb-1.5 text-caption font-bold text-ink-subtle `}>{day}</p>}
                    <div className="flex gap-2.5 pb-2.5">
                      <span className={`shrink-0 mt-0.5 h-5 px-1.5 rounded-full text-caption font-bold inline-flex items-center ${look.dot}`}>{look.label}</span>
                      <div className="min-w-0 text-[13px]">
                        <p className="m-0 text-ink leading-snug break-words">{r.text}</p>
                        {r.reason && <p className="m-0 mt-0.5 text-ink-muted italic break-words">{r.kind === 'job_sent_back' || r.kind === 'booking_reopened' ? 'Note' : 'Reason'}: {r.reason}</p>}
                        <p className="m-0 mt-0.5 text-[11.5px] text-ink-subtle">
                          {new Date(r.at).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })}{r.by && ` · ${r.by}`}
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
            {rows.length > HISTORY_SHOWN && (
              <button type="button" onClick={() => setAll(v => !v)}
                className="text-xs font-bold text-accent bg-transparent border-none p-0 cursor-pointer">
                {all ? 'Show less' : `Show all ${rows.length}`}
              </button>
            )}
          </>
        )}
    </section>
  );
}

/* ─── Booking detail panel ───────────────────────────────────────────────── */
function BookingDrawer({ api, authHeaders, toast, open, busy, stamp, onClose, onStatus, onChanged, onOpenDesign, onOpenBilling }) {
  const [booking, setBooking] = useState(open.initial || null);
  const [failed, setFailed]   = useState(false);
  const [moving, setMoving]   = useState(false);   // the Reschedule dialog
  const [editing, setEditing] = useState(false);   // the details editor in the Customer section
  const [reload, setReload]   = useState(0);
  const closeRef = useRef(null);
  const crewRef  = useRef(null);

  // Always show the freshest copy (it may have changed since the list loaded)
  useEffect(() => {
    let cancelled = false;
    fetch(`${api}/bookings/${open.id}/`, { headers: authHeaders })
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(b => { if (!cancelled) setBooking(b); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [api, authHeaders, open.id, stamp, reload]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (open.focus === 'crew' && booking && crewRef.current) crewRef.current.scrollIntoView({ block: 'start' });
  }, [open.focus, booking?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (status) => { if (await onStatus(booking, status) && ['Cancelled', 'Finished'].includes(status)) onClose(); };

  const downloadJobSheet = async () => {
    const err = await downloadWithAuth(`${api}/bookings/${booking.id}/generate_pdf/`, authHeaders, `job-sheet-${booking.id}.pdf`);
    if (err) toast(err, 'error');
  };

  const b = booking;
  const mapUrl = b && (b.site_lat && b.site_lng
    ? `https://www.google.com/maps/search/?api=1&query=${b.site_lat},${b.site_lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.service_address || '')}`);
  const design = b?.design_details;
  const showCrew = b && OPEN.includes(b.status) && b.status !== 'For Review';

  return (
    <div className="fixed inset-0 z-[150] flex justify-end" role="dialog" aria-modal="true" aria-label={`Booking ${open.id}`}>
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div className="relative w-full sm:max-w-lg h-full bg-surface shadow-2xl flex flex-col">
        <div className="flex items-start justify-between gap-3 p-4 border-b border-line">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-ink truncate">{b ? `${SERVICES[b.service_type] || b.service_type}` : 'Booking'} <span className="text-ink-subtle">#{open.id}</span></h2>
            {b && (
              <>
                <p className="text-sm text-ink-muted font-semibold">{fmtDay(b.scheduled_date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · {TIMES[b.preferred_time] || b.preferred_time || 'Any time'}</p>
                <div className="flex flex-wrap items-center gap-2 mt-2"><StatusPill status={b.status} /><WhenTag booking={b} /></div>
              </>
            )}
          </div>
          <button ref={closeRef} onClick={onClose} aria-label="Close" className="p-2 rounded-control text-ink-subtle hover:text-ink hover:bg-sunken bg-transparent border-none cursor-pointer"><X size={18} /></button>
        </div>

        {!b ? (
          <div className="flex-1 flex items-center justify-center text-sm text-ink-muted p-6">
            {failed ? 'Could not load this booking.' : <RefreshCw size={20} className="animate-spin text-ink-subtle" />}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {b.status === 'For Review' && (
              <div className="p-3 rounded-card bg-info-bg border border-info-border/50 text-sm text-info">
                <b>The crew marked this job finished.</b> Check the progress photos below, then approve it or send it back.
                {b.tracker?.remaining_balance > 0 && <span className="block mt-1 text-warning font-semibold">{peso(b.tracker.remaining_balance)} of the project is still unpaid.</span>}
              </div>
            )}
            {b.status === 'Pending' && (
              <div className="p-3 rounded-card bg-warning-bg border border-warning-border/50 text-sm text-warning">
                New request. Check the address, date and design, then confirm it so it can be assigned to a crew.
              </div>
            )}
            {b.status === 'Cancelled' && (
              <div className="p-3 rounded-card bg-danger-bg border border-danger-border/50 text-sm text-danger">
                <b>Cancelled{b.cancelled_at ? ` on ${new Date(b.cancelled_at).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}.</b>
                {' '}{b.cancel_reason ? `Reason: ${b.cancel_reason}` : 'No reason was recorded (cancelled before reasons were asked).'}
              </div>
            )}

            <section>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-caption font-bold text-ink-subtle m-0">Customer</h3>
                {OPEN.includes(b.status) && !editing && (
                  <button onClick={() => setEditing(true)} className="text-xs font-bold text-accent bg-transparent border-none cursor-pointer p-1">Edit details</button>
                )}
              </div>
              <p className="font-bold text-ink">{b.customer_name}</p>
              <div className="mt-2 space-y-1.5 text-sm">
                {b.contact_number && <a href={`tel:${b.contact_number}`} className="flex items-center gap-2 text-accent font-semibold no-underline"><Phone size={14} />{b.contact_number}</a>}
                {b.customer_email && <a href={`mailto:${b.customer_email}`} className="flex items-center gap-2 text-ink-muted no-underline break-all"><Mail size={14} className="shrink-0" />{b.customer_email}</a>}
                {b.service_address && (
                  <a href={mapUrl} target="_blank" rel="noreferrer" className="flex items-start gap-2 text-ink-muted no-underline">
                    <MapPin size={14} className="shrink-0 mt-0.5" /><span>{b.service_address} <span className="text-accent font-semibold whitespace-nowrap">Open map</span></span>
                  </a>
                )}
              </div>
              {b.notes && <p className="mt-3 text-sm text-ink-muted bg-canvas border border-line rounded-card p-3 whitespace-pre-line"><span className="block text-caption font-bold text-ink-subtle mb-1">Customer notes</span>{b.notes}</p>}
              {editing && (
                <DetailsEditor api={api} authHeaders={authHeaders} booking={b} toast={toast} onCancel={() => setEditing(false)}
                  onSaved={(nb) => { setBooking(nb); setEditing(false); onChanged(); }} />
              )}
            </section>

            {design && (
              <section>
                <h3 className="text-caption font-bold text-ink-subtle mb-2">Design</h3>
                <div className="flex gap-3">
                  {design.image_url
                    ? <img src={design.image_url} alt="" className="w-24 h-20 rounded-card object-cover bg-sunken shrink-0" />
                    : <div className="w-24 h-20 rounded-card bg-sage-wash flex items-center justify-center shrink-0"><Layers size={24} className="text-sage" /></div>}
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold text-ink truncate">{design.name || 'Garden design'}</p>
                    {design.dimensions?.width && <p className="text-xs text-ink-muted">{design.dimensions.width}m × {design.dimensions.length}m lot ({design.dimensions.terrainType || 'flat'})</p>}
                    {design.total_cost > 0 && <p className="text-xs font-bold text-accent">Estimate {peso(design.total_cost)}</p>}
                    <CustomerEditsNote dimensions={design.dimensions} className="mt-1.5" />
                    <button onClick={() => onOpenDesign(design)} className="mt-1.5 inline-flex items-center gap-1.5 h-8 px-3 rounded-control text-xs font-bold bg-accent hover:bg-accent-hover text-white border-none cursor-pointer">
                      <Layers size={13} /> Preview 3D
                    </button>
                  </div>
                </div>
                <PlantBOM breakdown={design.plant_breakdown} />
                {/* Final design: adjust after the site visit, send, customer approves (design_review.py) */}
                <OfficeDesignApproval booking={b} onChanged={(nb) => { setBooking(nb); onChanged(); }} />
              </section>
            )}

            {showCrew && <div ref={crewRef}><CrewPicker api={api} authHeaders={authHeaders} toast={toast} booking={b} onSaved={(nb) => { setBooking(nb); onChanged(); }} /></div>}
            {!showCrew && (b.assigned_crew_names || []).length > 0 && (
              <section>
                <h3 className="text-caption font-bold text-ink-subtle mb-2">Crew</h3>
                <p className="text-sm text-ink-2 flex items-center gap-2"><UserCheck size={14} className="text-accent" />{b.assigned_crew_names.join(', ')}</p>
              </section>
            )}

            {(b.tracker || ['Preparing', 'Installing', 'For Review', 'Finished'].includes(b.status)) && b.status !== 'Cancelled' && (
              <section>
                <h3 className="text-caption font-bold text-ink-subtle mb-2">Progress</h3>
                <ProjectTimeline api={api} authHeaders={authHeaders} toast={toast} booking={b}
                  onChanged={() => { setReload(n => n + 1); onChanged(); }} />
                {['Preparing', 'Installing', 'For Review', 'Finished'].includes(b.status) && (
                  <div className="mt-4"><ProgressPhotos booking={b} toast={toast} canUpload={false} /></div>
                )}
              </section>
            )}

            {['Preparing', 'Installing', 'For Review', 'Finished', 'Cancelled'].includes(b.status) && (
              <JobMaterials api={api} authHeaders={authHeaders} booking={b} toast={toast} />
            )}

            {b.status !== 'Cancelled' && (
              <section>
                <h3 className="text-caption font-bold text-ink-subtle mb-2">Project &amp; billing</h3>
                <button onClick={() => onOpenBilling(b)}
                  className="w-full text-left bg-canvas hover:bg-sunken border border-line rounded-card px-3 py-2.5 cursor-pointer">
                  {b.tracker ? (
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="text-ink-muted"><b className="text-ink">{peso(b.tracker.amount_paid)}</b> of {peso(b.tracker.total_price)} paid</span>
                      <BillingChip tracker={b.tracker} />
                    </div>
                  ) : <span className="text-sm font-semibold text-ink-muted">+ Set up project billing</span>}
                </button>
              </section>
            )}

            <BookingHistory api={api} authHeaders={authHeaders} bookingId={b.id} stamp={`${stamp}-${reload}-${b.updated_at}`} />
          </div>
        )}

        {b && (
          <div className="p-4 border-t border-line space-y-2 bg-canvas">
            {b.status === 'Pending' && (
              <button onClick={() => act('Preparing')} disabled={busy}
                className="w-full h-11 rounded-card text-sm font-bold bg-accent hover:bg-accent-hover text-on-accent border-none cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2">
                <CheckCircle2 size={16} /> Confirm booking
              </button>
            )}
            {b.status === 'For Review' && (
              <div className="flex gap-2">
                <button onClick={() => act('Installing')} disabled={busy}
                  className="flex-1 h-11 rounded-card text-sm font-bold bg-surface hover:bg-canvas text-ink-2 border border-line-2 cursor-pointer disabled:opacity-50">Send back to crew</button>
                <button onClick={() => act('Finished')} disabled={busy}
                  className="flex-1 h-11 rounded-card text-sm font-bold bg-accent hover:bg-accent-hover text-white border-none cursor-pointer disabled:opacity-50">Approve &amp; close</button>
              </div>
            )}
            <div className="flex gap-2">
              {b.status !== 'Cancelled' && (
                <button onClick={downloadJobSheet}
                  className="flex-1 h-10 rounded-card text-sm font-semibold bg-surface hover:bg-canvas text-ink-2 border border-line cursor-pointer inline-flex items-center justify-center gap-2">
                  <FileDown size={15} /> Job sheet
                </button>
              )}
              {['Pending', 'Preparing', 'Installing'].includes(b.status) && (
                <button onClick={() => setMoving(true)} disabled={busy}
                  className="flex-1 h-10 rounded-card text-sm font-semibold bg-surface hover:bg-canvas text-ink-2 border border-line cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50">
                  <CalendarDays size={15} /> Reschedule
                </button>
              )}
              {OPEN.includes(b.status) && (
                <button onClick={() => act('Cancelled')} disabled={busy}
                  className="flex-1 h-10 rounded-card text-sm font-bold bg-surface hover:bg-danger-bg text-danger border border-danger-border/50 cursor-pointer disabled:opacity-50">Cancel booking</button>
              )}
              {b.status === 'Cancelled' && (
                <button onClick={() => act('Pending')} disabled={busy}
                  className="flex-1 h-10 rounded-card text-sm font-bold bg-surface hover:bg-sage-wash text-accent border border-sage cursor-pointer disabled:opacity-50">Reopen booking</button>
              )}
            </div>
          </div>
        )}
      </div>
      {moving && b && (
        <RescheduleDialog api={api} authHeaders={authHeaders} booking={b} toast={toast} onCancel={() => setMoving(false)}
          onDone={(nb) => { setBooking(nb); setMoving(false); onChanged(); }} />
      )}
    </div>
  );
}

/* ─── Crew assignment, with each person's load that day ──────────────────── */
function CrewPicker({ api, authHeaders, toast, booking, onSaved }) {
  // Every crew member's standing across the job's days (BACKEND crew_schedule.py, GET crew-options):
  // available · warn (other jobs, rest day) · unavailable (off, or declined this job). Unavailable people are
  // listed collapsed with their reason, not hidden: the office sees why, and can still assign with a reason.
  const [opts, setOpts]       = useState(null);
  const [chosen, setChosen]   = useState(() => new Set(booking.assigned_crew || []));
  const [saving, setSaving]   = useState(false);
  const [showOut, setShowOut] = useState(false);
  const [override, setOverride] = useState(null);   // the unavailable people picked: asks "assign anyway?"
  const assignedKey = (booking.assigned_crew || []).join(',');

  useEffect(() => {
    let live = true;
    fetch(`${api}/bookings/${booking.id}/crew-options/`, { headers: authHeaders })
      .then(r => (r.ok ? r.json() : null)).then(d => { if (live) setOpts(d); }).catch(() => { if (live) setOpts(null); });
    return () => { live = false; };
  }, [api, authHeaders, booking.id, booking.scheduled_date, assignedKey]);

  const rows = opts?.crew || [];
  const rec = crewRecommendation(booking);
  const dirty = chosen.size !== (booking.assigned_crew || []).length || [...chosen].some(id => !(booking.assigned_crew || []).includes(id));
  const toggle = (id) => setChosen(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const pickedOut = rows.filter(r => chosen.has(r.id) && !r.assigned && r.group === 'unavailable');

  const save = async (overrideReason = '') => {
    setSaving(true);
    try {
      const r = await fetch(`${api}/bookings/${booking.id}/assign_crew/`, {
        method: 'POST', headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ crew_ids: [...chosen], ...(overrideReason && { override_reason: overrideReason }) }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 409 && d.unavailable) setOverride(d.unavailable);
      else if (r.ok) {
        setOverride(null);
        toast(chosen.size ? `Crew saved for booking #${booking.id}. They have been notified.` : 'Crew removed.');
        if (d.warnings?.length) toast(`Heads up: ${d.warnings.join(' · ')}`, 'error');
        onSaved(d);
      } else toast(d.error || d.detail || 'Could not save the crew.', 'error');
    } catch {
      toast('Network error. Please try again.', 'error');
    }
    setSaving(false);
  };

  const start = opts?.start || booking.scheduled_date;
  const end = opts?.end || start;
  const title = end && end !== start ? `${fmtDay(start)} – ${fmtDay(end)}` : fmtDay(start);
  const GROUPS = [
    ['available', 'Available', 'text-accent'],
    ['warn', 'Already working (or full), or a rest day', 'text-warning'],
    ['unavailable', 'Not available', 'text-ink-muted'],
  ];
  const row = (c) => (
    <li key={c.id}>
      <label className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer ${chosen.has(c.id) ? (c.group === 'unavailable' && !c.assigned ? 'bg-danger-bg' : 'bg-sage-wash') : c.group === 'unavailable' ? 'bg-canvas' : 'bg-surface hover:bg-canvas'}`}>
        <input type="checkbox" checked={chosen.has(c.id)} onChange={() => toggle(c.id)} className="w-4 h-4 accent-accent shrink-0" />
        <span className={`flex-1 text-sm font-semibold ${c.group === 'unavailable' ? 'text-ink-muted' : 'text-ink'}`}>
          {c.name}{c.assigned && <span className="ml-1.5 text-caption font-bold text-ink-subtle">on it</span>}
        </span>
        <span className={`text-xs font-semibold text-right ${c.group === 'available' ? 'text-accent' : c.state === 'full' ? 'text-danger' : c.group === 'warn' ? 'text-warning' : 'text-ink-muted'}`}
          title={c.busy.map(b => `${fmtDay(b.date)}: ${b.jobs.map(j => `#${j}`).join(', ')}`).join('\n')}>
          {c.state === 'free' ? (end !== start ? 'Free all days' : 'Free that day') : c.reason}
        </span>
      </label>
    </li>
  );

  return (
    <section>
      <h3 className="text-caption font-bold text-ink-subtle mb-2 flex items-center gap-1.5"><UserCheck size={12} /> Crew for {title}</h3>
      {rec && (
        <p className={`text-xs rounded-control px-3 py-2 mb-2 border ${chosen.size && chosen.size < rec.count ? 'bg-warning-bg border-warning-border/50 text-warning' : 'bg-info-bg border-info-border/50 text-info'}`}>
          Suggested: <b>{rec.label}</b>{rec.area ? ` for a ${Math.round(rec.area)} sqm lot` : ''}.
          {chosen.size > 0 && chosen.size < rec.count && ` Only ${chosen.size} picked.`}
        </p>
      )}
      {/* What each crew size means in days (BACKEND duration.by_crew_size) */}
      {opts?.days_by_crew && Object.keys(opts.days_by_crew).length > 0 && (
        <p className="text-xs rounded-control px-3 py-2 mb-2 border border-line bg-canvas text-ink-2">
          {Object.entries(opts.days_by_crew).map(([n, d]) => (
            <span key={n} className={`inline-block mr-3 ${Number(n) === (chosen.size || 0) ? 'font-bold text-accent' : ''}`}>
              {n} crew → {d.high > d.low ? `${d.low}–${d.high}` : d.low} day{d.high === 1 ? '' : 's'}
            </span>
          ))}
        </p>
      )}
      {!opts ? (
        <p className="text-sm text-ink-subtle">Loading crew…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-ink-muted">No field crew accounts yet. Add them under User Accounts.</p>
      ) : (
        <div className="space-y-2">
          {GROUPS.map(([key, label, tint]) => {
            const list = rows.filter(r => r.group === key);
            if (!list.length) return null;
            const collapsed = key === 'unavailable' && !showOut && !list.some(r => chosen.has(r.id));
            return (
              <div key={key}>
                {key === 'unavailable' ? (
                  <button type="button" onClick={() => setShowOut(v => !v)} aria-expanded={!collapsed}
                    className={`mb-1 p-0 bg-transparent border-none cursor-pointer text-caption font-bold inline-flex items-center gap-1 ${tint}`}>
                    {label} ({list.length}) <ChevronDown size={12} className={collapsed ? '' : 'rotate-180'} />
                  </button>
                ) : (
                  <p className={`m-0 mb-1 text-caption font-bold ${tint}`}>{label} ({list.length})</p>
                )}
                {!collapsed && <ul className="border border-line rounded-card divide-y divide-line overflow-hidden m-0 p-0 list-none">{list.map(row)}</ul>}
              </div>
            );
          })}
        </div>
      )}
      {dirty && (
        <button onClick={() => (pickedOut.length ? setOverride(pickedOut.map(r => ({ id: r.id, name: r.name, reason: r.reason }))) : save())} disabled={saving}
          className="mt-2 w-full h-10 rounded-card text-sm font-bold bg-accent hover:bg-accent-hover text-white border-none cursor-pointer disabled:opacity-50">
          {saving ? 'Saving…' : chosen.size ? `Assign ${chosen.size} crew member${chosen.size > 1 ? 's' : ''}` : 'Remove all crew'}
        </button>
      )}
      {override && (
        <ConfirmDialog open tone="danger" title="Assign anyway?" confirmLabel="Assign anyway" busy={saving}
          reason={{ label: 'Why? It is kept in the project history', placeholder: 'e.g. Only needed for the morning' }}
          onConfirm={({ reason }) => { if (reason) save(reason); else toast('Say why you are assigning them anyway.', 'error'); }}
          onCancel={() => setOverride(null)}>
          <ul className="m-0 pl-5">
            {override.map(o => <li key={o.id}><b>{o.name}</b>: {o.reason}</li>)}
          </ul>
        </ConfirmDialog>
      )}
    </section>
  );
}

/* ─── Plant list from the design (what to source for the job) ───────────── */
function PlantBOM({ breakdown }) {
  const [open, setOpen] = useState(false);
  if (!breakdown?.length) return null;
  const total = breakdown.reduce((s, r) => s + (Number(r.subtotal) || 0), 0);
  return (
    <div className="mt-3 border border-line rounded-card">
      <button onClick={() => setOpen(o => !o)} aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-transparent border-none cursor-pointer text-xs font-bold text-ink-muted">
        <span>{breakdown.some(r => (r.category || 'plant') !== 'plant') ? 'Plants & garden features' : 'Plant list'} · {breakdown.length} item{breakdown.length > 1 ? 's' : ''}</span>
        <span className="text-accent">{peso(total)} {open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <table className="w-full text-xs border-t border-line">
          <tbody>
            {breakdown.map((r, i) => (
              <tr key={i} className="border-b border-line last:border-0">
                <td className="px-3 py-1.5 font-semibold text-ink-2">{r.name}</td>
                <td className="px-2 py-1.5 text-right font-bold text-accent">×{r.quantity}</td>
                <td className="px-3 py-1.5 text-right text-ink-muted">{peso(r.subtotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/* ─── Week dispatch calendar: crew × day ─────────────────────────────────── */
const CHIP = {
  Pending:      'bg-warning-bg border-warning-border/50 text-warning',
  Preparing:    'bg-info-bg border-info-border/50 text-info',
  Installing:   'bg-warning-bg border-warning-border/50 text-warning',
  'For Review': 'bg-info-bg border-info-border/50 text-info',
  Finished:     'bg-canvas border-line text-ink-subtle line-through',
};

// One page per crew member: that day's jobs in visit order, for the crew to take on the road
const TIME_ORDER = { morning: 0, afternoon: 1 };
// A job shows on every day from its date to its estimated end (BACKEND crew_schedule.span)
const onDay = (b, d) => b.date <= d && d <= (b.end || b.date);
function printRunSheet(day, data) {
  const jobs = data.bookings.filter(b => onDay(b, day) && OPEN.includes(b.status))
    .sort((a, b) => (TIME_ORDER[a.time] ?? 2) - (TIME_ORDER[b.time] ?? 2) || a.id - b.id);
  const when = fmtDay(day, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const rows = (list) => list.map(j => `
    <tr><td class="box"></td>
      <td><b>#${j.id}</b><br><span class="muted">${esc(TIMES[j.time] || j.time || 'Any time')}</span></td>
      <td><b>${esc(j.service_label)}</b><br>${esc(j.customer_name)} · ${esc(j.contact || '')}</td>
      <td>${esc(j.address || '')}${j.notes ? `<br><span class="muted">Note: ${esc(j.notes)}</span>` : ''}</td></tr>`).join('');
  const table = (list) => `<table><thead><tr><th class="box"></th><th>Job</th><th>Service &amp; customer</th><th>Address</th></tr></thead><tbody>${rows(list)}</tbody></table>`;
  const pages = data.crew.map(c => ({ c, list: jobs.filter(j => j.crew.includes(c.id)) })).filter(x => x.list.length)
    .map(({ c, list }, i) => `<section class="${i ? 'page' : ''}">
      <h1>${esc(c.name)}: ${list.length} job${list.length > 1 ? 's' : ''}</h1>
      <p class="muted">${esc(when)} · printed ${esc(printedAt())}. Tick each job when done.</p>
      ${table(list)}
      <p class="sign">Crew signature: ____________________ &nbsp; Time back: __________</p></section>`).join('');
  const unassigned = jobs.filter(j => !j.crew.length);
  const warning = unassigned.length ? `<section class="${pages ? 'page' : ''}"><h1>No crew assigned yet: ${unassigned.length} job${unassigned.length > 1 ? 's' : ''}</h1>
    <p class="muted">${esc(when)}. Assign these before the crew leaves.</p>${table(unassigned)}</section>` : '';
  return openPrintWindow(`Run sheet ${day}`, pages + warning || `<h1>No open jobs on ${esc(when)}</h1>`);
}

// A crew member's week: booked crew-hours against what they can give (work days not off × productive hours a day)
function WeekLoad({ row, days, capacity }) {
  if (!capacity) return null;
  const workDays = new Set(row.crew.work_days || [0, 1, 2, 3, 4, 5]);
  // A day off gives nothing, a half day off half a day (its hours still count)
  const give = (d) => (row.states?.[d]?.state !== 'off' ? 1 : row.states[d].part ? 0.5 : 0);
  const open = days.filter(d => workDays.has((parseDay(d).getDay() + 6) % 7)).reduce((sum, d) => sum + give(d), 0);
  const booked = days.reduce((sum, d) => sum + (give(d) ? (row.states?.[d]?.hours || 0) : 0), 0);
  const can = open * capacity;
  if (!can) return <span className="block text-[10px] text-ink-subtle font-normal">Off this week</span>;
  const pct = Math.min(100, Math.round((booked / can) * 100));
  const tone = pct >= 100 ? 'bg-danger' : pct >= 75 ? 'bg-warning-border' : 'bg-accent-hover';
  return (
    <span className="block mt-1 font-normal" title={`${Math.round(booked * 10) / 10} of ${can} productive hours booked this week`}>
      <span className="block h-1.5 w-24 rounded-full bg-sunken overflow-hidden"><span className={`block h-full ${tone}`} style={{ width: `${pct}%` }} /></span>
      <span className="block text-[10px] text-ink-muted">{Math.round(booked * 10) / 10} / {can} h</span>
    </span>
  );
}

function WeekSchedule({ api, authHeaders, weekParam, stamp, toast, banner, onWeek, onOpen }) {
  const monday = useMemo(() => startOfWeek(weekParam ? parseDay(weekParam) : new Date()), [weekParam]);
  const days = useMemo(() => [...Array(7)].map((_, i) => isoDay(addDays(monday, i))), [monday]);
  const [data, setData]   = useState(null);
  const [error, setError] = useState(false);
  const [crewOpen, setCrewOpen] = useState(null);   // the crew member whose availability is open
  const [reload, setReload] = useState(0);
  const today = isoDay(new Date());

  useEffect(() => {
    let cancelled = false;
    fetch(`${api}/bookings/schedule/?from=${days[0]}&to=${days[6]}`, { headers: authHeaders })
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(d => { if (!cancelled) { setData(d); setError(false); } })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [api, authHeaders, days, stamp, reload]);

  const rows = useMemo(() => {
    if (!data) return [];
    const cell = (pred) => Object.fromEntries(days.map(d => [d, data.bookings.filter(b => onDay(b, d) && pred(b))]));
    return [
      { id: 'none', name: 'No crew yet', cells: cell(b => !b.crew.length), unassigned: true },
      ...data.crew.map(c => ({ id: c.id, name: c.name, crew: c, cells: cell(b => b.crew.includes(c.id)), states: data.days?.[String(c.id)] || {} })),
    ];
  }, [data, days]);

  const shift = (n) => onWeek(isoDay(addDays(monday, 7 * n)));
  const thisWeek = isoDay(startOfWeek(new Date())) === days[0];
  const label = `${fmtDay(days[0], { month: 'short', day: 'numeric' })} – ${fmtDay(days[6], { month: 'short', day: 'numeric', year: 'numeric' })}`;

  return (
    <div className="bg-surface border border-line rounded-card shadow-sm">
      <div className="flex flex-wrap items-center gap-2 p-3 md:p-4 border-b border-line">
        <button onClick={() => shift(-1)} aria-label="Previous week" className="h-9 w-9 inline-flex items-center justify-center rounded-control border border-line bg-surface text-ink-muted hover:bg-canvas cursor-pointer"><ChevronLeft size={16} /></button>
        <button onClick={() => shift(1)} aria-label="Next week" className="h-9 w-9 inline-flex items-center justify-center rounded-control border border-line bg-surface text-ink-muted hover:bg-canvas cursor-pointer"><ChevronRight size={16} /></button>
        <h3 className="font-bold text-ink text-sm md:text-base">{label}</h3>
        {!thisWeek && <button onClick={() => onWeek('')} className="h-9 px-3 rounded-control text-xs font-bold border border-line bg-surface text-ink-muted hover:bg-canvas cursor-pointer">This week</button>}
        <div className="ml-auto hidden md:flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
          {Object.entries({ Pending: 'To confirm', Preparing: 'Confirmed', Installing: 'Installing', 'For Review': 'To sign off' }).map(([s, l]) => (
            <span key={s} className={`px-2 py-0.5 rounded-md border font-semibold ${CHIP[s]}`}>{l}</span>
          ))}
        </div>
      </div>

      {banner}
      {error ? (
        <p className="p-8 text-center text-sm text-ink-muted">Could not load the schedule. Try again in a moment.</p>
      ) : !data ? (
        <div className="p-8 flex justify-center"><RefreshCw size={20} className="animate-spin text-ink-subtle" /></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-xs border-collapse">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 bg-surface w-36 px-3 py-2 text-left text-caption text-ink-subtle font-bold border-b border-line">Crew</th>
                {days.map(d => {
                  const n = data.bookings.filter(b => onDay(b, d)).length;
                  return (
                    <th key={d} className={`px-2 py-2 text-left font-bold border-b border-l border-line ${d === today ? 'bg-sage-wash text-accent' : 'text-ink-muted'}`}>
                      {fmtDay(d, { weekday: 'short' })} <span className="text-ink-subtle font-semibold">{parseDay(d).getDate()}</span>
                      {n > 0 && <span className="ml-1 text-[10px] text-ink-subtle font-semibold">· {n}</span>}
                      {n > 0 && (
                        <button onClick={() => { if (!printRunSheet(d, data)) toast('Allow pop-ups for this site to print the run sheet.', 'error'); }}
                          title={`Print run sheets for ${fmtDay(d)}`} aria-label={`Print run sheets for ${fmtDay(d)}`}
                          className="ml-1 align-middle p-1 rounded-md text-ink-subtle hover:text-ink hover:bg-surface bg-transparent border-none cursor-pointer"><Printer size={13} /></button>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.id} className="align-top">
                  <th className={`sticky left-0 z-10 px-3 py-2 text-left font-semibold border-b border-line ${row.unassigned ? 'bg-warning-bg text-warning' : 'bg-surface text-ink-2'}`}>
                    {row.unassigned ? <span className="inline-flex items-center gap-1"><AlertTriangle size={12} /> {row.name}</span> : (
                      <>
                        <button type="button" onClick={() => setCrewOpen(row.crew)} title="Days off and work days"
                          className="p-0 bg-transparent border-none cursor-pointer font-semibold text-ink-2 hover:text-accent underline decoration-dotted underline-offset-2 text-left">
                          {row.name}
                        </button>
                        <WeekLoad row={row} days={days} capacity={data.capacity} />
                      </>
                    )}
                  </th>
                  {days.map(d => {
                    const jobs = row.cells[d];
                    const busyDay = !row.unassigned && jobs.filter(j => OPEN.includes(j.status)).length > 1;
                    const st = row.states?.[d];   // off · rest · busy (BACKEND crew_schedule.days)
                    const off = st?.state === 'off';
                    const half = off && !!st.part;   // a half day off: only that half's visits clash
                    const full = st?.state === 'full';
                    // still on a job they can't do: one in their whole day off, or a one-day visit in their half off
                    const clash = off && jobs.some(j => OPEN.includes(j.status) && (!half || (!(j.end && j.end !== j.date) && offRulesOut(st, j.time))));
                    const bg = half ? 'bg-canvas [background-image:repeating-linear-gradient(135deg,transparent_0_10px,rgba(148,163,184,.14)_10px_14px)]'
                      : off ? 'bg-sunken [background-image:repeating-linear-gradient(135deg,transparent_0_6px,rgba(148,163,184,.18)_6px_12px)]'
                      : full ? 'bg-danger-bg' : busyDay ? 'bg-warning-bg' : st?.state === 'rest' ? 'bg-canvas' : d === today ? 'bg-sage-wash/40' : '';
                    return (
                      <td key={d} className={`px-1.5 py-1.5 border-b border-l border-line h-14 ${bg}`}>
                        {off && (
                          <p className={`text-[10px] font-bold mb-1 inline-block px-1.5 py-0.5 rounded border ${clash ? 'bg-danger-bg border-danger-border/50 text-danger' : 'bg-surface border-line text-ink-muted'}`}
                            title={st.label}>{KIND_LABEL[st.kind] || 'Off'}{half ? ` · ${PART_SHORT[st.part]}` : ''}{clash ? ': still on a job' : ''}</p>
                        )}
                        {st?.state === 'rest' && !jobs.length && <p className="text-[10px] text-ink-subtle m-0">Rest day</p>}
                        {busyDay && <p className="text-[10px] font-bold text-warning mb-1">{jobs.length} jobs</p>}
                        {(!off || half) && st?.hours > 0 && (() => {
                          const cap = half ? data.capacity / 2 : data.capacity;   // half a day off, half the hours
                          const over = full || st.hours >= cap - 0.05;
                          return (
                            <p className={`text-[10px] font-bold mb-1 m-0 ${over ? 'text-danger' : 'text-ink-muted'}`}
                              title={`${st.hours} of ${cap} productive hours booked`}>
                              {st.hours} h{over ? ' · full' : ` of ${cap}`}
                            </p>
                          );
                        })()}
                        <div className="space-y-1">
                          {jobs.map(j => (
                            <button key={j.id} onClick={() => onOpen(j.id)} title={`${j.customer_name} · ${j.address || ''}`}
                              className={`w-full text-left px-1.5 py-1 rounded-md border cursor-pointer hover:brightness-95 ${CHIP[j.status] || 'bg-surface border-line'}`}>
                              <span className="font-bold">#{j.id}</span> {j.end && j.end !== j.date ? `day ${Math.round((parseDay(d) - parseDay(j.date)) / 864e5) + 1}` : TIMES_SHORT[j.time] || ''}
                              <span className="block truncate font-medium">{j.customer_name}</span>
                            </button>
                          ))}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && data.bookings.length === 0 && <p className="px-4 pb-4 pt-2 text-sm text-ink-subtle flex items-center gap-2"><Calendar size={14} /> No bookings this week.</p>}
      {data && data.crew.length > 0 && <p className="px-4 pb-3 pt-1 text-xs text-ink-subtle">Tap a crew member’s name to mark days off or set their work days.</p>}
      {crewOpen && (
        <CrewAvailabilityDialog api={api} headers={authHeaders} crew={crewOpen} toast={toast}
          onClose={() => setCrewOpen(null)} onChanged={() => setReload(n => n + 1)} />
      )}
    </div>
  );
}
