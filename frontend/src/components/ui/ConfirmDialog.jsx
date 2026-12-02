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
  const btn = tone === 'danger'
    ? 'bg-red-600 hover:bg-red-700 focus-visible:ring-red-300'
    : 'bg-emerald-600 hover:bg-emerald-700 focus-visible:ring-emerald-300';

  return createPortal(
    <div className="fixed inset-0 z-[1100] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-slate-900/50" onClick={() => !busy && onCancel()} />
      <div ref={ref} role="alertdialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        className="relative w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 outline-none max-h-[90vh] overflow-y-auto"
        style={{ paddingBottom: 'calc(20px + env(safe-area-inset-bottom))' }}>
        <h2 id={titleId} className="text-lg font-extrabold text-slate-900 m-0">{title}</h2>
        <div className="mt-3 text-[14.5px] leading-relaxed text-slate-600">{children}</div>

        {reason && (
          <div className="mt-4">
            <label htmlFor={reasonId} className="block text-[13px] font-bold text-slate-600 mb-1.5">{reason.label}</label>
            <input id={reasonId} type="text" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={200}
              placeholder={reason.placeholder} disabled={busy}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-emerald-400/40" />
          </div>
        )}

        {requireText && (
          <div className="mt-4">
            <label htmlFor={typeId} className="block text-[13px] font-bold text-slate-600 mb-1.5">
              Type <b className="font-mono text-slate-900 select-all">{requireText}</b> to confirm
            </label>
            <input id={typeId} type="text" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={busy}
              autoComplete="off" autoCapitalize="off" spellCheck={false}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base font-mono focus:outline-none focus:ring-2 focus:ring-emerald-400/40" />
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={busy}
            className="min-h-[44px] px-5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold text-sm cursor-pointer hover:bg-slate-50 disabled:opacity-50">
            {cancelLabel}
          </button>
          {/* No confirmLabel: an information-only dialog (e.g. "this can't be deleted, because…"), Close alone */}
          {confirmLabel && (
            <button type="button" disabled={blocked} onClick={() => onConfirm({ reason: why.trim() })}
              className={`min-h-[44px] px-5 rounded-lg border-none text-white font-bold text-sm cursor-pointer inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-4 disabled:opacity-40 disabled:cursor-not-allowed ${btn}`}>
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
