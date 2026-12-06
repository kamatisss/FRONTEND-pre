/*
 * "Book this" before signing in: the landing page, AI designer, Project Hub and site header save what the
 * person picked in localStorage (pending_booking_context); after sign-in they land on Book a service with it
 * filled in. Book a service stamps it with openedAt the first time it opens, so that redirect happens once
 * (not on every later sign-in), and a booking opened over a day ago no longer fills in the form.
 */
export const PENDING_BOOKING_KEY = 'pending_booking_context';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

const read = () => {
  try { return JSON.parse(localStorage.getItem(PENDING_BOOKING_KEY) || 'null'); } catch { return null; }
};

// Sign-in should go to Book a service: there is a saved booking the form hasn't opened yet
export const hasUnopenedBooking = () => { const c = read(); return !!c && !c.openedAt; };

// Book a service, on open: the saved details to fill in (marking them opened), or null
export function takePendingBooking() {
  const c = read();
  if (!c) return null;
  if (c.openedAt && Date.now() - c.openedAt > MAX_AGE_MS) { localStorage.removeItem(PENDING_BOOKING_KEY); return null; }
  if (!c.openedAt) localStorage.setItem(PENDING_BOOKING_KEY, JSON.stringify({ ...c, openedAt: Date.now() }));
  return c;
}
