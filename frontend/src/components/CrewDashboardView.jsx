import { useState, useEffect, useCallback } from 'react';
import CustomerEditsNote from './CustomerEditsNote';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Sun, Briefcase, Truck, UserRound, X, ChevronRight, ChevronLeft, RefreshCw, Navigation, Phone, StickyNote,
  LogOut, CalendarCheck, Banknote, WifiOff, Crosshair,
} from 'lucide-react';
import ThreeGardenCanvas from './ThreeGardenCanvas';
import { toCanvasPlants } from '../data/projectHub';
import CrewJobCard, { JobShift, JobSteps, OnMyWay } from './CrewJobCard';
import CrewDeliveries from './CrewDeliveries';
import StopsMap from './StopsMap';
import CrewArrival from './CrewArrival';
import useShiftTracking from '../crew/useShiftTracking';
import CrewMe from './CrewMe';
import PushAlertsCard from './PushAlertsCard';
import { SERVICE, TIME, TIME_SHORT, statusOf, dayLabel, clockTime, groupJobs, navUrl, telOf, todayIso, dayCounts } from '../data/crewJobs';
import { API_BASE_URL as API_ROOT } from '../config';
import OutboxBar from '../crew/OutboxBar';
import JobChangesCard from '../crew/JobChangesCard';
import { reportSync } from '../crew/syncReport';
import { useOutbox, useJobPack } from '../crew/useOutbox';
import { autoPackAllowed, packJobs, packedWorkOrder } from '../crew/jobPack';
import { cachedGet, flushOutbox, sendAction, withPendingAttendance, withPendingDeliveries } from '../crew/outbox';

import SettingOutPlan from './SettingOutPlan';
import { ask } from './ui/dialogs';
/*
 * Field crew app (phone first). Four tabs, all in the URL so links from notifications and the
 * phone's Back button work:  Today (?tab=home) · Jobs (?tab=projects) · Deliveries · Me (?tab=me);
 * a job opens as its own page (?tab=projects&job=<id>).
 *  Today: your day (jobs · deliveries · cash to collect) → shift bar → "Up next" (the one job to do now: Navigate / Call / Start) → rest of today
 *         → deliveries → coming up.
 * Brand colours are the app's emerald/slate; status colours match the office queues.
 */

const TABS = [
  { key: 'home', label: 'Today', Icon: Sun },
  { key: 'projects', label: 'Jobs', Icon: Briefcase },
  { key: 'deliveries', label: 'Deliveries', Icon: Truck },
  { key: 'me', label: 'Me', Icon: UserRound },
];
const TAB_ALIASES = { attendance: 'me' };   // older links

const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH', { maximumFractionDigits: 2 })}`;

function StatusChip({ status }) {
  const s = statusOf(status);
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold whitespace-nowrap ${s.chip}`}>{s.label}</span>;
}

/* A job in a list: tap to open its page */
function JobRow({ booking, today, onOpen }) {
  return (
    <button type="button" onClick={() => onOpen(booking.id)}
      className="w-full text-left bg-surface border border-line rounded-card px-4 py-3 flex items-center gap-3 cursor-pointer hover:bg-canvas min-h-[76px]">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="m-0 text-[15px] font-bold text-ink truncate">{booking.customer_name || 'Customer'}</p>
          <StatusChip status={booking.status} />
        </div>
        <p className="m-0 mt-0.5 text-sm text-ink-muted truncate">
          <b className="text-ink">{dayLabel(booking.scheduled_date, today)}</b> · {TIME_SHORT[booking.preferred_time] || 'Any time'} · {SERVICE[booking.service_type] || booking.service_type}
        </p>
        <p className="m-0 mt-0.5 text-sm text-ink-muted truncate">{booking.service_address || 'No address on file'}</p>
      </div>
      <ChevronRight size={20} className="text-ink-subtle shrink-0" />
    </button>
  );
}

function Section({ title, count, children, action }) {
  return (
    <section>
      <div className="flex items-center justify-between mb-2">
        <h2 className="m-0 text-xs font-bold text-ink-muted">{title}{count != null ? ` (${count})` : ''}</h2>
        {action}
      </div>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}

/* "Your day": the whole day at a glance before leaving the yard (same plain cards as the office and owner
   dashboards, three across even on a phone). Each opens where that work is. */
function YourDay({ counts, onTab }) {
  const tiles = [
    { key: 'jobs', tab: 'projects', label: 'Jobs today', value: counts.jobs,
      sub: counts.jobs ? [counts.done && `${counts.done} done`, counts.underWay && `${counts.underWay} under way`].filter(Boolean).join(' · ') || 'None started' : 'No jobs',
      tint: 'bg-surface border-line' },
    { key: 'deliveries', tab: 'deliveries', label: 'Deliveries', value: counts.deliveries,
      sub: counts.deliveries ? 'To make' : 'None today', tint: 'bg-surface border-line' },
    { key: 'cash', tab: 'deliveries', label: 'Cash to collect', value: peso(counts.cash),
      sub: counts.cash ? 'Cash on delivery' : 'Nothing to collect', tint: 'bg-surface border-line' },
  ];
  return (
    <div className="grid grid-cols-3 gap-2" role="list" aria-label="Your day">
      {tiles.map(t => (
        <button key={t.key} type="button" role="listitem" onClick={() => onTab(t.tab)}
          className={`min-h-[84px] rounded-card border px-3 py-2.5 text-left cursor-pointer flex flex-col ${t.tint}`}>
          <span className="text-[12px] font-semibold text-ink-muted leading-tight">{t.label}</span>
          <span className="mt-1 text-xl font-bold text-ink tabular-nums leading-none">{t.value}</span>
          <span className="mt-1 text-[11px] text-ink-muted leading-tight">{t.sub}</span>
        </button>
      ))}
    </div>
  );
}

function Empty({ icon: Icon, title, sub }) {
  return (
    <div className="bg-surface border border-line rounded-card py-10 px-6 text-center">
      <Icon size={32} strokeWidth={1.5} className="mx-auto text-line-2 mb-2" />
      <p className="m-0 font-bold text-ink">{title}</p>
      {sub && <p className="m-0 mt-1 text-sm text-ink-muted">{sub}</p>}
    </div>
  );
}

export default function CrewDashboardView({
  bookings, loading, serverAttendance, refreshActiveAttendance, authTokens, user, actionLoading, toast,
  reloadBookings, savedAt,   // sign-off goes through the outbox (submitForSignOff), not updateBookingStatus
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const API = API_ROOT;
  const token = authTokens?.access;
  const headers = { Authorization: `Bearer ${token}` };
  const today = todayIso();

  const params = new URLSearchParams(location.search);
  const rawTab = TAB_ALIASES[params.get('tab')] || params.get('tab');
  const activeTab = TABS.some(t => t.key === rawTab) ? rawTab : 'home';
  const jobId = Number(params.get('job')) || null;
  // Tabs replace the history entry (Back leaves the app, as on other phone apps); a job page adds one
  const goTab = (key) => navigate(`/staff-dashboard?tab=${key}`, { replace: true });
  const openJob = (id) => navigate(`/staff-dashboard?tab=projects&job=${id}`);
  const closeJob = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/staff-dashboard?tab=projects', { replace: true }));

  const [designModal, setDesignModal] = useState(null);
  const [modalView, setModalView] = useState('3d');   // '3d' | 'ar' | 'plan' (setting out)
  const modalArMode = modalView === 'ar';
  const [refreshing, setRefreshing] = useState(false);
  // Weak signal on site: say so plainly, and catch up by itself when the signal comes back
  const [online, setOnline] = useState(() => navigator.onLine !== false);

  // Actions waiting for signal (crew/outbox.js): show them as done meanwhile
  const outbox = useOutbox();
  const activeAttendance = withPendingAttendance(serverAttendance, outbox);

  /* Deliveries the office gave this crew member (saved on the phone for no-signal) */
  const [serverDeliveries, setDeliveries] = useState(null);
  const [deliveriesSavedAt, setDeliveriesSavedAt] = useState(null);
  const [deliveriesLoading, setDeliveriesLoading] = useState(false);
  const fetchDeliveries = useCallback(() => (!token ? Promise.resolve() :
    cachedGet('/orders/my_deliveries/', 'deliveries')
      .then(({ data, savedAt: at }) => { if (data) setDeliveries(data); setDeliveriesSavedAt(at); })), [token]);
  const deliveries = withPendingDeliveries(serverDeliveries, outbox);
  const reloadDeliveries = () => {
    setDeliveriesLoading(true);
    fetchDeliveries().finally(() => setDeliveriesLoading(false));
  };
  useEffect(() => { fetchDeliveries(); }, [fetchDeliveries, location.key]);
  // The business's crew base: where the suggested stop order starts (cached for offline days)
  const [crewBase, setCrewBase] = useState(null);
  useEffect(() => {
    if (!token) return;
    cachedGet('/business/', 'business').then(({ data }) => setCrewBase(data?.base || null)).catch(() => {});
  }, [token]);
  const toDeliver = (deliveries?.active || []).filter(o => ['Shipped', 'Out for Delivery'].includes(o.status));
  const codToCollect = toDeliver.filter(o => o.payment_method === 'cod' && o.payment_status !== 'Paid')
    .reduce((s, o) => s + Number(o.total_price || 0), 0);

  const session = activeAttendance?.clocked_in ? activeAttendance.attendance : null;
  const groups = groupJobs(bookings, today, session?.booking ?? null);
  const job = jobId ? bookings.find(b => b.id === jobId) : null;

  // On shift = clocked in, or out on a delivery: the office sees where you are (only then, app open)
  const onShift = !!session || toDeliver.some(o => o.status === 'Out for Delivery');
  const tracking = useShiftTracking(onShift, { api: API, headers });

  // "Find it": the last stretch to a job or a delivery, in our own map
  const [arrival, setArrival] = useState(null);
  const findJob = (b) => setArrival({ kind: 'job', id: b.id, title: b.customer_name || `Booking #${b.id}`,
    address: b.service_address, lat: b.site_lat ?? NaN, lng: b.site_lng ?? NaN, phone: b.contact_number });
  const findDelivery = (o) => setArrival({ kind: 'delivery', id: o.id, title: `${o.customer_name || 'Customer'} · order #${o.id}`,
    address: o.customer_address, lat: o.delivery_lat ?? NaN, lng: o.delivery_lng ?? NaN, phone: o.customer_phone });

  const refreshAll = async () => {
    setRefreshing(true);
    await Promise.all([reloadBookings?.(), fetchDeliveries(), refreshActiveAttendance?.()]).catch(() => {});
    setRefreshing(false);
  };

  // Send what waited for signal: now, when the signal returns, when the app comes back to the front,
  // and every 20 s while something is waiting. Then refresh so the screens show the server's view.
  const waiting = outbox.some(e => e.state === 'waiting');
  useEffect(() => {
    const send = () => flushOutbox().then((sent) => {
      if (!sent.length) return;
      toast(sent.length === 1 ? `Sent: ${sent[0].label}.` : `Sent ${sent.length} saved actions.`);
      return Promise.all([reloadBookings?.(), fetchDeliveries(), refreshActiveAttendance?.()]);
    }).catch(() => {});
    if (waiting) send();
    const onVisible = () => { if (document.visibilityState === 'visible' && waiting) send(); };
    document.addEventListener('visibilitychange', onVisible);
    const timer = waiting ? setInterval(send, 20000) : null;
    return () => { document.removeEventListener('visibilitychange', onVisible); if (timer) clearInterval(timer); };
  }, [waiting, online]); // eslint-disable-line react-hooks/exhaustive-deps -- re-run when something waits or the signal changes

  useEffect(() => {
    const goOffline = () => setOnline(false);
    const goOnline = () => {
      setOnline(true);
      toast('Back online. Updating your jobs.');
      Promise.all([reloadBookings?.(), fetchDeliveries(), refreshActiveAttendance?.()]).catch(() => {});
    };
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => { window.removeEventListener('offline', goOffline); window.removeEventListener('online', goOnline); };
  }, [toast, reloadBookings, fetchDeliveries, refreshActiveAttendance]);

  // Tell the office what this phone still holds (crew/syncReport.js): whenever there's signal and the outbox
  // changes, and every few minutes while the app is open (it skips repeats itself)
  useEffect(() => {
    if (!online) return undefined;
    reportSync();
    const timer = setInterval(() => reportSync(), 5 * 60 * 1000);
    const onVisible = () => { if (document.visibilityState === 'visible') reportSync(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [online, outbox]);

  // Job pack (crew/jobPack.js): with fresh job data and signal, save what today's and tomorrow's jobs need
  // offline (catalog, 3D models, yard photo, work order). Only jobs that changed; not on save-data phones.
  const pack = useJobPack();
  useEffect(() => {
    if (!online || savedAt || !bookings?.length || !autoPackAllowed()) return;
    packJobs(bookings).catch(() => {});
  }, [bookings, online, savedAt]);
  const packNow = () => {
    if (!online) { toast('No signal. Save for offline when you have signal.', 'error'); return; }
    packJobs(bookings, { force: true }).then((m) => {
      const missing = Object.values(m.jobs).filter(j => !j.ready).length;
      toast(missing ? `Saved, but ${missing} job${missing === 1 ? ' is' : 's are'} missing something. Try again on Wi-Fi.` : 'Your next jobs are saved for offline.', missing ? 'error' : undefined);
    });
  };

  // Submit for sign-off through the outbox: with no signal it waits on the phone (after any photos still
  // waiting) and the server checks the job again when it arrives. A refusal then shows in the outbox bar.
  const [signingOff, setSigningOff] = useState(null);
  const submitForSignOff = async (id) => {
    setSigningOff(id);
    try {
      const res = await sendAction({ label: `Submit job #${id} for sign-off`, path: `/bookings/${id}/update_status/`, method: 'PATCH',
        body: { status: 'For Review' }, kind: 'sign_off', ref: { bookingId: id } });
      if (res.queued) toast(`Saved on this phone: job #${id} goes to the office for sign-off when you have signal.`);
      else { toast('Submitted. The office will check the work and sign it off.'); await reloadBookings?.(); }
    } catch (e) {
      toast(e.message || 'Could not submit for sign-off.', 'error');
    }
    setSigningOff(null);
  };

  const handleDownloadJobSheet = async (bookingId) => {
    const download = (blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `work-order-${bookingId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    try {
      const r = await fetch(`${API}/bookings/${bookingId}/generate_pdf/`, { headers });
      if (!r.ok) { toast('Could not make the work order.', 'error'); return; }
      download(await r.blob());
    } catch {
      // No signal: the copy saved with the job pack, if there is one
      const saved = await packedWorkOrder(bookingId).catch(() => null);
      if (saved) { download(saved); toast('No signal: opened the work order saved on this phone.'); }
      else toast("No connection, and this work order isn't saved on the phone yet.", 'error');
    }
  };


  const clockOutNow = async () => {
    if (!(await ask({ title: 'Clock out now?', text: 'Do this when you leave the site for the day.', confirmLabel: 'Clock out', tone: 'primary' }))) return;
    try {
      const res = await sendAction({ label: 'Clock out', path: '/attendance/clock_out/', kind: 'clock_out' });
      if (res.queued) { toast('No signal: clock-out saved with the time you tapped. It will be sent when you have signal.'); return; }
      toast('Clocked out. See you next time!');
      await Promise.all([refreshActiveAttendance?.(), reloadBookings?.()]);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const shiftJob = session?.booking ? bookings.find(b => b.id === session.booking) : null;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = user?.first_name || user?.username || '';

  /* ── Today ── */
  const renderToday = () => {
    const [upNext, ...laterToday] = groups.today;
    const upNextIsShiftJob = upNext && session?.booking === upNext.id;
    return (
      <div className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="ui-page-title m-0">{greeting}{firstName ? `, ${firstName}` : ''}</h1>
            <p className="m-0 mt-0.5 text-sm text-ink-muted">{new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          </div>
          <button type="button" onClick={refreshAll} aria-label="Refresh"
            className="w-11 h-11 rounded-card bg-surface border border-line text-ink-muted flex items-center justify-center cursor-pointer shrink-0">
            <RefreshCw size={18} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>

        <YourDay counts={dayCounts({ bookings, groups, deliveries: toDeliver, cash: codToCollect, today })} onTab={goTab} />

        {/* Shift bar: always visible while on shift, with the way out */}
        {session && (
          <div className="bg-accent text-white rounded-card p-4 flex items-center gap-3 shadow-sm">
            <span className="w-2.5 h-2.5 rounded-full bg-sage-soft animate-pulse shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="m-0 text-base font-bold">On shift since {clockTime(session.clock_in_time)}</p>
              <p className="m-0 text-sm text-sage-wash truncate">
                {shiftJob ? `#${shiftJob.id} · ${shiftJob.customer_name || 'Customer'}` : session.booking ? `Booking #${session.booking}` : 'No job selected'}
              </p>
            </div>
            <button type="button" onClick={clockOutNow}
              className="min-h-[44px] px-3.5 rounded-card bg-surface/15 hover:bg-surface/25 text-white text-sm font-bold border border-white/30 cursor-pointer inline-flex items-center gap-1.5">
              <LogOut size={15} /> Clock out
            </button>
          </div>
        )}

        <PushAlertsCard onlyIfActionable />

        {/* Up next: the one job to do now */}
        {upNext ? (
          <section>
            <h2 className="m-0 mb-2 text-xs font-bold text-ink-muted">{upNextIsShiftJob ? 'Your job now' : 'Up next'}</h2>
            <article className="bg-surface border border-line rounded-card shadow-sm overflow-hidden">
              <div className={`${statusOf(upNext.status).bar} h-1.5`} />
              <div className="p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="m-0 text-xl font-bold text-ink leading-tight">{upNext.customer_name || 'Customer'}</p>
                    <p className="m-0 mt-0.5 text-sm text-ink-muted">
                      {SERVICE[upNext.service_type] || upNext.service_type} · <b className="text-ink">{dayLabel(upNext.scheduled_date, today)}</b>, {TIME[upNext.preferred_time] || 'Any time'}
                    </p>
                  </div>
                  <StatusChip status={upNext.status} />
                </div>
                <p className="m-0 text-[15px] text-ink leading-snug">{upNext.service_address || 'No address on file. Call the customer.'}</p>
                <div className="grid grid-cols-3 gap-2">
                  {navUrl(upNext) ? (
                    <a href={navUrl(upNext)} target="_blank" rel="noopener noreferrer"
                      className="min-h-[48px] rounded-card bg-ink hover:bg-ink-2 text-white text-sm font-bold no-underline inline-flex items-center justify-center gap-2">
                      <Navigation size={16} /> Navigate
                    </a>
                  ) : <span />}
                  <button type="button" onClick={() => findJob(upNext)}
                    className="min-h-[48px] rounded-card bg-surface border border-line-2 text-ink text-sm font-bold cursor-pointer inline-flex items-center justify-center gap-2">
                    <Crosshair size={16} /> Find it
                  </button>
                  {telOf(upNext) ? (
                    <a href={`tel:${telOf(upNext)}`}
                      className="min-h-[48px] rounded-card bg-surface border border-line-2 text-ink text-sm font-bold no-underline inline-flex items-center justify-center gap-2">
                      <Phone size={16} /> Call
                    </a>
                  ) : <span />}
                </div>
                {!upNextIsShiftJob && (
                  <OnMyWay booking={upNext} todayIso={today} api={API} headers={headers} toast={toast} onChanged={reloadBookings} />
                )}
                {upNext.notes?.trim() && (
                  <div className="bg-warning-bg border border-warning-border/50 rounded-card p-3">
                    <p className="m-0 text-xs font-bold text-warning flex items-center gap-1.5"><StickyNote size={13} /> Customer notes</p>
                    <p className="m-0 mt-1 text-[15px] text-warning leading-snug line-clamp-3">{upNext.notes.trim()}</p>
                  </div>
                )}
                {!upNextIsShiftJob && ['Preparing', 'Installing'].includes(upNext.status) && (
                  <JobShift booking={upNext} todayIso={today} activeAttendance={activeAttendance} api={API} headers={headers}
                    toast={toast} onChanged={reloadBookings} refreshActiveAttendance={refreshActiveAttendance} />
                )}
                <button type="button" onClick={() => openJob(upNext.id)}
                  className={`min-h-[48px] rounded-card text-sm font-bold cursor-pointer inline-flex items-center justify-center gap-1.5 ${upNextIsShiftJob
                    ? 'bg-accent hover:bg-accent-hover text-white border-none' : 'bg-surface border border-line-2 text-ink hover:bg-canvas'}`}>
                  {upNextIsShiftJob ? 'Open job: stages & photos' : 'Job details'} <ChevronRight size={16} />
                </button>
              </div>
            </article>
          </section>
        ) : (
          <Empty icon={CalendarCheck} title="No jobs for today"
            sub={groups.upcoming[0] ? `Next: ${groups.upcoming[0].customer_name || 'a job'}, ${dayLabel(groups.upcoming[0].scheduled_date, today)}.` : 'New jobs from the office will show up here.'} />
        )}

        {/* Every stop of the day on one map (jobs green, deliveries blue); tap a pin to open it */}
        {groups.today.length + toDeliver.length > 1 && (
          <StopsMap online={online} plan base={crewBase} stops={[
            ...groups.today.map(b => ({ key: `job-${b.id}`, kind: 'job', lat: b.site_lat ?? NaN, lng: b.site_lng ?? NaN,
              title: `#${b.id} ${b.customer_name || 'Customer'}`, onOpen: () => openJob(b.id) })),
            ...toDeliver.map(o => ({ key: `order-${o.id}`, kind: 'delivery', lat: o.delivery_lat ?? NaN, lng: o.delivery_lng ?? NaN,
              title: `Order #${o.id} ${o.customer_name || ''}`.trim(), onOpen: () => goTab('deliveries') })),
          ]} />
        )}

        {laterToday.length > 0 && (
          <Section title="Also today" count={laterToday.length}>
            {laterToday.map(b => <JobRow key={b.id} booking={b} today={today} onOpen={openJob} />)}
          </Section>
        )}

        {toDeliver.length > 0 && (
          <button type="button" onClick={() => goTab('deliveries')}
            className="w-full text-left bg-surface border border-line rounded-card px-4 py-3 flex items-center gap-3 cursor-pointer min-h-[64px]">
            <span className="w-10 h-10 rounded-card bg-info-bg text-info flex items-center justify-center shrink-0"><Truck size={19} /></span>
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-bold text-ink">{toDeliver.length} {toDeliver.length === 1 ? 'delivery' : 'deliveries'} to make</span>
              {codToCollect > 0 && <span className="text-sm text-warning font-semibold inline-flex items-center gap-1"><Banknote size={14} /> Collect {peso(codToCollect)} cash</span>}
            </span>
            <ChevronRight size={20} className="text-ink-subtle" />
          </button>
        )}

        {groups.upcoming.length > 0 && (
          <Section title="Coming up" count={groups.upcoming.length}
            action={<button type="button" onClick={() => goTab('projects')} className="min-h-[44px] px-2 bg-transparent border-none text-sm font-bold text-accent cursor-pointer">All jobs</button>}>
            {groups.upcoming.slice(0, 3).map(b => <JobRow key={b.id} booking={b} today={today} onOpen={openJob} />)}
          </Section>
        )}
      </div>
    );
  };

  /* ── Jobs ── */
  const renderJobs = () => {
    const none = !groups.today.length && !groups.upcoming.length && !groups.review.length && !groups.finished.length;
    return (
      <div className="flex flex-col gap-5">
        <h1 className="ui-page-title m-0">Jobs</h1>
        {none && <Empty icon={Briefcase} title="No jobs yet" sub="The office assigns jobs to you. They show up here and you get an alert." />}
        {groups.today.length > 0 && <Section title="Today" count={groups.today.length}>{groups.today.map(b => <JobRow key={b.id} booking={b} today={today} onOpen={openJob} />)}</Section>}
        {groups.upcoming.length > 0 && <Section title="Coming up" count={groups.upcoming.length}>{groups.upcoming.map(b => <JobRow key={b.id} booking={b} today={today} onOpen={openJob} />)}</Section>}
        {groups.review.length > 0 && <Section title="Waiting for sign-off" count={groups.review.length}>{groups.review.map(b => <JobRow key={b.id} booking={b} today={today} onOpen={openJob} />)}</Section>}
        {groups.finished.length > 0 && <Section title="Recently finished">{groups.finished.map(b => <JobRow key={b.id} booking={b} today={today} onOpen={openJob} />)}</Section>}
      </div>
    );
  };

  /* ── One job, as its own page ── */
  const renderJob = () => (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={closeJob}
          className="min-h-[44px] pl-1 pr-3 rounded-card bg-transparent border-none text-ink-2 text-sm font-bold cursor-pointer inline-flex items-center gap-1">
          <ChevronLeft size={20} /> Back
        </button>
        {job && <span className="ml-auto text-sm font-bold text-ink-subtle">Job #{job.id}</span>}
      </div>
      {!job ? (
        loading ? <div className="h-64 bg-surface border border-line rounded-card animate-pulse" />
          : <Empty icon={Briefcase} title="This job isn't on your list" sub="It may have been reassigned. Tap refresh on Today, or ask the office." />
      ) : (
        <>
          {['Preparing', 'Installing', 'For Review', 'Finished'].includes(job.status) && (
            <JobSteps booking={job} onTheJob={session?.booking === job.id} />
          )}
          <CrewJobCard booking={job} todayIso={today} activeAttendance={activeAttendance}
            refreshActiveAttendance={refreshActiveAttendance} api={API} headers={headers} toast={toast} user={user}
            submitting={actionLoading === job.id || signingOff === job.id} onSubmit={submitForSignOff}
            onOpenDesign={(design, view) => { setDesignModal(design); setModalView(view === true ? 'ar' : view || '3d'); }}
            onWorkOrder={handleDownloadJobSheet} onChanged={reloadBookings} onFindIt={findJob}
            pack={pack.jobs?.[job.id]} onPackNow={packNow} />
        </>
      )}
    </div>
  );

  const badges = { projects: groups.today.length || null, deliveries: toDeliver.length || null };

  return (
    <div className="min-h-screen bg-canvas" style={{ paddingBottom: 'calc(84px + env(safe-area-inset-bottom))' }}>
      <div className="max-w-2xl mx-auto px-4 py-5">
        {!online && (
          <>
            {/* One line stays pinned while scrolling; the details are shown once, not pinned */}
            <div role="status" className="sticky top-[68px] md:top-2 z-30 mb-2 flex items-center gap-2 bg-ink text-white rounded-full px-4 py-2.5 shadow-lg text-sm">
              <WifiOff size={16} className="shrink-0" />
              <span><b>No signal.</b> Your work is saved and sent later.</span>
            </div>
            <p className="m-0 mb-4 px-1 text-xs text-ink-muted leading-snug">
              Your jobs are saved on this phone. Starting or ending a job, photos, stages, sign-off, deliveries and problem reports are sent, in order, when the signal is back. "On my way" can go as a text message.
            </p>
          </>
        )}
        {(savedAt || deliveriesSavedAt) && (
          <p className="m-0 mb-3 text-xs font-semibold text-ink-muted">
            Showing what was saved at {new Date(savedAt || deliveriesSavedAt).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })}.
          </p>
        )}
        <OutboxBar online={online} />
        <JobChangesCard onOpenJob={openJob} />
        {/* Say plainly when the office can see where you are (on shift only) */}
        {onShift && (
          <p role="status" className={`m-0 mb-3 px-3 py-2 rounded-card text-xs font-semibold flex items-center gap-2 ${tracking.problem ? 'bg-warning-bg text-warning' : 'bg-sage-wash text-accent'}`}>
            <span className={`w-2 h-2 rounded-full shrink-0 ${tracking.sharing ? 'bg-accent-hover animate-pulse' : 'bg-line-2'}`} />
            {tracking.problem || 'On shift: the office can see your location while this app is open.'}
          </p>
        )}
        {loading && !bookings.length && activeTab !== 'me' && activeTab !== 'deliveries' ? (
          <div className="flex flex-col gap-3">{[0, 1, 2].map(i => <div key={i} className="h-28 bg-surface border border-line rounded-card animate-pulse" />)}</div>
        ) : jobId && activeTab === 'projects' ? renderJob()
          : activeTab === 'home' ? renderToday()
          : activeTab === 'projects' ? renderJobs()
          : activeTab === 'deliveries' ? (
            <div className="flex flex-col gap-4">
              <h1 className="ui-page-title m-0">Deliveries</h1>
              <CrewDeliveries api={API} authHeaders={headers} toast={toast} run={deliveries} loading={deliveriesLoading} reload={reloadDeliveries}
                base={crewBase} onFindIt={findDelivery} />
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <h1 className="ui-page-title m-0">Me</h1>
              <CrewMe user={user} activeAttendance={activeAttendance} api={API} headers={headers} toast={toast}
                refreshActiveAttendance={refreshActiveAttendance} onChanged={reloadBookings} />
            </div>
          )}
      </div>

      {arrival && (
        <CrewArrival target={arrival} api={API} headers={headers} toast={toast} onClose={() => setArrival(null)}
          onArrived={() => (arrival.kind === 'job' ? reloadBookings?.() : fetchDeliveries())} />
      )}

      {/* Bottom tab bar (phones and tablets alike: this is a field app) */}
      <nav aria-label="Crew" className="fixed bottom-0 left-0 right-0 z-40 bg-surface border-t border-line shadow-[0_-2px_12px_rgba(30,26,22,0.06)]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="max-w-2xl mx-auto flex">
          {TABS.map(({ key, label, Icon }) => {
            const on = activeTab === key;
            return (
              <button key={key} type="button" onClick={() => goTab(key)} aria-current={on ? 'page' : undefined}
                className={`flex-1 min-h-[64px] flex flex-col items-center justify-center gap-1 border-none cursor-pointer bg-transparent ${on ? 'text-accent' : 'text-ink-muted'}`}>
                <span className={`relative flex items-center justify-center w-14 h-8 rounded-full ${on ? 'bg-sage-wash' : ''}`}>
                  <Icon size={21} strokeWidth={on ? 2.4 : 2} />
                  {badges[key] && (
                    <span className="absolute -top-1 right-1 min-w-[18px] h-[18px] px-1 bg-danger text-white text-[11px] font-bold rounded-full flex items-center justify-center border-2 border-white">
                      {badges[key]}
                    </span>
                  )}
                </span>
                <span className={`text-xs ${on ? 'font-bold' : 'font-semibold'}`}>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* 3D / AR design viewer */}
      {designModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" style={{ background: 'rgba(30,26,22,0.72)' }}
          onClick={() => setDesignModal(null)}>
          <div className="bg-surface w-full sm:max-w-3xl rounded-t-card sm:rounded-card overflow-hidden shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-line">
              <div className="min-w-0">
                <p className="m-0 font-bold text-ink truncate">{designModal.name || 'Garden design'}</p>
                <p className="m-0 text-xs text-ink-muted">{{ ar: 'AR photo overlay', plan: 'Setting-out plan' }[modalView] || '3D layout'} · view only</p>
              </div>
              {(() => {
                const views = [{ key: '3d', label: '3D' },
                  ...((designModal.reference_image_url || designModal.image_url) ? [{ key: 'ar', label: 'AR' }] : []),
                  ...(designModal.setting_out?.items?.length ? [{ key: 'plan', label: 'Plan' }] : [])];
                return views.length > 1 && (
                  <div className="flex bg-sunken rounded-control p-1 gap-1 shrink-0">
                    {views.map(({ key, label }) => (
                      <button key={key} type="button" onClick={() => setModalView(key)} aria-pressed={modalView === key}
                        className={`min-h-[36px] px-3 rounded-md text-xs font-bold border-none cursor-pointer ${modalView === key ? 'bg-surface text-accent shadow-sm' : 'bg-transparent text-ink-muted'}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                );
              })()}
              <button type="button" onClick={() => setDesignModal(null)} aria-label="Close"
                className="w-10 h-10 rounded-control text-ink-muted hover:bg-sunken bg-transparent border-none cursor-pointer flex items-center justify-center shrink-0">
                <X size={20} />
              </button>
            </div>
            {(designModal.dimensions?.customerEdits || designModal.dimensions?.editedByCustomer) && (
              <div className="px-4 pb-2"><CustomerEditsNote dimensions={designModal.dimensions} /></div>
            )}
            {modalView === 'plan' ? (
              <div className="overflow-y-auto" style={{ maxHeight: 'min(78vh, 720px)' }}>
                <SettingOutPlan data={designModal.setting_out} gardenPlan={designModal.dimensions?.gardenPlan} />
              </div>
            ) : (
              <div style={{ height: 'min(70vh, 480px)' }}>
                <ThreeGardenCanvas
                  plants={toCanvasPlants(designModal.placed_items, designModal.dimensions?.width || 10, designModal.dimensions?.length || 15)}
                  lotWidth={designModal.dimensions?.width || 10}
                  lotLength={designModal.dimensions?.length || 15}
                  backgroundImageUrl={designModal.reference_image_url || designModal.image_url || null}
                  arMode={modalArMode} arGrid={modalArMode}
                  photoCorners={designModal.dimensions?.photoCorners}
                  gardenPlan={designModal.dimensions?.gardenPlan}
                  survey={designModal.dimensions?.siteSurvey}
                  groundcover={designModal.dimensions?.groundcover}
                  readOnly
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
