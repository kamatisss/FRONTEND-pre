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
      <div className="ui-overlay" onClick={onClose} />
      <div className="ui-modal sm:max-w-md p-4 sm:p-5" style={{ paddingBottom: 'calc(16px + env(safe-area-inset-bottom))' }}>
        <div className="flex items-start justify-between mb-3">
          <div>
            <h2 className="ui-modal-title">Can’t take this job?</h2>
            <p className="ui-modal-text">Booking #{booking.id} · {booking.customer_name || 'Customer'}. You will be taken off it.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="ui-close"><X size={20} /></button>
        </div>
        <div className="space-y-2">
          {DECLINE_REASONS.map(([key, label]) => (
            <label key={key} className="ui-choice">
              <input type="radio" name="decline" value={key} checked={reason === key} onChange={() => setReason(key)} className="ui-check" />
              {label}
            </label>
          ))}
        </div>
        <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} maxLength={300}
          placeholder={reason === 'other' ? 'Say why (required)' : 'Details for the office (optional)'}
          aria-label="Details for the office" className="ui-textarea mt-3" />
        <button type="button" onClick={send} disabled={!reason || needsNote || sending}
          className="ui-btn ui-btn-primary ui-btn-lg ui-btn-block mt-3">
          {sending ? 'Sending…' : 'Decline this job'}
        </button>
      </div>
    </div>
  );
}
