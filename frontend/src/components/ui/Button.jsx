/*
 * Shared button: the .ui-btn styles in index.css. primary = solid forest (the main action),
 * secondary = outlined on paper, ghost = text only. Same props as before; className adds to the classes.
 */
const VARIANT = { primary: 'ui-btn-primary', secondary: 'ui-btn-secondary', ghost: 'ui-btn-ghost' };
const SIZE = { sm: 'ui-btn-sm', md: '', lg: 'ui-btn-lg' };

export default function Button({ variant = 'primary', size = 'md', block = false, className = '', type = 'button', children, ...props }) {
  const cls = ['ui-btn', VARIANT[variant] || VARIANT.primary, SIZE[size] || '', block ? 'ui-btn-block' : '', className]
    .filter(Boolean).join(' ');
  return <button type={type} className={cls} {...props}>{children}</button>;
}
