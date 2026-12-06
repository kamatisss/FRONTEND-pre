import { useEffect } from 'react';
import { Share, PlusSquare, X, Smartphone } from 'lucide-react';

/* iPhone / iPad: Apple has no install button, so these two steps are the way (Safari only). */
export function IosInstallSteps() {
  const step = 'w-6 h-6 rounded-full bg-accent text-on-accent text-caption font-semibold flex items-center justify-center shrink-0';
  return (
    <ol className="m-0 pl-0 list-none flex flex-col gap-2.5 text-ui text-ink-2">
      <li className="flex items-center gap-2"><span className={step}>1</span>
        <span>In Safari, tap <Share size={16} className="inline -mt-0.5 text-info" aria-label="the Share button" /> <b>Share</b> (bottom of the screen).</span></li>
      <li className="flex items-center gap-2"><span className={step}>2</span>
        <span>Choose <PlusSquare size={16} className="inline -mt-0.5" aria-hidden="true" /> <b>Add to Home Screen</b>, then <b>Add</b>.</span></li>
      <li className="text-ui-sm text-ink-muted pl-8">Using Chrome on iPhone? Open this page in Safari first.</li>
    </ol>
  );
}

/* Bottom sheet (phones) / dialog (desktop) with the iPhone install steps. */
export default function InstallAppSheet({ onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label="Install Garden Studio">
      <div className="ui-overlay" onClick={onClose} />
      <div className="ui-modal sm:max-w-sm p-5" style={{ paddingBottom: 'calc(20px + env(safe-area-inset-bottom))' }}>
        <div className="flex items-start gap-3 mb-4">
          <span className="w-11 h-11 rounded-control bg-sunken text-accent flex items-center justify-center shrink-0"><Smartphone size={20} /></span>
          <div className="flex-1 min-w-0">
            <h2 className="ui-modal-title">Install Garden Studio</h2>
            <p className="ui-modal-text">Opens full-screen from your home screen, like an app.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="ui-close -mt-1 -mr-1">
            <X size={20} />
          </button>
        </div>
        <IosInstallSteps />
      </div>
    </div>
  );
}
