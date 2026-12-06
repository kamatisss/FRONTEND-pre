// Final design approval (backend design_review.py), one piece per person:
//   OfficeDesignApproval   — booking drawer: adjust in the Studio, send to the customer, record in-person approval
//   CustomerDesignApproval — My Bookings: see the final design in 3D, approve it or ask for changes
//   CrewDesignStatus       — crew job card: is the design they open the final one?
import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Layers, Loader, MessageSquare, PenLine, Send, UserCheck, X } from 'lucide-react';
import { designReviewStep } from '../services/api';
import { useToast } from './ui/Toast';
import { toCanvasPlants, peso } from '../data/projectHub';
import {
  TONE_CLASSES, crewReviewText, customerReviewText, fmtReviewDate, officeReviewText,
} from '../data/designApproval';

const ThreeGardenCanvas = lazy(() => import('./ThreeGardenCanvas'));

const BTN = 'inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded-control text-xs font-bold border cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed';
const PRIMARY = `${BTN} bg-accent hover:bg-accent-hover text-white border-transparent`;
const SECONDARY = `${BTN} bg-surface hover:bg-canvas text-ink-2 border-line`;

function StatusBox({ text, children }) {
  if (!text) return null;
  return (
    <div className={`rounded-card border p-3 ${TONE_CLASSES[text.tone]}`}>
      <p className="m-0 text-sm font-bold">{text.label}</p>
      <p className="m-0 mt-0.5 text-xs leading-relaxed opacity-90">{text.help}</p>
      {children}
    </div>
  );
}

function NoteForm({ label, placeholder, required, busy, submitLabel, Icon, onSubmit, onCancel }) {
  const [note, setNote] = useState('');
  return (
    <form className="mt-2 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); onSubmit(note.trim()); }}>
      <label className="text-xs font-bold text-ink-muted">
        {label}
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000}
          placeholder={placeholder} required={required}
          className="mt-1 block w-full rounded-control border border-line p-2 text-sm font-normal text-ink focus:outline-none focus:ring-2 focus:ring-focus" />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={PRIMARY} disabled={busy || (required && !note.trim())}>
          {busy ? <Loader size={14} className="animate-spin" /> : <Icon size={14} />} {submitLabel}
        </button>
        <button type="button" className={SECONDARY} onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  );
}

function StepsList({ steps }) {
  if (!steps?.length) return null;
  return (
    <details className="mt-2 text-xs text-ink-muted">
      <summary className="cursor-pointer font-bold text-ink-muted">History ({steps.length})</summary>
      <ol className="m-0 mt-1.5 pl-4 flex flex-col gap-1">
        {steps.map((s) => (
          <li key={s.id}>
            <span className="font-semibold text-ink-2">{s.label}</span> · version {s.revision} · {fmtReviewDate(s.at)}
            {s.by && ` · ${s.by}`}
            {s.note && <span className="block text-ink-muted">“{s.note}”</span>}
          </li>
        ))}
      </ol>
    </details>
  );
}

/* ─── Office: booking drawer ─────────────────────────────────────────────── */
export function OfficeDesignApproval({ booking, onChanged }) {
  const toast = useToast();
  const [form, setForm] = useState(null);        // 'send' | 'approved_in_person'
  const [busy, setBusy] = useState(false);
  const review = booking?.design_review;
  const text = officeReviewText(review);
  if (!booking?.design_details || !text) return null;
  const open = !['Finished', 'Cancelled'].includes(booking.status);
  const lastChanges = review.state === 'changes' ? review.steps?.find(s => s.kind === 'changes') : null;

  const run = async (step, note) => {
    setBusy(true);
    try {
      const updated = await designReviewStep(booking.id, step, { note });
      toast({ type: 'success', title: step === 'send' ? 'Sent to the customer' : 'Approval recorded',
        message: step === 'send' ? 'They were notified to review and approve the design.' : 'The crew will see this design as final.' });
      setForm(null);
      onChanged?.(updated);
    } catch (e) {
      toast({ type: 'error', title: "Couldn't update the design approval", message: e.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3">
      <StatusBox text={text}>
        {lastChanges && <p className="m-0 mt-2 text-xs text-ink bg-surface/70 rounded-control p-2">“{lastChanges.note}”</p>}
      </StatusBox>
      {open && !form && (
        <div className="mt-2 flex flex-wrap gap-2">
          <Link to={`/studio?design_id=${booking.design_details.id}`} className={`${SECONDARY} no-underline`}>
            <PenLine size={14} /> Adjust in Studio
          </Link>
          {review.state !== 'sent' && review.state !== 'approved' && (
            <button type="button" className={PRIMARY} onClick={() => setForm('send')}><Send size={14} /> Send to customer</button>
          )}
          {review.state !== 'approved' && (
            <button type="button" className={SECONDARY} onClick={() => setForm('approved_in_person')}>
              <UserCheck size={14} /> Approved in person
            </button>
          )}
        </div>
      )}
      {form === 'send' && (
        <NoteForm label="What changed after the site visit? (the customer sees this)" Icon={Send} submitLabel="Send for approval"
          placeholder="e.g. Moved the palm 1 m from the wall: there's a water pipe there." busy={busy}
          onSubmit={(note) => run('send', note)} onCancel={() => setForm(null)} />
      )}
      {form === 'approved_in_person' && (
        <NoteForm label="How did the customer approve it?" required Icon={UserCheck} submitLabel="Record approval"
          placeholder="e.g. Signed the printed plan at the site visit, Nov 12." busy={busy}
          onSubmit={(note) => run('approved_in_person', note)} onCancel={() => setForm(null)} />
      )}
      <StepsList steps={review.steps} />
    </div>
  );
}

/* ─── Customer: My Bookings ──────────────────────────────────────────────── */
export function CustomerDesignApproval({ booking, initiallyOpen = false, onChanged }) {
  const [open, setOpen] = useState(initiallyOpen);
  const review = booking?.design_review;
  const text = customerReviewText(review);
  if (!booking?.design_details || !text) return null;
  const canView = ['sent', 'approved'].includes(review.state);
  return (
    <div className="mt-4">
      <StatusBox text={text}>
        {canView && (
          <button type="button" onClick={() => setOpen(true)} className={`${review.state === 'sent' ? PRIMARY : SECONDARY} mt-2`}>
            <Layers size={14} /> {review.state === 'sent' ? 'Review final design' : 'View final design'}
          </button>
        )}
      </StatusBox>
      {open && canView && <CustomerReviewModal booking={booking} onClose={() => setOpen(false)} onChanged={onChanged} />}
    </div>
  );
}

function CustomerReviewModal({ booking, onClose, onChanged }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const design = booking.design_details;
  const review = booking.design_review;
  const dims = design.dimensions || {};
  const waiting = review.state === 'sent';
  const rows = (design.plant_breakdown || []).filter(r => r && r.quantity > 0);
  const canAskChanges = ['Pending', 'Preparing'].includes(booking.status);

  const run = async (step, opts) => {
    setBusy(true);
    try {
      const updated = await designReviewStep(booking.id, step, opts);
      toast({ type: 'success', title: step === 'approve' ? 'Design approved' : 'Sent to our designer',
        message: step === 'approve' ? 'Our crew will build this design.' : "We'll update the design and send it back to you." });
      onChanged?.(updated);
      onClose();
    } catch (e) {
      toast({ type: 'error', title: "Couldn't send your answer", message: e.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center sm:p-4" style={{ background: 'rgba(30,26,22,0.72)' }}
      onClick={onClose} role="dialog" aria-modal="true" aria-label="Final garden design">
      <div className="bg-surface w-full sm:max-w-3xl max-h-[95vh] overflow-y-auto rounded-t-card sm:rounded-card shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-line">
          <div className="min-w-0">
            <p className="m-0 font-bold text-ink truncate">{design.name || 'Your garden design'}</p>
            <p className="m-0 text-xs text-ink-muted">Final design · version {design.revision}{dims.width ? ` · ${dims.width} m × ${dims.length} m` : ''}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close"
            className="w-10 h-10 rounded-control text-ink-muted hover:bg-sunken bg-transparent border-none cursor-pointer flex items-center justify-center shrink-0">
            <X size={20} />
          </button>
        </div>
        {review.sent_note && (
          <div className="mx-4 mt-3 rounded-card bg-sage-wash border border-sage-tint p-3 text-sm text-forest-deep">
            <span className="block text-caption font-bold text-accent mb-0.5">What we changed</span>
            {review.sent_note}
          </div>
        )}
        <div className="mt-3" style={{ height: 'min(55vh, 420px)' }}>
          <Suspense fallback={<div className="h-full flex items-center justify-center text-ink-subtle text-sm"><Loader size={18} className="animate-spin mr-2" /> Loading 3D view…</div>}>
            <ThreeGardenCanvas
              plants={toCanvasPlants(design.placed_items, dims.width || 10, dims.length || 15)}
              lotWidth={dims.width || 10}
              lotLength={dims.length || 15}
              gardenPlan={dims.gardenPlan}
              survey={dims.siteSurvey}
              groundcover={dims.groundcover}
              readOnly
            />
          </Suspense>
        </div>
        <div className="p-4 flex flex-col gap-3">
          {rows.length > 0 && (
            <details>
              <summary className="cursor-pointer text-sm font-bold text-ink-2">What's in it ({rows.reduce((n, r) => n + r.quantity, 0)} items)</summary>
              <ul className="m-0 mt-2 pl-0 list-none grid gap-1 text-sm text-ink-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(220px, 100%), 1fr))' }}>
                {rows.map(r => <li key={r.plant_id}>{r.quantity} × {r.name}</li>)}
              </ul>
            </details>
          )}
          {design.total_cost > 0 && <p className="m-0 text-xs text-ink-muted">Design estimate {peso(design.total_cost)}. Your project price is on your booking.</p>}
          {waiting && !asking && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={PRIMARY} disabled={busy}
                onClick={() => run('approve', { revision: design.revision })}>
                {busy ? <Loader size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Approve this design
              </button>
              {canAskChanges && (
                <button type="button" className={SECONDARY} disabled={busy} onClick={() => setAsking(true)}>
                  <MessageSquare size={14} /> Ask for changes
                </button>
              )}
            </div>
          )}
          {waiting && asking && (
            <NoteForm label="What would you like changed?" required Icon={Send} submitLabel="Send to our designer" busy={busy}
              placeholder="e.g. Could we keep two palms by the gate?"
              onSubmit={(note) => run('changes', { note })} onCancel={() => setAsking(false)} />
          )}
          {!waiting && (
            <p className="m-0 text-sm text-accent font-semibold flex items-center gap-1.5">
              <CheckCircle2 size={16} /> You approved this design on {fmtReviewDate(review.approved_at)}.
              {canAskChanges && (
                <button type="button" className="ml-1 text-xs font-bold text-ink-muted underline bg-transparent border-none cursor-pointer p-0"
                  onClick={() => setAsking(true)}>Need a change?</button>
              )}
            </p>
          )}
          {!waiting && asking && (
            <NoteForm label="What would you like changed?" required Icon={Send} submitLabel="Send to our designer" busy={busy}
              placeholder="Tell us what to change. We'll send you an updated design to approve."
              onSubmit={(note) => run('changes', { note })} onCancel={() => setAsking(false)} />
          )}
        </div>
      </div>
    </div>
  );
}

/* ─── Crew: job card ─────────────────────────────────────────────────────── */
export function CrewDesignStatus({ review }) {
  const text = crewReviewText(review);
  if (!text) return null;
  return (
    <p className={`m-0 mt-2 rounded-control border px-2.5 py-1.5 text-xs ${TONE_CLASSES[text.tone]}`}>
      <span className="font-bold">{text.label}.</span> {text.help}
    </p>
  );
}
