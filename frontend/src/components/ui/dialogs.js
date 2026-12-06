/*
 * In-app replacements for window.confirm / window.alert, callable from any handler:
 *
 *   if (!(await ask({ title: 'Delete this photo?', text: '…', confirmLabel: 'Delete photo' }))) return;
 *   notify('Could not open the design. Try again.', 'error');   // type: error | warning | success | info
 *
 * <DialogHost /> (mounted once in App, inside ToastProvider) renders them. Until it is mounted, both
 * fall back to the browser's own dialog, so a confirm can never be skipped.
 * tone: 'danger' (default, red confirm) for destructive actions, 'primary' for the rest.
 */
let showAsk = null;
let showToast = null;

export function registerDialogHost(askFn, toastFn) {
  showAsk = askFn; showToast = toastFn;
  return () => { showAsk = null; showToast = null; };
}

export function ask(opts) {
  const o = typeof opts === 'string' ? { title: opts } : opts;
  if (!showAsk) return Promise.resolve(window.confirm(o.text ? `${o.title}\n\n${o.text}` : o.title));
  return new Promise((resolve) => showAsk({ ...o, resolve }));
}

export function notify(message, type = 'error') {
  if (!showToast) { window.alert(message); return; }
  showToast({ message, type, duration: type === 'error' ? 6000 : 4000 });
}
