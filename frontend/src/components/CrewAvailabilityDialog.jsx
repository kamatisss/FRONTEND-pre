import { useCallback, useEffect, useState } from 'react';
import { CalendarX2, Loader2 } from 'lucide-react';
import ConfirmDialog from './ui/ConfirmDialog';
import TimeOffForm from './TimeOffForm';
import { WEEKDAYS, errorText } from '../data/crewSchedule';

/*
 * Office: one crew member's availability (panel revision 8), opened from their name in the week calendar.
 *   Works on     the weekdays they normally work (another day is a warning when assigning, never a block)
 *   Days off     what's ahead; the office can cancel one with a reason the crew member is told
 *   Mark days    TimeOffForm, for them
 */
export default function CrewAvailabilityDialog({ api, headers, crew, toast, onClose, onChanged }) {
  const [entries, setEntries] = useState(null);
  const [days, setDays] = useState(crew.work_days || [0, 1, 2, 3, 4, 5]);
  const [savingDays, setSavingDays] = useState(false);
  const [cancelling, setCancelling] = useState(null);   // { id, reason }
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch(`${api}/crew-time-off/?crew=${crew.id}`, { headers })
      .then(r => (r.ok ? r.json() : [])).then(setEntries).catch(() => setEntries([]));
  }, [api, headers, crew.id]);
  useEffect(load, [load]);

  const changed = () => { load(); onChanged?.(); };

  const saveDays = async (next) => {
    if (!next.length) return;
    setDays(next); setSavingDays(true);
    try {
      const r = await fetch(`${api}/crew-time-off/work-days/`, {
        method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ crew: crew.id, work_days: next }),
      });
      if (!r.ok) toast(errorText(await r.json().catch(() => ({}))), 'error');
      else onChanged?.();
    } catch {
      toast('Network error. Please try again.', 'error');
    }
    setSavingDays(false);
  };

  const cancel = async () => {
    if (!cancelling?.reason.trim()) return;
    setBusy(true);
    try {
      const r = await fetch(`${api}/crew-time-off/${cancelling.id}/cancel/`, {
        method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: cancelling.reason }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) toast(errorText(d), 'error');
      else { toast(`Cancelled. ${crew.name} has been told.`); setCancelling(null); changed(); }
    } catch {
      toast('Network error. Please try again.', 'error');
    }
    setBusy(false);
  };

  const saved = (d) => {
    const extra = d.removed?.length ? ` Taken off ${d.removed.map(id => `#${id}`).join(', ')}: assign someone else.`
      : d.kept?.length ? ` Kept on ${d.kept.map(id => `#${id}`).join(', ')}.` : '';
    const still = d.heads_up?.length
      ? ` Still on ${d.heads_up.map(j => `#${j.id}`).join(', ')} that day: set the ${d.part === 'am' ? 'afternoon' : 'morning'} or reassign.`
      : '';
    toast(`${crew.name}: ${d.label}. They have been told.${extra}${still}`);
    changed();
  };

  return (
    <ConfirmDialog open title={`${crew.name}: availability`} cancelLabel="Close" onCancel={onClose}>
      <section>
        <p className="m-0 mb-1.5 text-[13px] font-bold text-slate-600">Works on {savingDays && <Loader2 size={12} className="inline animate-spin" />}</p>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Work days">
          {WEEKDAYS.map((label, i) => {
            const on = days.includes(i);
            return (
              <button key={label} type="button" aria-pressed={on} disabled={savingDays || (on && days.length === 1)}
                onClick={() => saveDays(on ? days.filter(d => d !== i) : [...days, i].sort())}
                className={`w-11 h-9 rounded-lg border text-xs font-bold cursor-pointer disabled:cursor-not-allowed ${on ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-slate-300 text-slate-500'}`}>
                {label}
              </button>
            );
          })}
        </div>
        <p className="m-0 mt-1 text-xs text-slate-500">A job on another day shows as a rest-day warning. It is never blocked.</p>
      </section>

      <section className="mt-4">
        <p className="m-0 mb-1.5 text-[13px] font-bold text-slate-600">Days off ahead</p>
        {!entries ? <p className="m-0 text-sm text-slate-500">Loading…</p> : !entries.length ? (
          <p className="m-0 text-sm text-slate-500">None marked.</p>
        ) : (
          <ul className="m-0 p-0 list-none divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {entries.map(e => (
              <li key={e.id} className="px-3 py-2 text-sm">
                <div className="flex items-center gap-2">
                  <CalendarX2 size={15} className="text-slate-400 shrink-0" />
                  <span className="flex-1 min-w-0">
                    <b className="text-slate-800">{e.label}</b>
                    {e.note && <span className="text-slate-500"> · {e.note}</span>}
                    <span className="block text-xs text-slate-400">{e.by_office ? `Marked by ${e.created_by_name}` : 'Marked by them'}</span>
                  </span>
                  {cancelling?.id !== e.id && (
                    <button type="button" onClick={() => setCancelling({ id: e.id, reason: '' })}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-red-600 cursor-pointer hover:bg-red-50">Cancel</button>
                  )}
                </div>
                {cancelling?.id === e.id && (
                  <div className="mt-2 flex gap-2">
                    <input autoFocus aria-label="Why cancel" value={cancelling.reason} maxLength={200} disabled={busy}
                      onChange={(ev) => setCancelling({ ...cancelling, reason: ev.target.value })} placeholder={`Why? ${crew.name} is told`}
                      className="flex-1 min-w-0 h-9 rounded-lg border border-slate-300 px-2 text-sm" />
                    <button type="button" onClick={cancel} disabled={busy || !cancelling.reason.trim()}
                      className="h-9 px-3 rounded-lg bg-red-600 text-white text-xs font-bold border-none cursor-pointer disabled:opacity-40">Cancel days</button>
                    <button type="button" onClick={() => setCancelling(null)} disabled={busy}
                      className="h-9 px-2 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer">Keep</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-4 pt-4 border-t border-slate-100">
        <p className="m-0 mb-2 text-[13px] font-bold text-slate-600">Mark {crew.name} unavailable</p>
        <TimeOffForm api={api} headers={headers} crewId={crew.id} crewName={crew.name} onSaved={saved} />
      </section>
    </ConfirmDialog>
  );
}
