/*
 * Project length words (BACKEND duration.py, pricing.days_for): working days as a range, the long end
 * allowing for weather and site surprises. {low, high} → "about 3–4 working days".
 */
export function workDaysText(days) {
  if (!days || !days.low) return '';
  const { low, high } = days;
  const n = high && high > low ? `${low}–${high}` : `${low}`;
  return `about ${n} working day${(high || low) === 1 ? '' : 's'}`;
}

export const capitalise = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
