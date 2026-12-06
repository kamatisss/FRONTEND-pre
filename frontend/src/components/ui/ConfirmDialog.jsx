import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';
import useDialog from './useDialog';

/*
 * "Are you sure?" for actions that matter. The friction matches the risk:
 *   • plain confirm                     <ConfirmDialog title … onConfirm={() => …} />
 *   • with an optional reason           reason={{ label: 'Reason (optional)', placeholder: 'e.g. Resigned' }}
 *   • type-to-confirm (highest risk)    requireText="maria"   → the button stays off until it's typed exactly
 * onConfirm({ reason }) may return a promise; the dialog shows "busy" until it settles and the caller closes it.
 * The confirm button names the action ("Deactivate Maria", never "OK"); Cancel comes first, so a stray Enter
 * or Space on open does nothing harmful. Escape and the backdrop cancel (not while busy).
 */
export default function ConfirmDialog({
  open, title, children, confirmLabel, cancelLabel = 'Cancel', tone = 'danger', busy = false, confirmDisabled = false,
  reason = null, requireText = '', onConfirm, onCancel,
}) {
  const [why, setWhy] = useState('');
  const [typed, setTyped] = useState('');
  const ref = useDialog(open, onCancel, { busy });
  const titleId = useId();
  const typeId = useId();
  const reasonId = useId();

  // The reason / typed text live as long as the dialog: render it only while needed ({x && <ConfirmDialog open …/>})
  // or give it a new key per use, so each confirm starts empty
  if (!open) return null;

  // confirmDisabled: the caller's own required fields (in children) aren't filled in yet
  const blocked = busy || confirmDisabled || (requireText && typed.trim() !== requireText);
  const btn = tone === 'danger' ? 'ui-btn-danger' : 'ui-btn-primary';

  return createPortal(
    <div className="fixed inset-0 z-[1100] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="ui-overlay" onClick={() => !busy && onCancel()} />
      <div ref={ref} role="alertdialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        className="ui-modal sm:max-w-md p-5 sm:p-6"
        style={{ paddingBottom: 'calc(20px + env(safe-area-inset-bottom))' }}>
        <h2 id={titleId} className="ui-modal-title">{title}</h2>
        <div className="mt-3 text-body leading-relaxed text-ink-muted">{children}</div>

        {reason && (
          <div className="mt-4">
            <label htmlFor={reasonId} className="ui-label">{reason.label}</label>
            <input id={reasonId} type="text" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={200}
              placeholder={reason.placeholder} disabled={busy} className="ui-input" />
          </div>
        )}

        {requireText && (
          <div className="mt-4">
            <label htmlFor={typeId} className="ui-label">
              Type <b className="font-mono text-ink select-all">{requireText}</b> to confirm
            </label>
            <input id={typeId} type="text" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={busy}
              autoComplete="off" autoCapitalize="off" spellCheck={false} className="ui-input font-mono" />
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={busy} className="ui-btn ui-btn-secondary">
            {cancelLabel}
          </button>
          {/* No confirmLabel: an information-only dialog (e.g. "this can't be deleted, because…"), Close alone */}
          {confirmLabel && (
            <button type="button" disabled={blocked} onClick={() => onConfirm({ reason: why.trim() })}
              className={`ui-btn ${btn}`}>
              {busy && <Loader2 size={16} className="animate-spin" />}
              {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
