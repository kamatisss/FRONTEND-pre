import { SiteHeader } from './SiteChrome';

/*
 * The frame for sign in, create account and password reset: the public site's header, the form on
 * sand, and (from tablets up) a forest panel saying what an account keeps. No photo: we don't have a
 * real Quezon garden shot for it yet, and a stock villa would promise the wrong thing.
 *
 *   <AuthShell title="Welcome back" intro="…" aside={{ title, items }}>…form…</AuthShell>
 */
const CSS = `
  .au { min-height: calc(100dvh - var(--site-nav-h, 64px)); display: grid; grid-template-columns: minmax(0, 1fr);
    background: var(--color-canvas); font-family: var(--font-ui); color: var(--color-ink); }
  .au-main { display: flex; justify-content: center; padding: clamp(28px, 6vw, 72px) 20px 56px; }
  .au-form { width: 100%; max-width: 420px; }
  .au-title { margin: 0; font-family: var(--font-display); font-weight: 400; font-size: clamp(30px, 4vw, 38px); line-height: 1.1;
    letter-spacing: -0.015em; color: var(--color-forest); font-variation-settings: 'opsz' 72, 'SOFT' 30; text-wrap: balance; }
  .au-intro { margin: 10px 0 28px; font-size: var(--text-body); line-height: 1.55; color: var(--color-ink-muted); max-width: 44ch; }
  .au-form .ui-field { margin-bottom: 18px; }
  .au-pw { position: relative; }
  .au-pw .ui-input { padding-right: 48px; }
  .au-eye { position: absolute; right: 2px; top: 50%; transform: translateY(-50%); width: 44px; height: 40px; display: flex;
    align-items: center; justify-content: center; border: none; background: none; color: var(--color-ink-muted); cursor: pointer;
    border-radius: var(--radius-control); }
  .au-eye:focus-visible { outline: 2px solid var(--color-focus); outline-offset: -2px; }
  @media (hover: hover) and (pointer: fine) { .au-eye:hover { color: var(--color-ink); } }
  .au-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin: -2px 0 22px; }
  .au-check { display: flex; align-items: flex-start; gap: 10px; font-size: var(--text-ui); line-height: 1.5; color: var(--color-ink-2); cursor: pointer; }
  .au-check .ui-check { margin-top: 2px; }
  .au-link { color: var(--color-forest); font-weight: 600; text-decoration: underline; text-decoration-color: var(--color-line-input);
    text-underline-offset: 3px; transition: text-decoration-color var(--duration-ui) ease; border-radius: 2px; }
  @media (hover: hover) and (pointer: fine) { .au-link:hover { text-decoration-color: var(--color-forest); } }
  .au-link:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
  .au-alt { margin: 28px 0 0; padding-top: 20px; border-top: 1px solid var(--color-line); font-size: var(--text-ui); color: var(--color-ink-muted); }
  .au-note { margin: 16px 0 0; font-size: var(--text-ui-sm); line-height: 1.5; color: var(--color-ink-muted); }
  .au-form .ui-notice { margin-bottom: 20px; align-items: flex-start; }
  .au-form .ui-notice svg { flex-shrink: 0; margin-top: 2px; }
  .au-names { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  @media (max-width: 379px) { .au-names { grid-template-columns: 1fr; gap: 0; } }

  .au-aside { display: none; }
  @media (min-width: 900px) {
    .au { grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr); }
    .au-main { align-items: center; padding: 56px 40px 72px; }
    .au-aside { display: flex; flex-direction: column; justify-content: flex-end; gap: 28px; padding: 56px clamp(40px, 5vw, 72px) 64px;
      background: var(--color-forest-deep); color: var(--color-sand); }
    .au-aside h2 { margin: 0; font-family: var(--font-display); font-weight: 350; font-size: clamp(28px, 2.8vw, 38px); line-height: 1.15;
      letter-spacing: -0.015em; font-variation-settings: 'opsz' 96, 'SOFT' 50; max-width: 16ch; color: var(--color-sand); }
    .au-aside ul { list-style: none; margin: 0; padding: 24px 0 0; border-top: 1px solid rgba(245,239,227,0.18); display: grid; gap: 14px; }
    .au-aside li { display: grid; grid-template-columns: 8px 1fr; gap: 14px; align-items: baseline; font-size: var(--text-body); line-height: 1.5;
      color: rgba(245,239,227,0.86); max-width: 40ch; }
    .au-aside li::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--color-sage); transform: translateY(-1px); }
  }
`;

const DEFAULT_ASIDE = {
  title: 'Your garden, from first sketch to the last plant in the ground.',
  items: [
    'Your saved 3D designs, ready to reopen and change',
    'Bookings, and each step of the work our crew does',
    'Shop orders, payments and receipts in one place',
  ],
};

export default function AuthShell({ title, intro, aside = DEFAULT_ASIDE, children }) {
  return (
    <>
      <SiteHeader />
      <style>{CSS}</style>
      <div className="au">
        <main className="au-main">
          <div className="au-form">
            <h1 className="au-title">{title}</h1>
            {intro && <p className="au-intro">{intro}</p>}
            {children}
          </div>
        </main>
        <aside className="au-aside" aria-label="What an account is for">
          <h2>{aside.title}</h2>
          <ul>{aside.items.map(t => <li key={t}>{t}</li>)}</ul>
        </aside>
      </div>
    </>
  );
}
