/*
 * Minimum notice for bookings: a customer can book at the earliest today + N days, where N is the
 * owner's setting in Business profile (min_lead_days, GET /api/business/). The server checks the same rule
 * (serializers.ServiceBookingSerializer.validate_scheduled_date), so the date pickers only save a round trip.
 * The office's Reschedule is not limited by it: urgent jobs can still be moved to today.
 */

/** Local midnight of the first day a customer may pick. */
export function earliestBookingDate(minLeadDays, now = new Date()) {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  day.setDate(day.getDate() + Math.max(0, Math.floor(Number(minLeadDays) || 0)));
  return day;
}

/** The line under the date picker, or '' when same-day bookings are allowed. */
export function leadTimeHint(minLeadDays, now = new Date()) {
  const n = Math.max(0, Math.floor(Number(minLeadDays) || 0));
  if (!n) return '';
  const first = earliestBookingDate(n, now)
    .toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' });
  return `The earliest date you can book is ${first}. We need ${n} day${n === 1 ? '' : 's'} to prepare.`;
}
