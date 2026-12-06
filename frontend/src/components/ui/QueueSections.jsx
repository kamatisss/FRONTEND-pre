import { ChevronDown, ChevronRight } from 'lucide-react';

/*
 * Staff queues grouped by WHEN (backend work_queues.with_sections, ?grouped=1): Bookings (Overdue · Today ·
 * Tomorrow · This week · Later, or Today · Yesterday · Last 7 days · Last 30 days · Older for finished work) and
 * Orders (Waiting 2+ days · Yesterday · Today, or the history ones). The server sends each section's count and
 * tags every row with its section, so the headers are right on every page. A folded section isn't fetched at
 * all ("Later · 33 · Show"): opening it asks the server again with ?show=<the open sections>.
 */

// What a red section asks the office to do
const HINTS = {
  overdue: 'Past the visit date: confirm, reschedule or cancel these',
  waiting: 'Waiting the longest: deal with these first',
};

/** A section header: its name, its count, and Show / Hide. Fills its cell or list item. */
export function SectionHeader({ section, continued = false, onToggle }) {
  const red = section.tone === 'red';
  const hint = !section.open && HINTS[section.key];
  return (
    <button type="button" onClick={onToggle} aria-expanded={section.open}
      className={`w-full flex items-center gap-2 px-4 py-2 min-h-[40px] text-left border-none cursor-pointer focus-visible:outline-2 focus-visible:outline-focus focus-visible:-outline-offset-2 ${red ? 'bg-danger-bg text-danger' : 'bg-sunken hover:bg-sand-deep text-ink-2'}`}>
      {section.open ? <ChevronDown size={15} aria-hidden="true" className="shrink-0" /> : <ChevronRight size={15} aria-hidden="true" className="shrink-0" />}
      <span className="text-ui-sm font-semibold">{section.label}{continued ? ' (continued)' : ''}</span>
      <span className={`min-w-[22px] h-5 px-1.5 rounded-chip text-caption font-semibold inline-flex items-center justify-center ${red ? 'bg-danger text-paper' : 'bg-surface text-ink-2 border border-line-2'}`}>
        {section.count.toLocaleString('en-PH')}
      </span>
      {hint && <span className="hidden sm:inline text-xs font-medium truncate">{hint}</span>}
      <span className={`ml-auto shrink-0 text-ui-sm font-semibold underline underline-offset-4 ${red ? 'text-danger decoration-danger-border' : 'text-ink decoration-line-2'}`}>{section.open ? 'Hide' : 'Show'}</span>
    </button>
  );
}
