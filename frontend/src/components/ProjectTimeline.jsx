import { useState } from 'react';
import { Check, CalendarClock } from 'lucide-react';
import { workDaysText, capitalise } from '../data/projectLength';

/* Project progress in the office's job panel (BookingQueue drawer).
   Two measures, shown side by side and never merged (BACKEND project_board.py):
     • Office stage: the project tracker's pipeline status and its %, moved by the office;
     • Crew stages: site preparation, installation, final inspection, completed by the crew.
   Plus the target end date (drives the "Overdue" flag on the Projects page). The full history (project and
   booking together) is the History section of the job panel (BookingQueue BookingHistory). */

const CREW_STAGES = [
  ['site_prep', 'Site preparation'],
  ['installation', 'Installation'],
  ['final_inspection', 'Final inspection'],
];
const OPEN = ['Pending', 'Preparing', 'Installing', 'For Review'];


export function Bar({ pct, tone = 'bg-blue-600' }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${pct >= 100 ? 'bg-emerald-500' : tone}`} style={{ width: `${Math.min(100, pct || 0)}%` }} />
      </div>
      <span className="text-[11px] font-bold text-slate-500 w-8 text-right">{pct || 0}%</span>
    </div>
  );
}

export default function ProjectTimeline({ api, authHeaders, toast, booking, onChanged }) {
  const t = booking.tracker;
  const [end, setEnd] = useState(t?.estimated_end_date || '');
  const [saving, setSaving] = useState(false);

  // A fresh copy of the booking resets the box to the saved date
  const saved = t?.estimated_end_date || '';
  const [seenSaved, setSeenSaved] = useState(saved);
  if (saved !== seenSaved) { setSeenSaved(saved); setEnd(saved); }

  const done = new Set((booking.project_milestones || []).filter(m => m.completion_pct >= 100).map(m => m.phase));
  const crewDone = CREW_STAGES.filter(([id]) => done.has(id)).length;
  const editable = t && OPEN.includes(booking.status);

  const applyEstimate = () => saveEnd(null);
  const saveEnd = async (value = end) => {
    const next = value || null;
    if (value !== null && next === (t.estimated_end_date || null)) return;
    setSaving(true);
    try {
      const r = await fetch(`${api}/projects/${t.id}/`, {
        method: 'PATCH', headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ estimated_end_date: next }),
      });
      if (!r.ok) throw new Error();
      toast(next ? 'Target end date saved. It won’t change by itself now.' : 'The end date now follows the work estimate.');
      onChanged?.();
    } catch {
      toast('Could not save the target end date.', 'error');
      setEnd(t.estimated_end_date || '');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 p-3">
          <p className="m-0 text-[11px] font-bold uppercase tracking-wider text-slate-400">Office stage</p>
          {t ? (
            <>
              <p className="m-0 mt-1 mb-2 text-sm font-bold text-slate-800">{t.status_display}</p>
              <Bar pct={t.progress_percentage} />
            </>
          ) : <p className="m-0 mt-1 text-sm text-slate-500">No project set up yet.</p>}
        </div>
        <div className="rounded-xl border border-slate-200 p-3">
          <p className="m-0 text-[11px] font-bold uppercase tracking-wider text-slate-400">Crew stages · {crewDone}/{CREW_STAGES.length}</p>
          <ul className="m-0 mt-1.5 p-0 list-none space-y-1">
            {CREW_STAGES.map(([id, label]) => (
              <li key={id} className={`flex items-center gap-2 text-sm ${done.has(id) ? 'text-emerald-700 font-semibold' : 'text-slate-500'}`}>
                <span className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${done.has(id) ? 'bg-emerald-500 text-white' : 'border border-slate-300'}`}>
                  {done.has(id) && <Check size={11} strokeWidth={3} />}
                </span>
                {label}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {t && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex-1 min-w-[180px]">
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1"><CalendarClock size={12} /> Target end date</span>
            <input type="date" value={end || ''} disabled={!editable || saving} onChange={e => setEnd(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-800 bg-white disabled:bg-slate-50 disabled:text-slate-500" />
          </label>
          {editable && (end || '') !== (t.estimated_end_date || '') && (
            <button type="button" onClick={() => saveEnd()} disabled={saving}
              className="h-10 px-4 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white border-none cursor-pointer disabled:opacity-50">
              {saving ? 'Saving…' : 'Save'}
            </button>
          )}
          {editable && t.end_date_source === 'office' && t.work_estimate && (
            <button type="button" onClick={applyEstimate} disabled={saving}
              className="h-10 px-3 rounded-lg text-sm font-bold bg-white border border-slate-300 text-slate-700 cursor-pointer hover:bg-slate-50 disabled:opacity-50">
              Use the estimate
            </button>
          )}
          <p className="basis-full m-0 text-xs text-slate-500">
            {t.work_estimate ? (
              <>
                <b className="text-slate-700">{capitalise(workDaysText(t.work_estimate))}</b>
                {t.work_estimate.crew_hours ? ` · ${t.work_estimate.crew_hours} crew-hours with ${t.work_estimate.crew_count} crew` : ''}.{' '}
                {t.end_date_source === 'office' ? 'You set this date: it stays as it is.' : 'The date follows the estimate, skipping Sundays and blocked days, until you set your own.'}
              </>
            ) : 'No work estimate for this job (no design). '}
            {' '}A job past this date shows as overdue on the Projects page.
          </p>
        </div>
      )}

    </div>
  );
}
