import { useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import {
  TIME_OFF_KINDS, DAY_PARTS, PART_WORD, CREW_AHEAD_DAYS, CREW_MAX_DAYS, isoToday, isoPlus, daysInclusive, errorText,
} from '../data/crewSchedule';

/*
 * "Mark days unavailable" (panel revision 8): POST /api/crew-time-off/. No approval step.
 * Jobs already on those days come back as 409 {conflicts} and are shown before anything is saved:
 *   crew    → "Decline these jobs and save" (confirm_decline: true): the office sends someone else
 *   office  → "Take them off these jobs" or "Keep them on" (remove_from_jobs: true / false)
 * One date can be a half day (part 'am' / 'pm'): only that half's visits clash. Their any-time or several-day jobs
 * that day aren't declined; they come back as heads_up, and the office is told to set the time or reassign.
 * crewId is set by the office (whose days); crew leave it out (their own).
 */
export default function TimeOffForm({ api, headers, crewId = null, crewName = '', onSaved }) {
  const office = crewId != null;
  const today = isoToday();
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [kind, setKind] = useState('day_off');
  const [part, setPart] = useState('');   // '' whole day · 'am' · 'pm' (one date only)
  const [note, setNote] = useState('');
  const [conflicts, setConflicts] = useState(null);   // jobs on those days, waiting for a choice
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const span = start && end && end >= start ? daysInclusive(start, end) : 0;
  const half = span === 1 ? part : '';   // several days are always whole days
  const when = half ? `that ${PART_WORD[half]}` : 'on those days';
  let problem = '';
  if (!start || !end) problem = 'Pick the first and last day.';
  else if (start < today) problem = 'Pick today or a later date.';
  else if (end < start) problem = 'The last day can’t be before the first day.';
  else if (!office && daysInclusive(today, end) - 1 > CREW_AHEAD_DAYS) problem = `You can mark days up to ${CREW_AHEAD_DAYS} days ahead.`;
  else if (!office && span > CREW_MAX_DAYS) problem = `One entry can cover at most ${CREW_MAX_DAYS} days.`;
  else if (kind === 'other' && !note.trim()) problem = 'Add a short note for "other".';

  const reset = () => { setConflicts(null); setError(''); };
  const save = async (extra = {}) => {
    setBusy(true); setError('');
    try {
      const r = await fetch(`${api}/crew-time-off/`, {
        method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ start, end, kind, part: half, note, ...(office && { crew: crewId }), ...extra }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 409 && d.conflicts) { setConflicts(d.conflicts); setBusy(false); return; }
      if (!r.ok) { setError(errorText(d, 'Could not save. Please try again.')); setBusy(false); return; }
      setConflicts(null); setNote(''); setStart(today); setEnd(today); setPart('');
      onSaved?.(d);
    } catch {
      setError('No connection. Marking days off needs signal: try again when you have it.');
    }
    setBusy(false);
  };

  const field = 'w-full h-11 rounded-control border border-line-2 px-3 text-base bg-surface focus:outline-none focus:ring-2 focus:ring-focus/40';
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!problem) save(); }} className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="to-start" className="block text-[13px] font-bold text-ink-muted mb-1">First day</label>
          <input id="to-start" type="date" min={today} value={start} disabled={busy}
            onChange={(e) => { setStart(e.target.value); if (!end || end < e.target.value) setEnd(e.target.value); reset(); }} className={field} />
        </div>
        <div>
          <label htmlFor="to-end" className="block text-[13px] font-bold text-ink-muted mb-1">Last day</label>
          <input id="to-end" type="date" min={start || today} max={office ? undefined : isoPlus(today, CREW_AHEAD_DAYS)} value={end} disabled={busy}
            onChange={(e) => { setEnd(e.target.value); reset(); }} className={field} />
        </div>
      </div>
      {span === 1 && (
        <fieldset className="mx-0 p-0 border-none">
          <legend className="block text-[13px] font-bold text-ink-muted mb-1">How long</legend>
          <div className="grid grid-cols-3 gap-1.5">
            {DAY_PARTS.map(([k, label, hours]) => (
              <button key={k || 'day'} type="button" aria-pressed={part === k} onClick={() => { setPart(k); reset(); }} disabled={busy}
                className={`min-h-[44px] px-2 rounded-control border text-sm font-bold cursor-pointer leading-tight ${part === k ? 'bg-ink border-ink text-white' : 'bg-surface border-line-2 text-ink-2'}`}>
                {label}
                {hours && <span className={`block text-[11px] font-semibold ${part === k ? 'text-line-2' : 'text-ink-muted'}`}>{hours}</span>}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset className="mx-0 p-0 border-none">
        <legend className="block text-[13px] font-bold text-ink-muted mb-1">Why</legend>
        <div className="flex flex-wrap gap-1.5">
          {TIME_OFF_KINDS.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); reset(); }} disabled={busy}
              className={`min-h-[40px] px-3 rounded-full border text-sm font-bold cursor-pointer ${kind === k ? 'bg-ink border-ink text-white' : 'bg-surface border-line-2 text-ink-2'}`}>
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="to-note" className="block text-[13px] font-bold text-ink-muted mb-1">
          Note{kind === 'other' ? <span className="text-danger"> *</span> : <span className="font-normal text-ink-subtle"> (optional)</span>}
        </label>
        <input id="to-note" type="text" value={note} maxLength={200} disabled={busy} onChange={(e) => setNote(e.target.value)}
          placeholder={office ? 'e.g. Called in sick' : 'e.g. Family event'} className={field} />
      </div>

      {conflicts ? (
        <div className="rounded-card border border-warning-border bg-warning-bg p-3 text-sm text-warning" role="alert">
          <p className="m-0 font-bold flex items-center gap-1.5"><AlertTriangle size={15} />
            {office ? `${crewName || 'They'} ${conflicts.length === 1 ? 'has a job' : `have ${conflicts.length} jobs`} ${when}`
              : `You have ${conflicts.length === 1 ? 'a job' : `${conflicts.length} jobs`} ${when}`}
          </p>
          <ul className="m-0 mt-1.5 pl-5">
            {conflicts.map(j => <li key={j.id}>#{j.id} {j.service_label} · {j.customer_name} · {j.when}</li>)}
          </ul>
          {office ? (
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button type="button" disabled={busy} onClick={() => save({ remove_from_jobs: true })}
                className="min-h-[44px] rounded-control bg-warning hover:bg-warning text-white font-bold border-none cursor-pointer disabled:opacity-50">Take them off these jobs</button>
              <button type="button" disabled={busy} onClick={() => save({ remove_from_jobs: false })}
                className="min-h-[44px] rounded-control bg-surface border border-warning-border text-warning font-bold cursor-pointer disabled:opacity-50">Keep them on</button>
            </div>
          ) : (
            <>
              <p className="m-0 mt-2">Saving declines {conflicts.length === 1 ? 'it' : 'them'}, so the office can send someone else.</p>
              <button type="button" disabled={busy} onClick={() => save({ confirm_decline: true })}
                className="mt-2 w-full min-h-[48px] rounded-card bg-warning hover:bg-warning text-white font-bold border-none cursor-pointer disabled:opacity-50">
                {busy ? 'Saving…' : `Decline ${conflicts.length === 1 ? 'this job' : 'these jobs'} and save`}
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          {problem && start && <p className="m-0 text-[13px] text-ink-muted">{problem}</p>}
          <button type="submit" disabled={busy || !!problem}
            className="w-full min-h-[48px] rounded-card bg-accent hover:bg-accent-hover text-white font-bold border-none cursor-pointer disabled:opacity-40 inline-flex items-center justify-center gap-2">
            {busy && <Loader2 size={16} className="animate-spin" />}
            {span > 1 ? `Mark ${span} days unavailable` : half ? `Mark the ${PART_WORD[half]} unavailable` : 'Mark this day unavailable'}
          </button>
        </>
      )}
      {error && <p role="alert" className="m-0 text-[13px] font-semibold text-danger">{error}</p>}
    </form>
  );
}
