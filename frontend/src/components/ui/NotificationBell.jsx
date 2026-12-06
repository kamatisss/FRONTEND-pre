import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell, X, ShoppingBag, CalendarCheck, HardHat, Truck, Wallet, AlertTriangle, Star, Image as ImageIcon, CheckCheck,
  Palette, Info, Package,
} from 'lucide-react';
import api from '../../services/api';

/*
 * The one notification bell for every signed-in role (customer, crew, office, admin), in TopNavbar.
 * It checks the unread count every 45 s while the tab is visible (and on returning to it), loads
 * the list when opened, and tapping a notification marks it read and opens what it is about.
 */

const POLL_MS = 45000;

// First match wins. The warning triangle is for problems only, never for good news such as
// "our crew is on the way" (it used to be the fallback for every kind not listed here).
// The icon says what kind of update it is; colour is kept for things that need attention
// (a problem, low stock), so the list isn't a rainbow.
const WARN = ['var(--color-warning)', 'var(--color-warning-bg)'];
const PLAIN = ['var(--color-ink-2)', 'var(--color-sunken)'];
const KIND_ICON = [
  [/problem|late_payment/, AlertTriangle, ...WARN],
  [/^stock/, Package, ...WARN],   // low on stock / sold out
  [/^rider|^delivery|order_on_the_way/, Truck, ...PLAIN],
  [/^order/, ShoppingBag, ...PLAIN],
  [/^job|^crew/, HardHat, ...PLAIN],
  [/^booking/, CalendarCheck, ...PLAIN],
  [/payment|^cash/, Wallet, ...PLAIN],
  [/^design/, Palette, ...PLAIN],
  [/review/, Star, ...PLAIN],
  [/portfolio/, ImageIcon, ...PLAIN],
];
const iconFor = (kind) => KIND_ICON.find(([re]) => re.test(kind || '')) || [null, Info, ...PLAIN];

function ago(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
}

export default function NotificationBell() {
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(null);    // { results, has_more, page }
  const [loading, setLoading] = useState(false);
  const boxRef = useRef(null);

  const refreshCount = useCallback(() => {
    api.get('/notifications/unread_count/').then(r => setUnread(r.data.unread)).catch(() => {});
  }, []);

  // Poll only while the page is visible; catch up as soon as the visitor comes back to the tab
  useEffect(() => {
    refreshCount();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') refreshCount(); }, POLL_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') refreshCount(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [refreshCount]);

  const load = useCallback((page = 1) => {
    setLoading(true);
    api.get('/notifications/', { params: { page } })
      .then(r => {
        setUnread(r.data.unread);
        setList(prev => ({
          results: page === 1 ? r.data.results : [...(prev?.results || []), ...r.data.results],
          has_more: r.data.has_more, page,
        }));
      })
      .catch(() => setList(prev => prev || { results: [], has_more: false, page: 1, error: true }))
      .finally(() => setLoading(false));
  }, []);

  const toggle = () => {
    if (!open) load(1);
    setOpen(o => !o);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const markRead = (n) => {
    if (n.is_read) return;
    setList(l => l && { ...l, results: l.results.map(x => (x.id === n.id ? { ...x, is_read: true } : x)) });
    setUnread(u => Math.max(0, u - 1));
    api.patch(`/notifications/${n.id}/mark_read/`).catch(() => {});
  };

  const openItem = (n) => {
    markRead(n);
    if (n.link) {
      setOpen(false);
      navigate(n.link);
    }
  };

  const markAll = () => {
    setList(l => l && { ...l, results: l.results.map(x => ({ ...x, is_read: true })) });
    setUnread(0);
    api.post('/notifications/mark_all_read/').catch(() => {});
  };

  return (
    <div ref={boxRef} className="nb">
      <style>{`
        .nb { position: relative; font-family: var(--font-ui); }
        .nb-btn { position: relative; width: 40px; height: 40px; border-radius: var(--radius-control); border: 1px solid var(--color-line-2); background: var(--color-surface);
          display: flex; align-items: center; justify-content: center; cursor: pointer; color: var(--color-ink-2);
          transition: background-color var(--duration-ui) ease, border-color var(--duration-ui) ease; }
        .nb-btn[aria-expanded="true"] { background: var(--color-sunken); border-color: var(--color-line-input); color: var(--color-ink); }
        @media (hover: hover) and (pointer: fine) { .nb-btn:hover { background: var(--color-sunken); color: var(--color-ink); } }
        .nb-btn:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
        .nb-badge { position: absolute; top: -5px; right: -5px; min-width: 19px; height: 19px; padding: 0 5px; border-radius: 99px;
          background: var(--color-clay); color: #fff; font-size: 11px; font-weight: 700; display: flex; align-items: center; justify-content: center;
          border: 2px solid var(--color-surface); line-height: 1; }
        .nb-panel { position: absolute; right: 0; top: calc(100% + 8px); width: 380px; max-height: min(560px, calc(100vh - 90px));
          background: var(--color-surface); border: 1px solid var(--color-line); border-radius: var(--radius-panel); box-shadow: var(--shadow-float);
          display: flex; flex-direction: column; overflow: hidden; z-index: 120; transform-origin: top right;
          animation: nb-in var(--duration-ui) var(--ease-ui); }
        @keyframes nb-in { from { opacity: 0; transform: scale(0.97) translateY(-4px); } }
        .nb-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 12px 10px 16px; border-bottom: 1px solid var(--color-line); }
        .nb-head h3 { margin: 0; font-size: var(--text-body); font-weight: 600; color: var(--color-ink); }
        .nb-head-actions { display: flex; align-items: center; gap: 4px; }
        .nb-link-btn { display: inline-flex; align-items: center; gap: 5px; min-height: 36px; padding: 0 10px; border-radius: var(--radius-control); border: none;
          background: none; color: var(--color-ink-2); font-size: var(--text-ui-sm); font-weight: 600; cursor: pointer; }
        .nb-close { width: 36px; height: 36px; border-radius: var(--radius-control); border: none; background: none; color: var(--color-ink-muted); cursor: pointer;
          display: flex; align-items: center; justify-content: center; }
        @media (hover: hover) and (pointer: fine) {
          .nb-link-btn:hover, .nb-close:hover { background: var(--color-sunken); color: var(--color-ink); }
          .nb-item:hover { background: var(--color-sand); }
          .nb-item.unread:hover { background: var(--color-sage-tint); }
        }
        .nb-link-btn:focus-visible, .nb-close:focus-visible, .nb-more:focus-visible { outline: 2px solid var(--color-focus); outline-offset: -2px; }
        .nb-list { overflow-y: auto; overscroll-behavior: contain; }
        .nb-item { display: flex; gap: 12px; width: 100%; padding: 12px 16px; border: none; border-bottom: 1px solid var(--color-line); background: var(--color-surface);
          text-align: left; cursor: pointer; font: inherit; }
        .nb-item:focus-visible { outline: 2px solid var(--color-focus); outline-offset: -2px; }
        .nb-item.unread { background: var(--color-accent-subtle); }
        .nb-ico { width: 34px; height: 34px; border-radius: var(--radius-control); flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
        .nb-msg { margin: 0; font-size: var(--text-ui); line-height: 1.45; color: var(--color-ink-2); }
        .nb-item.unread .nb-msg { color: var(--color-ink); font-weight: 600; }
        .nb-time { margin: 3px 0 0; font-size: var(--text-caption); color: var(--color-ink-subtle); font-weight: 500; }
        .nb-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--color-accent); flex-shrink: 0; margin-top: 6px; }
        .nb-empty { padding: 36px 20px; text-align: center; color: var(--color-ink-muted); font-size: var(--text-ui); }
        .nb-more { width: 100%; min-height: 44px; border: none; background: var(--color-sand); color: var(--color-ink); font-weight: 600; font-size: var(--text-ui); cursor: pointer; }
        @media (max-width: 640px) {
          /* Phones: a full-width panel under the navbar */
          .nb-panel { position: fixed; left: 8px; right: 8px; top: 64px; width: auto; max-height: calc(100vh - 80px); }
        }
        @media (prefers-reduced-motion: reduce) { .nb-panel { animation: none; } }
      `}</style>

      <button type="button" className="nb-btn" onClick={toggle} aria-expanded={open} aria-haspopup="dialog"
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
        <Bell size={18} />
        {unread > 0 && <span className="nb-badge" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
      </button>

      {open && (
        <div className="nb-panel" role="dialog" aria-label="Notifications">
          <div className="nb-head">
            <h3>Notifications</h3>
            <div className="nb-head-actions">
              {unread > 0 && <button type="button" className="nb-link-btn" onClick={markAll}><CheckCheck size={15} /> Mark all read</button>}
              <button type="button" className="nb-close" onClick={() => setOpen(false)} aria-label="Close"><X size={16} /></button>
            </div>
          </div>
          <div className="nb-list">
            {!list ? (
              <p className="nb-empty">Loading…</p>
            ) : list.error && !list.results.length ? (
              <p className="nb-empty">Could not load notifications. Try again in a moment.</p>
            ) : !list.results.length ? (
              <p className="nb-empty">You're all caught up.<br />New orders, jobs and updates will show up here.</p>
            ) : (
              <>
                {list.results.map(n => {
                  const [, Icon, color, bg] = iconFor(n.kind);
                  return (
                    <button key={n.id} type="button" className={`nb-item ${n.is_read ? '' : 'unread'}`} onClick={() => openItem(n)}>
                      <span className="nb-ico" style={{ color, background: bg }}><Icon size={17} /></span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <p className="nb-msg">{n.message}</p>
                        <p className="nb-time">{ago(n.timestamp)}</p>
                      </span>
                      {!n.is_read && <span className="nb-dot" aria-label="Unread" />}
                    </button>
                  );
                })}
                {list.has_more && (
                  <button type="button" className="nb-more" onClick={() => load(list.page + 1)} disabled={loading}>
                    {loading ? 'Loading…' : 'Show older'}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
