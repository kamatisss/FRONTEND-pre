/*
 * Crew scheduling words, the same as the server (BACKEND crew_schedule.py, models CrewTimeOff / JobDecline).
 * A crew member's day is one of: off · declined · busy · rest · free.
 */

export const TIME_OFF_KINDS = [
  ['day_off', 'Day off'],
  ['sick', 'Sick'],
  ['leave', 'Leave'],
  ['training', 'Training'],
  ['other', 'Other'],
];
export const KIND_LABEL = Object.fromEntries(TIME_OFF_KINDS);

// A half day off (one date): the morning visits (8AM–12PM) or the afternoon ones (1PM–5PM). '' = the whole day.
export const DAY_PARTS = [
  ['', 'Whole day'],
  ['am', 'Morning', '8AM–12PM'],
  ['pm', 'Afternoon', '1PM–5PM'],
];
export const PART_SHORT = { am: 'AM', pm: 'PM' };
export const PART_WORD = { am: 'morning', pm: 'afternoon' };

/* A visit's half from its preferred time, as the server reads it (crew_schedule.booking_part):
 * 'morning' / 'afternoon', or an older slot like '1:00 PM - 3:00 PM' by its start; '' for any time. */
export const partOfTime = (time) => {
  const t = String(time || '').trim().toLowerCase();
  if (t === 'morning') return 'am';
  if (t === 'afternoon') return 'pm';
  const m = t.match(/^(\d{1,2})(?::\d{2})?\s*([ap])\.?m/);
  if (!m) return '';
  const hour = (Number(m[1]) % 12) + (m[2] === 'p' ? 12 : 0);
  return hour < 12 ? 'am' : 'pm';
};

/* Does a day off (a schedule cell: {state: 'off', part}) rule out a one-day visit at this time? */
export const offRulesOut = (cell, time) => cell?.state === 'off' && (!cell.part || cell.part === partOfTime(time));

export const DECLINE_REASONS = [
  ['sick', 'Sick or emergency'],
  ['other_job', 'Already have another job'],
  ['transport', 'No transport or too far'],
  ['tools', 'Lacking tools or skills'],
  ['leave', 'Personal leave'],
  ['other', 'Other'],
];

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];   // 0 = Monday, as on the server

// Crew mark days at most this far ahead and this long (the office may go further: crew_schedule.py)
export const CREW_AHEAD_DAYS = 90;
export const CREW_MAX_DAYS = 30;

export const isoToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const isoPlus = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  const x = new Date(y, m - 1, d + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
export const daysInclusive = (a, b) => {
  const p = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((p(b) - p(a)) / 864e5) + 1;
};

/* The server's error answer as one sentence ({error} or {field: message}). */
export const errorText = (d, fallback = 'Something went wrong. Please try again.') => {
  if (!d || typeof d !== 'object') return fallback;
  if (d.error) return d.error;
  const first = Object.values(d)[0];
  return (Array.isArray(first) ? first[0] : typeof first === 'string' ? first : '') || fallback;
};
