/*
 * A page header for the customer side: the page title (the app's one serif), a line of context,
 * and optional actions or content below. Same props as the old emerald banner; `eyebrow` is now a
 * quiet line above the title, and `decoration` sits behind the content.
 */
export default function PageHero({ icon, eyebrow, title, subtitle, decoration, children, style }) {
  return (
    <header className="relative" style={style}>
      {decoration && <div aria-hidden="true" className="absolute inset-0 pointer-events-none">{decoration}</div>}
      <div className="relative">
        {eyebrow && <p className="m-0 mb-2 text-ui-sm font-medium text-ink-muted">{eyebrow}</p>}
        <div className="flex items-center gap-3">
          {icon && <span aria-hidden="true" className="w-11 h-11 rounded-card bg-sunken text-accent flex items-center justify-center shrink-0">{icon}</span>}
          <div className="min-w-0">
            <h1 className="ui-page-title">{title}</h1>
            {subtitle && <p className="ui-page-sub">{subtitle}</p>}
          </div>
        </div>
        {children && <div className="mt-6">{children}</div>}
      </div>
    </header>
  );
}
