import { useCallback, useEffect, useState } from 'react';
import { PackageCheck, ChevronDown, ChevronUp, Minus, Plus, Undo2, Loader2 } from 'lucide-react';
import { productImage } from '../data/productImage';
import { cachedGet, sendAction } from '../crew/outbox';
import { useOutbox } from '../crew/useOutbox';

/*
 * Crew: "Load the truck" (panel revision 1, BACKEND job_materials.py). Replaces the old phone-only checklist.
 *   Load     tick what goes on the truck, change the numbers if needed, Confirm checkout → stock goes down now
 *   Extra    something the design doesn't use (spare plants, soil): allowed, the office is told
 *   Return   after the work: leftovers back to the yard (+stock) and plants lost or dead on site (recorded)
 * Both go through the offline outbox (kind checkout / materials_return), so no signal in the yard is fine and a
 * resend never takes stock twice. Without signal the list shows the last numbers this phone saw.
 */
const KINDS = ['checkout', 'materials_return'];

function Stepper({ value, onChange, max = 1000, label }) {
  const set = (n) => onChange(Math.max(0, Math.min(max, n)));
  return (
    <span className="inline-flex items-center gap-1 shrink-0">
      <button type="button" aria-label={`Fewer ${label}`} onClick={() => set(value - 1)}
        className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-600 cursor-pointer inline-flex items-center justify-center"><Minus size={15} /></button>
      <input type="number" inputMode="numeric" min={0} max={max} value={value} aria-label={label}
        onChange={e => set(parseInt(e.target.value, 10) || 0)}
        className="w-12 h-9 rounded-lg border border-slate-200 text-center text-[15px] font-extrabold text-slate-900" />
      <button type="button" aria-label={`More ${label}`} onClick={() => set(value + 1)}
        className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-600 cursor-pointer inline-flex items-center justify-center"><Plus size={15} /></button>
    </span>
  );
}

export default function LoadTheTruck({ booking, toast, onSummary }) {
  const planned = booking.materials || [];
  const key = `crew-bring-${booking.id}`;
  const [open, setOpen] = useState(booking.status !== 'Installing');
  const [summary, setSummary] = useState(null);
  const [savedAt, setSavedAt] = useState(null);
  const [mode, setMode] = useState('load');          // load | return
  const [pick, setPick] = useState(() => {           // {item id: {on, qty}} while loading, kept on this phone
    try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch { return {}; }
  });
  const [back, setBack] = useState({});              // {item id: {qty, lost}}
  const [extras, setExtras] = useState([]);          // [{item_id, name, thumbnail}] added by hand
  const [catalog, setCatalog] = useState(null);
  const [sending, setSending] = useState(false);
  const outbox = useOutbox();
  const waiting = outbox.filter(e => KINDS.includes(e.kind) && e.state === 'waiting' && e.ref?.bookingId === booking.id);

  const load = useCallback(() => {
    cachedGet(`/bookings/${booking.id}/materials/`, `materials-${booking.id}`).then(({ data, savedAt: at }) => {
      if (data) { setSummary(data); setSavedAt(at); onSummary?.(data); }
    });
  }, [booking.id, onSummary]);
  useEffect(load, [load]);

  const remember = (next) => {
    setPick(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage full: ticks just aren't kept */ }
  };

  // One row per item: the plan, the ledger, and anything added by hand
  const byId = new Map();
  planned.forEach(p => byId.set(Number(p.product_id), { item_id: Number(p.product_id), name: p.name, thumbnail: p.thumbnail,
    category: p.category, planned: p.quantity, taken: 0, returned: 0, damaged: 0, out: 0, left_to_take: p.quantity, extra: false }));
  (summary?.rows || []).forEach(r => byId.set(r.item_id, { ...byId.get(r.item_id), ...r }));
  extras.forEach(x => { if (!byId.has(x.item_id)) byId.set(x.item_id, { ...x, planned: 0, taken: 0, returned: 0, damaged: 0, out: 0, left_to_take: 0, extra: true }); });
  const rows = [...byId.values()];
  if (!rows.length) return null;

  const qtyOf = (r) => pick[r.item_id]?.qty ?? (r.left_to_take || (r.extra ? 1 : 0));
  const chosen = rows.filter(r => pick[r.item_id]?.on && qtyOf(r) > 0);
  const takenAll = rows.filter(r => !r.extra).every(r => r.taken >= r.planned);
  const totalPlanned = rows.reduce((s, r) => s + (r.planned || 0), 0);
  const totalTaken = rows.reduce((s, r) => s + Math.min(r.taken || 0, r.planned || 0), 0);
  const stillOut = rows.filter(r => r.out - r.damaged > 0);
  const canCheckout = ['Preparing', 'Installing'].includes(booking.status);
  const canReturn = ['Preparing', 'Installing', 'For Review'].includes(booking.status);

  const send = async (kind, path, lines, label, done) => {
    setSending(true);
    try {
      const res = await sendAction({ label, path, body: { lines }, kind, ref: { bookingId: booking.id } });
      if (res.queued) toast?.('No signal: saved on this phone. It will be sent, and the stock changed, when you have signal.');
      else toast?.(done);
      if (kind === 'checkout') remember({});
      setBack({});
      if (res.data?.rows) { setSummary(res.data); setSavedAt(null); onSummary?.(res.data); } else load();
    } catch (e) {
      toast?.(e.message || 'Could not send. Please try again.', 'error');
    }
    setSending(false);
  };

  const checkout = () => send('checkout', `/bookings/${booking.id}/checkout/`,
    chosen.map(r => ({ item_id: r.item_id, quantity: qtyOf(r) })),
    `Take stock for job #${booking.id}`,
    `Checked out ${chosen.reduce((s, r) => s + qtyOf(r), 0)} items. The stock is updated.`);

  const lines = Object.entries(back).map(([id, v]) => ({ item_id: Number(id), quantity: v.qty || 0, damaged: v.lost || 0 }))
    .filter(l => l.quantity || l.damaged);
  const giveBack = () => send('materials_return', `/bookings/${booking.id}/return/`, lines,
    `Leftovers for job #${booking.id}`, 'Saved. Leftovers are back in stock.');

  const addExtra = async () => {
    if (catalog) return;
    const { data } = await cachedGet('/inventory/', 'catalog');
    setCatalog(Array.isArray(data) ? data : (data?.results || []));
  };

  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden">
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
        className="w-full min-h-[48px] flex items-center justify-between gap-2 px-3 bg-white border-none cursor-pointer text-left">
        <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <PackageCheck size={16} className="text-emerald-600" /> Load the truck
          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${takenAll ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
            Taken {totalTaken} of {totalPlanned}
          </span>
        </span>
        {open ? <ChevronUp size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />}
      </button>
      {open && (
        <div className="border-t border-slate-100">
          {savedAt && <p className="m-0 px-3 py-1.5 text-xs bg-slate-50 text-slate-500">No signal: numbers from {new Date(savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.</p>}
          {waiting.length > 0 && <p className="m-0 px-3 py-1.5 text-xs bg-amber-50 text-amber-800 font-semibold">{waiting.length} stock change{waiting.length > 1 ? 's' : ''} waiting for signal.</p>}
          {canReturn && summary?.taken_any && (
            <div className="flex gap-1 p-2" role="tablist">
              {[['load', 'Load'], ['return', 'Return leftovers']].map(([m, label]) => (
                <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
                  className={`flex-1 min-h-[40px] rounded-lg text-sm font-bold border cursor-pointer ${mode === m ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-slate-200 text-slate-600'}`}>{label}</button>
              ))}
            </div>
          )}

          {mode === 'load' ? (
            <>
              <ul className="m-0 p-0 list-none divide-y divide-slate-100">
                {rows.map(r => {
                  const img = productImage({ ...r, product_id: r.item_id });
                  const on = !!pick[r.item_id]?.on;
                  const done = !r.extra && r.taken >= r.planned;
                  return (
                    <li key={r.item_id} className="px-3 py-2">
                      <div className="flex items-center gap-3 min-h-[44px]">
                        <input type="checkbox" checked={on} disabled={!canCheckout} aria-label={`Load ${r.name}`}
                          onChange={() => remember({ ...pick, [r.item_id]: { on: !on, qty: qtyOf(r) } })} className="w-5 h-5 accent-emerald-600 shrink-0" />
                        {img ? <img src={img} alt="" className="w-10 h-10 rounded-lg object-cover bg-slate-100 shrink-0" loading="lazy" />
                          : <span className="w-10 h-10 rounded-lg bg-emerald-50 shrink-0" />}
                        <span className="flex-1 min-w-0">
                          <span className={`block text-[15px] ${done ? 'text-slate-400' : 'text-slate-900 font-semibold'}`}>{r.name}</span>
                          <span className="block text-xs text-slate-500">
                            {r.extra ? 'Extra, not in the plan' : `Plan × ${r.planned}`}
                            {r.taken > 0 && ` · taken ${r.taken}`}{r.returned > 0 && ` · back ${r.returned}`}
                            {typeof r.available_now === 'number' && ` · ${r.available_now} in stock`}
                          </span>
                        </span>
                        {on && <Stepper value={qtyOf(r)} label={r.name} onChange={n => remember({ ...pick, [r.item_id]: { on: true, qty: n } })} />}
                        {!on && done && <span className="text-xs font-bold text-emerald-700 shrink-0">✓ Taken</span>}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {canCheckout && (
                <div className="p-3 border-t border-slate-100 space-y-2">
                  {catalog ? (
                    <select defaultValue="" aria-label="Add an item not in the plan"
                      onChange={e => {
                        const it = catalog.find(c => String(c.id) === e.target.value);
                        if (it) { setExtras(x => [...x, { item_id: it.id, name: it.name, thumbnail: it.thumbnail || it.image_url, category: it.category }]); remember({ ...pick, [it.id]: { on: true, qty: 1 } }); }
                        e.target.value = '';
                      }}
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm bg-white">
                      <option value="">Pick an item not in the plan…</option>
                      {catalog.filter(c => !byId.has(c.id)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  ) : (
                    <button type="button" onClick={addExtra} className="w-full min-h-[40px] rounded-xl bg-white border border-dashed border-slate-300 text-sm font-bold text-slate-600 cursor-pointer">
                      + Something not in the plan (spare plants, soil…)
                    </button>
                  )}
                  <button type="button" onClick={checkout} disabled={!chosen.length || sending}
                    className="w-full min-h-[52px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-extrabold border-none cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-40">
                    {sending ? <Loader2 size={18} className="animate-spin" /> : <PackageCheck size={18} />}
                    {chosen.length ? `Confirm checkout · ${chosen.reduce((s, r) => s + qtyOf(r), 0)} items` : 'Tick what you load'}
                  </button>
                  <p className="m-0 text-xs text-slate-500 text-center">Stock goes down when you confirm. Bring back what you don’t plant.</p>
                </div>
              )}
            </>
          ) : (
            <>
              {!stillOut.length ? <p className="m-0 p-3 text-sm text-slate-500">Nothing is still out for this job.</p> : (
                <ul className="m-0 p-0 list-none divide-y divide-slate-100">
                  {stillOut.map(r => {
                    const v = back[r.item_id] || { qty: 0, lost: 0 };
                    const max = r.out - r.damaged;
                    const left = max - (v.qty || 0) - (v.lost || 0);
                    return (
                      <li key={r.item_id} className="px-3 py-2.5">
                        <p className="m-0 text-[15px] font-semibold text-slate-900">{r.name}</p>
                        <p className="m-0 text-xs text-slate-500 mb-1.5">{max} still out · plan {r.planned}{left > r.planned ? ` · ${left - r.planned} more than the plan unless returned` : ''}</p>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-600">
                          <span className="inline-flex items-center gap-2">Back <Stepper value={v.qty || 0} max={max - (v.lost || 0)} label={`${r.name} back to the yard`} onChange={n => setBack({ ...back, [r.item_id]: { ...v, qty: n } })} /></span>
                          <span className="inline-flex items-center gap-2">Lost / died <Stepper value={v.lost || 0} max={max - (v.qty || 0)} label={`${r.name} lost on site`} onChange={n => setBack({ ...back, [r.item_id]: { ...v, lost: n } })} /></span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              <div className="p-3 border-t border-slate-100">
                <button type="button" onClick={giveBack} disabled={!lines.length || sending}
                  className="w-full min-h-[52px] rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-base font-extrabold border-none cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-40">
                  {sending ? <Loader2 size={18} className="animate-spin" /> : <Undo2 size={18} />} Save leftovers
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
