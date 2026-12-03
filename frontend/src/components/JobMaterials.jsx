import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Undo2 } from 'lucide-react';

/*
 * Office: a job's materials (panel revision 1, BACKEND job_materials.py) in the booking panel.
 * Planned (the design) against what the crew took, brought back and lost on site, with who and when.
 * "Not accounted for" = more went out than the design uses, and it wasn't returned or recorded lost.
 * The office can book leftovers back in any status (a job cancelled after the truck was loaded).
 */
const fmt = (iso) => new Date(iso).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function JobMaterials({ api, authHeaders, booking, toast }) {
  const [data, setData] = useState(null);
  const [history, setHistory] = useState(false);
  const [back, setBack] = useState(null);   // { item_id, qty }
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    fetch(`${api}/bookings/${booking.id}/materials/`, { headers: authHeaders })
      .then(r => (r.ok ? r.json() : null)).then(setData).catch(() => setData(null));
  }, [api, authHeaders, booking.id]);
  useEffect(load, [load, booking.status]);

  if (!data || !data.rows.length) return null;

  const saveBack = async () => {
    setSaving(true);
    try {
      const r = await fetch(`${api}/bookings/${booking.id}/return/`, {
        method: 'POST', headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ lines: [{ item_id: back.item_id, quantity: back.qty }], note: 'Booked back by the office' }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) toast(d.error || 'Could not save.', 'error');
      else { toast(`${back.qty} back in stock.`); setBack(null); setData(d); }
    } catch {
      toast('Network error. Please try again.', 'error');
    }
    setSaving(false);
  };

  return (
    <section>
      <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">Materials</h3>
      {data.unaccounted.length > 0 && (
        <p role="note" className="flex items-start gap-1.5 text-xs rounded-lg px-3 py-2 mb-2 border border-amber-200 bg-amber-50 text-amber-900">
          <AlertTriangle size={14} className="shrink-0 mt-px" />
          <span>Not accounted for: <b>{data.unaccounted.join(', ')}</b>. Taken beyond the design, and not returned or recorded as lost. Check with the crew.</span>
        </p>
      )}
      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[11px] uppercase tracking-wider text-slate-400 text-right">
              <th className="text-left font-bold px-3 py-2">Item</th>
              <th className="font-bold px-2 py-2">Plan</th><th className="font-bold px-2 py-2">Taken</th>
              <th className="font-bold px-2 py-2">Back</th><th className="font-bold px-2 py-2">Lost</th>
              <th className="font-bold px-3 py-2">Out</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.rows.map(r => (
              <tr key={r.item_id} className="text-right text-slate-700">
                <td className="text-left px-3 py-2">
                  <span className="font-semibold text-slate-800">{r.name}</span>
                  {r.extra && <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">extra, not in plan</span>}
                  {r.left_to_take > 0 && data.can_checkout && <span className="block text-[11px] text-slate-400">{r.left_to_take} still to take · {r.available_now} in stock</span>}
                </td>
                <td className="px-2 py-2">{r.planned || '–'}</td>
                <td className="px-2 py-2">{r.taken || '–'}</td>
                <td className="px-2 py-2">{r.returned || '–'}</td>
                <td className="px-2 py-2">{r.damaged || '–'}</td>
                <td className="px-3 py-2 whitespace-nowrap">
                  <b className={r.over_plan ? 'text-amber-700' : ''}>{r.out || '–'}</b>
                  {r.out - r.damaged > 0 && (
                    <button type="button" title="Book leftovers back into stock" aria-label={`Book ${r.name} back into stock`}
                      onClick={() => setBack({ item_id: r.item_id, name: r.name, qty: r.over_plan || 1, max: r.out - r.damaged })}
                      className="ml-1.5 align-middle w-7 h-7 rounded-md border border-slate-200 bg-white text-slate-500 cursor-pointer inline-flex items-center justify-center hover:text-emerald-700">
                      <Undo2 size={13} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {back && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-slate-600">Back into stock: {back.name}</span>
          <input type="number" min={1} max={back.max} value={back.qty} aria-label="How many came back"
            onChange={e => setBack({ ...back, qty: Math.max(1, Math.min(back.max, parseInt(e.target.value, 10) || 1)) })}
            className="w-20 h-9 rounded-lg border border-slate-300 px-2 text-sm" />
          <button type="button" onClick={saveBack} disabled={saving}
            className="h-9 px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold border-none cursor-pointer disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button>
          <button type="button" onClick={() => setBack(null)} className="h-9 px-2 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer">Cancel</button>
        </div>
      )}
      {data.history.length > 0 && (
        <>
          <button type="button" onClick={() => setHistory(h => !h)} aria-expanded={history}
            className="mt-2 p-0 bg-transparent border-none text-xs font-bold text-emerald-700 cursor-pointer inline-flex items-center gap-1">
            {history ? <ChevronUp size={13} /> : <ChevronDown size={13} />} Who took what ({data.history.length})
          </button>
          {history && (
            <ul className="m-0 mt-1.5 p-0 list-none space-y-1 text-xs text-slate-600">
              {data.history.map(h => (
                <li key={h.id}>
                  <span className="text-slate-400">{fmt(h.at)}</span> · <b className="text-slate-700">{h.user_name || 'Someone'}</b>{' '}
                  {h.reason === 'job_out' ? 'took' : h.reason === 'job_return' ? 'brought back' : 'recorded lost'} {h.quantity} {h.item_name}
                  {h.note && h.note.includes('·') ? <span className="text-slate-400"> ({h.note.split('·').slice(1).join('·').trim()})</span> : null}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
