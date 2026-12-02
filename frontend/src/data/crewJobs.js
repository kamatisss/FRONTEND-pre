import { navLink } from './navApps';
// Crew job helpers shared by the crew screens (Today, Jobs, job page). Rules mirror
// BACKEND apps/library/field_work.py.

export const SERVICE = {
  maintenance: 'Maintenance', consultation: 'Consultation', hardscaping: 'Full hardscaping', Softscape: 'Softscape / planting',
};
export const TIME = { anytime: 'Any time', morning: 'Morning (8AM–12PM)', afternoon: 'Afternoon (1PM–5PM)' };
export const TIME_SHORT = { anytime: 'Any time', morning: 'Morning', afternoon: 'Afternoon' };

// Status colours match the office booking queue (BookingQueue STATUS_STYLES): the brand stays emerald,
// these only say where a job is.
export const STATUS = {
  Installing:   { label: 'In progress',       bar: 'bg-orange-500',  chip: 'bg-orange-50 text-orange-700 border-orange-200' },
  Preparing:    { label: 'Confirmed',         bar: 'bg-blue-600',    chip: 'bg-blue-50 text-blue-700 border-blue-200' },
  Pending:      { label: 'Awaiting office',   bar: 'bg-amber-500',   chip: 'bg-amber-50 text-amber-700 border-amber-200' },
  'For Review': { label: 'Awaiting sign-off', bar: 'bg-violet-600',  chip: 'bg-violet-50 text-violet-700 border-violet-200' },
  Finished:     { label: 'Finished',          bar: 'bg-emerald-600', chip: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  Cancelled:    { label: 'Cancelled',         bar: 'bg-slate-500',   chip: 'bg-slate-100 text-slate-600 border-slate-200' },
};
export const statusOf = (s) => STATUS[s] || { label: s, bar: 'bg-slate-500', chip: 'bg-slate-100 text-slate-600 border-slate-200' };

export const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayIso = () => isoDay(new Date());

export function dayLabel(iso, today) {
  if (!iso) return 'No date';
  const t = new Date(`${today}T00:00:00`);
  const rel = { [today]: 'Today' };
  rel[isoDay(new Date(t.getTime() + 864e5))] = 'Tomorrow';
  rel[isoDay(new Date(t.getTime() - 864e5))] = 'Yesterday';
  return rel[iso] || new Date(`${iso}T00:00:00`).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' });
}
export const clockTime = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' }) : '');

const DONE = ['For Review', 'Finished', 'Cancelled'];
const TIME_ORDER = { morning: 0, afternoon: 1, anytime: 2 };

/*
 * Split the crew member's jobs for the Today and Jobs screens:
 *  today    — work for today: jobs in progress (any start date; multi-day jobs) and confirmed or
 *             awaiting jobs dated today. The one they're clocked in to comes first, then in-progress
 *             work, then confirmed jobs by time of day, then ones still awaiting the office.
 *  upcoming — later dates, soonest first. review / finished — after the work.
 */
export function groupJobs(bookings, today, clockedJobId) {
  const rank = (b) => (b.id === clockedJobId ? 0 : b.status === 'Installing' ? 1 : b.status === 'Preparing' ? 2 : 3);
  const todays = bookings
    .filter(b => !DONE.includes(b.status) && (b.status === 'Installing' || b.scheduled_date <= today))
    .sort((a, b) => rank(a) - rank(b) || (TIME_ORDER[a.preferred_time] ?? 3) - (TIME_ORDER[b.preferred_time] ?? 3) || a.id - b.id);
  const ids = new Set(todays.map(b => b.id));
  const byDate = (a, b) => (a.scheduled_date || '').localeCompare(b.scheduled_date || '') || a.id - b.id;
  return {
    today: todays,
    upcoming: bookings.filter(b => !ids.has(b.id) && !DONE.includes(b.status)).sort(byDate),
    review: bookings.filter(b => b.status === 'For Review').sort(byDate),
    finished: bookings.filter(b => b.status === 'Finished').sort((a, b) => byDate(b, a)).slice(0, 10),
  };
}

/*
 * Hand-over: what a good crew goes through with the customer before leaving a finished job (CrewJobCard,
 * above "Submit for sign-off"). A reminder ticked on the phone, never a lock: the customer may not be home.
 * Planting and hardscape point the customer to the care tips their app shows for the next 2 months
 * (data/customerDashboard.js aftercare); a maintenance visit only reports what was done.
 */
const HAND_OVER = {
  water: 'Showed the customer how and when to water: every morning for the first 2 weeks, a slow deep soak',
  paving: 'Told them: no cars or heavy loads on the new paving for 2 weeks',
  app: 'Told them the care tips are in their account on our app for the next 2 months',
  report: 'Told the customer what was done and anything to watch',
  clean: 'Site swept, cuttings, empty pots and bags taken away',
  tools: 'Tools and leftover materials loaded on the truck',
};
export function handOverItems(serviceType) {
  const type = String(serviceType || '').toLowerCase();
  const keys = type === 'consultation' ? []
    : type === 'maintenance' ? ['report', 'clean', 'tools']
      : type === 'hardscaping' ? ['paving', 'water', 'app', 'clean', 'tools']
        : ['water', 'app', 'clean', 'tools'];
  return keys.map(key => ({ key, label: HAND_OVER[key] }));
}

/*
 * "Your day" (the strip under the crew greeting): jobs today and how many are done, deliveries to make,
 * cash on delivery to collect. Done today = handed over (For Review) or finished, dated today.
 */
export function dayCounts({ bookings = [], groups, deliveries = [], cash = 0, today }) {
  const done = bookings.filter(b => ['For Review', 'Finished'].includes(b.status) && b.scheduled_date === today).length;
  return { jobs: groups.today.length + done, done, underWay: groups.today.filter(b => b.status === 'Installing').length,
           deliveries: deliveries.length, cash };
}

// Navigate to a job: its site pin when known, else the written address; Google Maps or Waze (data/navApps.js)
export const navUrl = (b) => navLink({ lat: b.site_lat ?? NaN, lng: b.site_lng ?? NaN, address: b.service_address });
export const telOf = (b) => (b.contact_number || '').replace(/[^\d+]/g, '');

// "On my way" by text message, when the app has no data signal (SMS often still gets through in rural areas).
// The same words the app's own message uses; the crew member's name when known.
export function onMyWayText({ customerName, crewName, businessName, eta }) {
  const first = String(customerName || '').trim().split(/\s+/)[0];
  const who = crewName ? `${crewName} from ${businessName}` : businessName;
  return `Hi${first ? ` ${first}` : ''}, this is ${who}. We're on our way and should arrive in about ${eta} minutes.`;
}
// sms: link that opens the phone's messages app with the text filled in ("?&body=" works on Android and iPhone)
export const smsLink = (phone, body) => `sms:${phone}?&body=${encodeURIComponent(body)}`;
