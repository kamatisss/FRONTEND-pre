import React from 'react';
import { BellRing, RefreshCw } from 'lucide-react';

/* "3 new orders arrived · Show them" — or, when other staff changed this queue, a quiet
   "This list was updated" — without reloading rows under the user's mouse. */
export default function LiveBanner({ fresh, stale, noun, onShow }) {
  if (!fresh && !stale) return null;
  const text = fresh
    ? `${fresh} new ${noun}${fresh > 1 ? 's' : ''} arrived`
    : 'This list was updated by someone else';
  return (
    <div role="status" className="flex items-center gap-3 px-3 md:px-4 py-2 bg-accent-subtle border-b border-line">
      {fresh ? <BellRing size={16} className="text-accent shrink-0" /> : <RefreshCw size={15} className="text-accent shrink-0" />}
      <span className="text-ui font-semibold text-ink flex-1">{text}</span>
      <button type="button" onClick={onShow} className="ui-btn ui-btn-primary ui-btn-sm">
        {fresh ? 'Show them' : 'Refresh'}
      </button>
    </div>
  );
}
