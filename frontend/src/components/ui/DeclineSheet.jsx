import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { sendAction } from '../../crew/outbox';
import { DECLINE_REASONS } from '../../data/crewSchedule';

/*
 * "Can't take this job" for an assigned crew member (panel revision 3): POST bookings/:id/decline/.
 * They are taken off the job and the office is told (by push too when it is today or tomorrow). Queued in the
 * outbox with no signal (an Idempotency-Key makes a resend harmless). Once clocked in it's Report a problem instead.
 */
export default function DeclineSheet({ booking, toast, onDone, onClose }) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const needsNote = reason === 'other' && !note.trim();

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const send = async () => {
    setSending(true);
    try {
      const res = await sendAction({ label: `Decline job #${booking.id}`, path: `/bookings/${booking.id}/decline/`,
        body: { reason, note }, kind: 'decline', ref: { bookingId: booking.id } });
      toast(res.queued ? 'No signal: your answer is saved and will be sent when you have signal.'
        : 'You are off this job. The office has been told and will send someone else.');
      onDone?.();
      onClose();
    } catch (e) {
      toast(e.message || 'Could not send. Please try again.', 'error');
    }
    setSending(false);
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label="Can't take this job">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className="relative w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl p-4" style={{ paddingBottom: 'calc(16px + env(safe-area-inset-bottom))' }}>
        <div className="flex items-start justify-between mb-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 m-0">Can’t take this job?</h2>
            <p className="text-sm text-slate-500 m-0 mt-0.5">Booking #{booking.id} · {booking.customer_name || 'Customer'}. You will be taken off it.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-10 h-10 rounded-lg text-slate-400 hover:text-slate-800 bg-transparent border-none cursor-pointer flex items-center justify-center"><X size={20} /></button>
        </div>
        <div className="space-y-2">
          {DECLINE_REASONS.map(([key, label]) => (
            <label key={key} className={`flex items-center gap-3 px-3 min-h-[48px] rounded-xl border cursor-pointer text-[15px] font-semibold ${reason === key ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-slate-200 text-slate-700'}`}>
              <input type="radio" name="decline" value={key} checked={reason === key} onChange={() => setReason(key)} className="accent-amber-600 w-4 h-4" />
              {label}
            </label>
          ))}
        </div>
        <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} maxLength={300}
          placeholder={reason === 'other' ? 'Say why (required)' : 'Details for the office (optional)'}
          className="mt-3 w-full rounded-xl border border-slate-200 p-3 text-base focus:outline-none focus:ring-2 focus:ring-emerald-400/40" />
        <button type="button" onClick={send} disabled={!reason || needsNote || sending}
          className="mt-3 w-full min-h-[52px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-base font-bold border-none cursor-pointer disabled:opacity-40">
          {sending ? 'Sending…' : 'Decline this job'}
        </button>
      </div>
    </div>
  );
}
