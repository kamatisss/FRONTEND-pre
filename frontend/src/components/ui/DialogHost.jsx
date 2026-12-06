import { useEffect, useState } from 'react';
import ConfirmDialog from './ConfirmDialog';
import { useToast } from './Toast';
import { registerDialogHost } from './dialogs';

// Renders ask() as the app's ConfirmDialog and notify() as a toast. See dialogs.js.
export default function DialogHost() {
  const [cur, setCur] = useState(null);
  const toast = useToast();

  useEffect(() => registerDialogHost(
    (o) => setCur(prev => { prev?.resolve(false); return { ...o, key: Date.now() }; }),
    toast,
  ), [toast]);

  if (!cur) return null;
  const close = (answer) => { cur.resolve(answer); setCur(null); };
  return (
    <ConfirmDialog key={cur.key} open title={cur.title} tone={cur.tone || 'danger'}
      confirmLabel={cur.confirmLabel || 'Continue'} cancelLabel={cur.cancelLabel || 'Cancel'}
      onConfirm={() => close(true)} onCancel={() => close(false)}>
      {cur.text && <span style={{ whiteSpace: 'pre-line' }}>{cur.text}</span>}
    </ConfirmDialog>
  );
}
