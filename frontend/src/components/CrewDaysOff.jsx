import { useCallback, useEffect, useState } from 'react';
import { CalendarX2, Plus, X } from 'lucide-react';
import TimeOffForm from './TimeOffForm';
import { errorText } from '../data/crewSchedule';

import { ask } from './ui/dialogs';
/*
 * Crew "Me" tab: the days I can't work (panel revision 8). Mark them myself, no approval needed; the office sees
 * them in the dispatch calendar and won't be offered me on those days. Jobs already on those days are declined
 * when I save (TimeOffForm asks first). Days the office marked, or cancelled, show here too.
 */
export default function CrewDaysOff({ api, headers, toast, onChanged }) {
  const [entries, setEntries] = useState(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(null);

  const load = useCallback(() => {
    fetch(`${api}/crew-time-off/`, { headers })
      .then(r => (r.ok ? r.json() : null)).then(d => setEntries(Array.isArray(d) ? d : [])).catch(() => setEntries(e => e || []));
  }, [api, headers]);
  useEffect(load, [load]);

  const saved = (d) => {
    const still = d.heads_up?.length
      ? ` You're still on ${d.heads_up.map(j => `#${j.id}`).join(', ')} that day: the office was told to set the time or reassign.`
      : '';
    toast?.((d.declined?.length
      ? `Saved: ${d.label}. You were taken off ${d.declined.map(id => `#${id}`).join(', ')} and the office was told.`
      : `Saved: ${d.label}. The office can see it.`) + still);
    setAdding(false);
    load();
    if (d.declined?.length) onChanged?.();   // jobs left the list
  };

  const cancel = async (entry) => {
    if (!(await ask({ title: `Cancel "${entry.label}"?`, text: 'You can be given jobs on those days again.', confirmLabel: 'Cancel days off', cancelLabel: 'Keep them' }))) return;
    setBusy(entry.id);
    try {
      const r = await fetch(`${api}/crew-time-off/${entry.id}/cancel/`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{}' });
      if (!r.ok) toast?.(errorText(await r.json().catch(() => ({}))), 'error');
      else load();
    } catch {
      toast?.('No connection. Try again when you have signal.', 'error');
    }
    setBusy(null);
  };

  return (
    <section className="bg-surface rounded-card border border-line p-4">
      <div className="flex items-center gap-2">
        <p className="m-0 flex-1 text-xs font-bold text-ink-muted">Days I can’t work</p>
        <button type="button" onClick={() => setAdding(v => !v)} aria-expanded={adding}
          className="min-h-[40px] px-3 rounded-card border border-line bg-surface text-sm font-bold text-accent cursor-pointer inline-flex items-center gap-1">
          {adding ? <><X size={15} /> Close</> : <><Plus size={15} /> Add</>}
        </button>
      </div>
      {adding && <div className="mt-3"><TimeOffForm api={api} headers={headers} onSaved={saved} /></div>}
      {!entries ? <p className="m-0 mt-2 text-sm text-ink-muted">Loading…</p> : !entries.length ? (
        !adding && <p className="m-0 mt-2 text-sm text-ink-muted">None marked. Sick, on leave or a day off? Add it so the office plans around it.</p>
      ) : (
        <ul className="m-0 mt-2 p-0 list-none divide-y divide-line">
          {entries.map(e => (
            <li key={e.id} className="py-2.5 flex items-center gap-3">
              <CalendarX2 size={16} className="text-ink-subtle shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="m-0 text-sm font-semibold text-ink">{e.label}</p>
                <p className="m-0 text-xs text-ink-muted">{e.note}{e.note && e.by_office ? ' · ' : ''}{e.by_office ? `Marked by ${e.created_by_name}` : ''}</p>
              </div>
              {!e.by_office && (
                <button type="button" onClick={() => cancel(e)} disabled={busy === e.id}
                  className="min-h-[40px] px-3 rounded-card border border-line bg-surface text-xs font-bold text-danger cursor-pointer disabled:opacity-50">Cancel</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
