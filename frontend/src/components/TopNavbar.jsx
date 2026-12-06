import React, { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { customerLinks, useStaffLinks } from './navLinks';
import StaffNav from './StaffNav';
import NotificationBell from './ui/NotificationBell';
import {
  LogOut, Leaf, ChevronDown, Menu, X, Download, LayoutDashboard, ShoppingCart, UserRound, ShieldCheck, Briefcase, HardHat, Globe,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useCart } from '../context/CartContext';
import { useInstall } from '../pwa/useInstall';
import InstallAppSheet from './ui/InstallAppSheet';
import { dashboardPath } from '../data/roleHome';

/* ─── Avatar: the first letter of the first name on a quiet sage disc ─── */
function Avatar({ user, size = 36 }) {
  const letter = (user?.first_name || user?.username || '?')[0].toUpperCase();
  return (
    <div aria-hidden="true" style={{
      width: size, height: size, borderRadius: '50%', flexShrink: 0, userSelect: 'none',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--color-sage-tint)', color: 'var(--color-forest)',
      fontWeight: 600, fontSize: Math.round(size * 0.42),
    }}>
      {letter}
    </div>
  );
}

/* ─── Profile menu (the one account place for every role: the sidebar has none) ───
 * Who you are (name, email, your exact role), then where to go, then sign out. A real menu: announced as
 * one, Escape closes it and puts focus back on the button, every item shows keyboard focus. On phones it
 * spans the width under the bar instead of hanging off the avatar. */
// The icon tells the roles apart; one neutral badge style for all of them
const ROLE_CHIP = {
  admin: { text: 'Admin', Icon: ShieldCheck, cls: '' },
  OFFICE_ADMIN: { text: 'Office admin', Icon: Briefcase, cls: '' },
  FIELD_CREW: { text: 'Field crew', Icon: HardHat, cls: '' },
  staff: { text: 'Staff', Icon: Briefcase, cls: '' },
};
function roleChip(user) {
  if (user?.is_superuser) return ROLE_CHIP.admin;
  if (user?.is_staff) return ROLE_CHIP[user?.staff_role] || ROLE_CHIP.staff;
  return null;   // customers: no badge
}

// Name, second line (the email, or nothing when it would only repeat the name) and role badge
function whoIs(user) {
  const displayName = user?.first_name
    ? `${user.first_name}${user.last_name ? ' ' + user.last_name : ''}`
    : user?.username;
  const secondLine = user?.email || (displayName !== user?.username ? `@${user?.username}` : '');
  return { displayName, secondLine, chip: roleChip(user) };
}

function ProfileDropdown({ user, logoutUser, onClose, onInstall, canInstall }) {
  const navigate = useNavigate();
  const { displayName, secondLine, chip } = whoIs(user);
  const go = (to) => { onClose(); navigate(to); };

  return (
    <div id="tn-profile-menu" role="menu" aria-label="Account"
      className="fixed left-3 right-3 top-[64px] sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-72 z-[200] overflow-hidden rounded-panel border border-line bg-surface shadow-float origin-top-right"
      style={{ animation: 'tn-dropdown-in var(--duration-ui) var(--ease-ui)', fontFamily: 'var(--font-ui)' }}>
      {/* Who */}
      <div className="flex items-center gap-3 px-4 pt-4 pb-3.5">
        <Avatar user={user} size={44} />
        <div className="min-w-0 flex-1">
          <p className="m-0 text-body font-semibold text-ink truncate leading-tight">{displayName}</p>
          {secondLine && <p className="m-0 mt-0.5 text-ui-sm text-ink-muted truncate">{secondLine}</p>}
          {chip && (
            <span className="ui-badge mt-1.5">
              <chip.Icon size={12} /> {chip.text}
            </span>
          )}
        </div>
      </div>

      {/* Where */}
      <div className="border-t border-line p-1.5">
        <DropItem icon={LayoutDashboard} label="My dashboard" hint="Your home screen" onClick={() => go(dashboardPath(user))} />
        <DropItem icon={UserRound} label="My account" hint="Details, password and privacy" onClick={() => go('/account')} />
        {/* Staff check what customers see; customers get back to the main site */}
        <DropItem icon={Globe} label="View website" hint={user?.is_staff || user?.is_superuser ? 'See what customers see' : 'Our projects and services'} onClick={() => go('/')} />
        {canInstall && <DropItem icon={Download} label="Install app" hint="Open it from your home screen" onClick={() => { onClose(); onInstall(); }} />}
      </div>

      {/* Leave */}
      <div className="border-t border-line p-1.5">
        <button type="button" role="menuitem" onClick={() => { onClose(); logoutUser(); }}
          className="w-full flex items-center gap-3 rounded-control px-3 py-2 min-h-[44px] border-none bg-transparent cursor-pointer text-left text-ui font-semibold text-danger hover:bg-danger-bg focus-visible:bg-danger-bg focus-visible:outline-2 focus-visible:outline-focus focus-visible:-outline-offset-2">
          <span className="w-8 h-8 rounded-control inline-flex items-center justify-center shrink-0"><LogOut size={16} /></span>
          Sign out
        </button>
      </div>
    </div>
  );
}

function DropItem({ icon: Icon, label, hint, onClick }) {
  return (
    <button type="button" role="menuitem" onClick={onClick}
      className="group w-full flex items-center gap-3 rounded-control px-3 py-2 border-none bg-transparent cursor-pointer text-left hover:bg-sunken focus-visible:bg-sunken focus-visible:outline-2 focus-visible:outline-focus focus-visible:-outline-offset-2">
      <span className="w-8 h-8 rounded-control bg-sunken text-ink-muted group-hover:text-accent inline-flex items-center justify-center shrink-0 transition-colors">
        <Icon size={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-ui font-semibold text-ink leading-tight">{label}</span>
        {hint && <span className="block text-ui-sm text-ink-muted leading-snug truncate">{hint}</span>}
      </span>
    </button>
  );
}

/* ─── Cart button (customers): count badge that pops when something is added ─── */
function CartButton() {
  const { cartCount } = useCart();
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => navigate('/shop?cart=open')}
      aria-label={cartCount ? `Cart, ${cartCount} item${cartCount === 1 ? '' : 's'}` : 'Cart, empty'}
      className="relative flex items-center justify-center w-10 h-10 rounded-control border border-line-2 bg-surface text-ink-2 hover:bg-sunken hover:text-ink cursor-pointer shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-2"
    >
      <ShoppingCart size={18} />
      {cartCount > 0 && (
        <motion.span
          key={cartCount}
          initial={{ scale: 1.3 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
          className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-clay text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-surface"
        >
          {cartCount > 9 ? '9+' : cartCount}
        </motion.span>
      )}
    </button>
  );
}

/* ══════════════════════════════════════════════════════════════
   MAIN TOPNAVBAR COMPONENT
══════════════════════════════════════════════════════════════ */
const TopNavbar = () => {
  const { user, signOut } = useAuth();
  const location = useLocation();
  const [dropOpen, setDropOpen] = useState(false);
  // "Install app": the browser's own prompt (Android / desktop), or the steps on iPhone
  const { available: canInstall, install } = useInstall();
  const [installSteps, setInstallSteps] = useState(false);
  const startInstall = async () => { if (await install() === 'steps') setInstallSteps(true); };
  const [menu, setMenu] = useState({ open: false, path: location.pathname });
  const dropRef = useRef(null);
  const profileBtn = useRef(null);
  const staffLinks = useStaffLinks(user);

  // The phone menu closes itself on navigation (it remembers the page it opened on).
  const menuOpen = menu.open && menu.path === location.pathname + location.search;
  const toggleMenu = () => setMenu({ open: !menuOpen, path: location.pathname + location.search });
  const closeMenu = () => setMenu(m => ({ ...m, open: false }));

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (dropRef.current && !dropRef.current.contains(e.target)) {
        setDropOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Escape closes the profile menu and puts focus back on its button
  useEffect(() => {
    if (!dropOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { setDropOpen(false); profileBtn.current?.focus(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dropOpen]);

  // No page scroll behind the open menu; Escape closes it
  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') closeMenu(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [menuOpen]);

  if (!user) return null;

  const isAdminOrStaff = user.is_staff || user.is_superuser;
  // Customers: menu button below lg (5 links don't fit a tablet). Staff: below md,
  // where the sidebar is hidden.
  const menuBp = isAdminOrStaff ? 'md' : 'lg';
  // One menu per screen size: where the menu button shows, it also holds the account items, so the
  // profile button hides. Crew on their dashboard navigate with its bottom tab bar (Me = account and
  // sign out), so they get neither there; on their other pages the menu button stays as the way back.
  const crewTabBar = user.staff_role === 'FIELD_CREW' && location.pathname === '/staff-dashboard';
  const profileCls = menuBp === 'lg' ? 'hidden lg:block' : 'hidden md:block';
  const who = whoIs(user);
  const menuLinks = isAdminOrStaff
    ? staffLinks
    : customerLinks.map(l => ({ ...l, active: location.pathname === l.to }));

  return (
    <>
      <style>{`
        @keyframes tn-dropdown-in { from { opacity: 0; transform: translateY(-4px) scale(0.97); } }
        @keyframes tn-menu-in { from { opacity: 0; transform: translateY(-6px); } }
        .tn-brand { display: flex; align-items: center; gap: 8px; flex-shrink: 0; text-decoration: none; color: var(--color-forest); border-radius: var(--radius-control); }
        .tn-brand-name { font-family: var(--font-display); font-size: 20px; font-weight: 420; letter-spacing: -0.01em; color: var(--color-forest);
          font-variation-settings: 'opsz' 48, 'SOFT' 30; white-space: nowrap; }
        .tn-top-link { display: inline-flex; align-items: center; min-height: 44px; font-size: var(--text-ui); font-weight: 500; color: var(--color-ink-muted);
          text-decoration: none; white-space: nowrap; border-bottom: 2px solid transparent; transition: color var(--duration-ui) ease, border-color var(--duration-ui) ease; }
        .tn-top-link.active { color: var(--color-ink); font-weight: 600; border-bottom-color: var(--color-accent); }
        @media (hover: hover) and (pointer: fine) { .tn-top-link:hover { color: var(--color-ink); } }
        .tn-profile-btn { display: flex; align-items: center; gap: 8px; padding: 3px 10px 3px 3px; border-radius: 100px; cursor: pointer;
          background: var(--color-surface); border: 1px solid var(--color-line-2); font-family: inherit;
          transition: background-color var(--duration-ui) ease, border-color var(--duration-ui) ease; }
        .tn-profile-btn[aria-expanded="true"] { background: var(--color-sunken); border-color: var(--color-line-input); }
        @media (hover: hover) and (pointer: fine) { .tn-profile-btn:hover { background: var(--color-sunken); } }
        .tn-bar :focus-visible, .tn-drawer :focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
        @media (max-width: 640px) { .tn-username { display: none !important; } }
        /* Small phones: the leaf mark alone carries the brand */
        @media (max-width: 359px) { .tn-brand-name.tn-has-cart { display: none !important; } }
        @media (max-width: 340px) { .tn-brand-name { display: none !important; } }
        .tn-menu-link { display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 0 14px; border-radius: var(--radius-control);
          font-size: var(--text-body); font-weight: 500; color: var(--color-ink-2); text-decoration: none; }
        .tn-menu-link:hover { background: var(--color-sunken); color: var(--color-ink); }
        .tn-menu-link.active { background: var(--color-accent-subtle); color: var(--color-accent); font-weight: 600; }
        @media (prefers-reduced-motion: reduce) { #tn-profile-menu, #tn-mobile-menu { animation: none !important; } }
      `}</style>

      <nav className="tn-bar" style={{
        position: 'sticky', top: 0, zIndex: 100, width: '100%', height: 60,
        background: 'var(--color-canvas)', borderBottom: '1px solid var(--color-line-2)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px', gap: 12,
        fontFamily: 'var(--font-ui)',
      }}>

        {/* ── LEFT: Brand ── */}
        <Link to={isAdminOrStaff ? (user.is_superuser ? '/admin-dashboard' : '/staff-dashboard') : '/user-dashboard'}
          className="tn-brand" aria-label="Garden Studio, my dashboard">
          <Leaf size={20} aria-hidden="true" />
          <span className={`tn-brand-name${isAdminOrStaff ? '' : ' tn-has-cart'}`}>Garden Studio</span>
        </Link>

        {/* Center-Right Navigation Links (desktop) */}
        {!isAdminOrStaff && (
          <div className="hidden lg:flex items-center gap-6 ml-auto mr-8">
            {customerLinks.filter(l => l.primary).map(l => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) => `tn-top-link${isActive ? ' active' : ''}`}
              >
                {l.label}
              </NavLink>
            ))}
          </div>
        )}

        {/* Far right: notifications + profile dropdown */}
        <div className={isAdminOrStaff ? 'ml-auto' : 'ml-auto lg:ml-0'} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {!isAdminOrStaff && <CartButton />}
        <NotificationBell />
        <div ref={dropRef} className={profileCls} style={{ position: 'relative' }}>
          <button
            ref={profileBtn}
            type="button"
            onClick={() => setDropOpen(!dropOpen)}
            className="tn-profile-btn"
            aria-label={`Account menu for ${user?.first_name || user?.username}`}
            aria-haspopup="menu"
            aria-controls="tn-profile-menu"
            aria-expanded={dropOpen}
          >
            <Avatar user={user} />
            <span className="tn-username" style={{ fontSize: 'var(--text-ui)', fontWeight: 500, color: 'var(--color-ink)' }}>
              {user?.first_name || user?.username}
            </span>
            <ChevronDown size={14} aria-hidden="true" style={{ color: 'var(--color-ink-muted)' }} />
          </button>

          {dropOpen && (
            <ProfileDropdown
              user={user}
              logoutUser={signOut}
              onClose={() => setDropOpen(false)}
              canInstall={canInstall}
              onInstall={startInstall}
            />
          )}
        </div>
        </div>

        {/* Menu button (phones / tablets) */}
        {!crewTabBar && <button
          type="button"
          onClick={toggleMenu}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          aria-controls="tn-mobile-menu"
          className={`${menuBp === 'lg' ? 'lg:hidden' : 'md:hidden'} flex items-center justify-center w-10 h-10 -mr-1 rounded-control border border-line-2 bg-surface text-ink cursor-pointer shrink-0`}
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>}
      </nav>

      {menuOpen && !crewTabBar && (
        <div className={menuBp === 'lg' ? 'lg:hidden' : 'md:hidden'}>
          <div onClick={closeMenu} style={{ position: 'fixed', inset: '60px 0 0 0', background: 'var(--color-overlay)', zIndex: 98 }} />
          <nav
            id="tn-mobile-menu"
            aria-label="Main menu"
            className="tn-drawer"
            style={{
              position: 'fixed', top: 60, left: 0, right: 0, zIndex: 99, background: 'var(--color-surface)',
              borderBottom: '1px solid var(--color-line)', boxShadow: 'var(--shadow-float)',
              padding: '10px 12px 14px', maxHeight: 'calc(100dvh - 60px)', overflowY: 'auto',
              fontFamily: 'var(--font-ui)', animation: 'tn-menu-in var(--duration-ui) var(--ease-ui)',
            }}
          >
            {/* Who is signed in (the profile button is hidden while this menu exists) */}
            <div className="flex items-center gap-3 px-3.5 pt-1 pb-3 mb-2 border-b border-line">
              <Avatar user={user} size={40} />
              <div className="min-w-0 flex-1">
                <p className="m-0 text-body font-semibold text-ink truncate leading-tight">{who.displayName}</p>
                {who.secondLine && <p className="m-0 mt-0.5 text-ui-sm text-ink-muted truncate">{who.secondLine}</p>}
              </div>
              {who.chip && <span className="ui-badge shrink-0"><who.chip.Icon size={12} aria-hidden="true" /> {who.chip.text}</span>}
            </div>
            {/* Staff: the same groups as the desktop sidebar. Customers: their short flat list */}
            {isAdminOrStaff ? <StaffNav links={staffLinks} variant="drawer" onNavigate={closeMenu} />
              : menuLinks.map(({ to, label, icon, active }) => { const Icon = icon; return (
              <Link key={label} to={to} onClick={closeMenu} className={`tn-menu-link${active ? ' active' : ''}`}>
                <Icon size={18} aria-hidden="true" style={{ color: active ? 'var(--color-accent)' : 'var(--color-ink-icon)', flexShrink: 0 }} />
                {label}
              </Link>
            ); })}
            <div style={{ borderTop: '1px solid var(--color-line)', marginTop: 8, paddingTop: 8 }}>
              {/* Customers have My account in their list already */}
              {isAdminOrStaff && (
                <Link to="/account" onClick={closeMenu} className={`tn-menu-link${location.pathname === '/account' ? ' active' : ''}`}>
                  <UserRound size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
                  My account
                </Link>
              )}
              <Link to="/" onClick={closeMenu} className="tn-menu-link">
                <Globe size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
                View website
              </Link>
              {canInstall && (
                <button type="button" onClick={() => { closeMenu(); startInstall(); }} className="tn-menu-link"
                  style={{ width: '100%', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>
                  <Download size={18} style={{ flexShrink: 0 }} />
                  Install app
                </button>
              )}
              <button
                type="button"
                onClick={() => { closeMenu(); signOut(); }}
                className="tn-menu-link"
                style={{ width: '100%', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-danger)', fontFamily: 'inherit' }}
              >
                <LogOut size={18} style={{ flexShrink: 0 }} />
                Sign out
              </button>
            </div>
          </nav>
        </div>
      )}
      {installSteps && <InstallAppSheet onClose={() => setInstallSteps(false)} />}
    </>
  );
};

export default TopNavbar;
