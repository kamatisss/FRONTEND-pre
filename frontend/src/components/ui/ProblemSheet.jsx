import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { API_BASE_URL } from '../../config';
import { sendAction } from '../../crew/outbox';

/*
 * "What went wrong?" bottom sheet for the field crew: pick a reason, add an optional note, and the
 * office is told. Used for deliveries (orders/:id/report_problem) and jobs (bookings/:id/report_problem).
 */
export default function ProblemSheet({ title = 'What went wrong?', subtitle, reasons, url, toast, successMessage, onClose }) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const send = async () => {
    setSending(true);
    try {
      // Kept and sent later if there's no signal; the office sees when it really happened
      const res = await sendAction({ label: `Problem: ${reason}${subtitle ? ` (${subtitle})` : ''}`,
        path: url.replace(API_BASE_URL, ''), body: { reason, note }, kind: 'problem' });
      toast(res.queued ? 'No signal: your report is saved and will be sent when you have signal.' : (successMessage || 'The office has been told.'));
      onClose();
    } catch (e) {
      toast(e.message || 'Could not send the report.', 'error');
    }
    setSending(false);
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="ui-overlay" onClick={onClose} />
      <div className="ui-modal sm:max-w-md p-4 sm:p-5" style={{ paddingBottom: 'calc(16px + env(safe-area-inset-bottom))' }}>
        <div className="flex items-start justify-between mb-3">
          <div>
            <h2 className="ui-modal-title">{title}</h2>
            {subtitle && <p className="ui-modal-text">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="ui-close"><X size={20} /></button>
        </div>
        <div className="space-y-2">
          {reasons.map(p => (
            <label key={p} className="ui-choice">
              <input type="radio" name="problem" value={p} checked={reason === p} onChange={() => setReason(p)} className="ui-check" />
              {p}
            </label>
          ))}
        </div>
        <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} maxLength={500} placeholder="Details for the office (optional)"
          aria-label="Details for the office" className="ui-textarea mt-3" />
        <button type="button" onClick={send} disabled={!reason || sending}
          className="ui-btn ui-btn-danger ui-btn-lg ui-btn-block mt-3">
          {sending ? 'Sending…' : 'Tell the office'}
        </button>
      </div>
    </div>
  );
}
