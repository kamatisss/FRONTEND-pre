// Customer home (/user-dashboard). Top to bottom, in the order a customer needs it:
// greeting → coming up (next visit, balance, in progress) → 3 shortcuts → what needs you → aftercare for a newly
// finished garden (or a maintenance nudge) → your projects and deliveries → your designs → recent activity.
// The logic (what needs attention, project phase, activity lines) lives in data/customerDashboard.js.
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    AlertTriangle, ArrowRight, Calendar, Check, ChevronRight, CreditCard, Layers, Package,
    Plus, RotateCw, ShoppingBag, Sparkles, Star, Truck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useDesign } from '../context/DesignContext';
import api, { listDesigns, loadDesign } from '../services/api';
import { previewIsCurrent, previewScene, queuePreview } from '../data/designPreview';
import { loadDesignForStudio } from '../data/studioDesign';
import {
    ORDER_STEPS, activeProjects, aftercare, attentionItems, comingUp, crewToday, fmtDate, greeting, isActiveOrder,
    orderStep, paymentSummary, peso, projectProgress, recentActivity, serviceName,
} from '../data/customerDashboard';
import InstallAppCard from './InstallAppCard';
import ProfileNudge from './ProfileNudge';
import { Aftercare, ComingUp } from './dashboard/CustomerCards';

import { notify } from './ui/dialogs';
const CARD = 'rounded-card border border-line bg-surface shadow-sm';
const H2 = 'm-0 text-lg font-bold text-ink';
const LINK = 'inline-flex items-center gap-1 text-sm font-bold text-accent no-underline hover:text-accent hover:underline';
const SOURCES = ['designs', 'bookings', 'orders', 'reviews'];

function Skeleton({ className = '' }) {
    return <div aria-hidden="true" className={`animate-pulse rounded-card bg-sand-deep/70 ${className}`} />;
}

function SectionError({ what, onRetry }) {
    return (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-card border border-warning-border/50 bg-warning-bg px-4 py-3 text-sm text-warning">
            <AlertTriangle size={18} className="shrink-0 text-warning" />
            <span className="flex-1 min-w-[12rem] font-medium">We couldn't load your {what}.</span>
            <button type="button" onClick={onRetry}
                className="inline-flex items-center gap-1.5 rounded-control border-none bg-warning px-3 py-2 text-xs font-bold text-white cursor-pointer hover:bg-warning">
                <RotateCw size={13} /> Try again
            </button>
        </div>
    );
}

/* ── Greeting + shortcuts (replaces the old green banner) ─────────────────── */
const SHORTCUTS = [
    { to: '/ai-designer', icon: Sparkles, title: 'Design with AI', text: 'Get 3 garden designs for your yard', primary: true },
    { to: '/book-service', icon: Calendar, title: 'Book a service', text: 'Installation, maintenance or a visit' },
    { to: '/shop', icon: ShoppingBag, title: 'Shop plants', text: 'Plants, stones and garden items' },
];

// Same header as the owner's and the office's dashboards; `children` (Coming up) sits between it and the shortcuts
function Header({ user, children }) {
    const name = user?.first_name || user?.username || '';
    return (
        <header className="flex flex-col gap-4">
            <div>
                <h1 className="ui-page-title m-0">{greeting()}{name ? `, ${name}` : ''}</h1>
                <p className="m-0 mt-0.5 text-sm text-ink-muted">
                    {new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' })} · your garden projects, designs and orders in one place
                </p>
            </div>
            {children}
            <nav aria-label="Shortcuts" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {SHORTCUTS.map(({ to, icon: Icon, title, text, primary }) => (
                    <Link key={to} to={to}
                        className={`group flex items-center gap-3 rounded-card border p-3.5 no-underline transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${primary
                            ? 'border-accent bg-accent text-white hover:bg-accent'
                            : 'border-line bg-surface text-ink hover:border-sage hover:bg-sage-wash/50'}`}>
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-card ${primary ? 'bg-surface/20' : 'bg-sage-wash text-accent'}`}>
                            <Icon size={20} />
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold">{title}</span>
                            <span className={`block text-xs ${primary ? 'text-white/85' : 'text-ink-muted'}`}>{text}</span>
                        </span>
                        <ChevronRight size={16} className={`shrink-0 transition-transform group-hover:translate-x-0.5 ${primary ? 'text-white/80' : 'text-ink-subtle'}`} />
                    </Link>
                ))}
            </nav>
        </header>
    );
}

/* ── Needs your attention ──────────────────────────────────────────────────── */
const ATTENTION_ICON = { approve: Layers, pay: CreditCard, rate: Star };

function Attention({ items }) {
    if (!items.length) return null;
    return (
        <section aria-labelledby="attention-title" className="rounded-card border border-warning-border/50 bg-warning-bg/70 p-4 sm:p-5">
            <h2 id="attention-title" className="m-0 text-base font-bold text-ink">
                Needs your attention <span className="ml-1 rounded-full bg-warning-border px-2 py-0.5 text-xs text-white align-middle">{items.length}</span>
            </h2>
            <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
                {items.map(it => {
                    const Icon = ATTENTION_ICON[it.kind] || AlertTriangle;
                    return (
                        <li key={it.key} className="flex flex-wrap items-center gap-3 rounded-card border border-warning-border/40 bg-surface p-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-warning-bg text-warning"><Icon size={18} /></span>
                            <div className="min-w-[12rem] flex-1">
                                <p className="m-0 text-sm font-bold text-ink">{it.title}</p>
                                <p className="m-0 mt-0.5 text-xs leading-relaxed text-ink-muted">{it.text}</p>
                            </div>
                            <Link to={it.to}
                                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-control px-3.5 text-xs font-bold no-underline ${it.kind === 'rate'
                                    ? 'border border-line bg-surface text-ink-2 hover:bg-canvas'
                                    : 'bg-accent text-white hover:bg-accent'}`}>
                                {it.action}
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

/* ── Projects and deliveries ──────────────────────────────────────────────── */
function Stepper({ labels, index, label }) {
    return (
        <div>
        <ol aria-label={label} className="m-0 flex list-none gap-1 p-0">
            {labels.map((l, i) => {
                const state = i < index ? 'done' : i === index ? 'now' : 'next';
                return (
                    <li key={l} className="min-w-0 flex-1" aria-current={state === 'now' ? 'step' : undefined}>
                        <div className={`h-1.5 rounded-full ${state === 'next' ? 'bg-sand-deep' : 'bg-accent-hover'} ${state === 'now' ? 'opacity-60' : ''}`} />
                        {/* Phones: the bars only (the card title names the stage); labels stay for screen readers */}
                        <span className={`sr-only sm:not-sr-only sm:mt-1.5 sm:block sm:truncate text-[11px] ${state === 'now' ? 'font-bold text-accent' : state === 'done' ? 'font-semibold text-ink-muted' : 'text-ink-subtle'}`}>
                            {state === 'done' && <Check size={10} strokeWidth={3} className="mr-0.5 inline align-[-1px]" />}{l}
                        </span>
                    </li>
                );
            })}
        </ol>
        <p aria-hidden="true" className="m-0 mt-1.5 text-[11px] font-semibold text-ink-muted sm:hidden">Step {index + 1} of {labels.length}</p>
        </div>
    );
}

function ProjectCard({ booking: b }) {
    const { steps, index, stage, help, noEndDate } = projectProgress(b);
    const pay = paymentSummary(b);
    const crew = crewToday(b);
    const end = !noEndDate && b.tracker?.estimated_end_date;
    return (
        <article className={`${CARD} flex flex-col gap-4 p-5`}>
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="m-0 text-xs font-bold text-ink-muted">{serviceName(b.service_type)}</p>
                    <h3 className="m-0 mt-0.5 text-base font-bold text-ink">{stage}</h3>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-sunken px-2.5 py-1 text-xs font-bold text-ink-2">
                    <Calendar size={12} /> {fmtDate(b.scheduled_date, { month: 'short', day: 'numeric' })}
                </span>
            </div>
            {crew && (
                <p className="m-0 inline-flex items-center gap-2 self-start rounded-control bg-info-bg px-3 py-1.5 text-xs font-bold text-info">
                    <Truck size={14} /> {crew}
                </p>
            )}
            <Stepper labels={steps.map(s => s.label)} index={index} label={`Project progress: ${stage}`} />
            <p className="m-0 text-sm text-ink-muted">
                {help}{end && index < steps.length - 1 ? ` Expected to finish around ${fmtDate(end, { month: 'short', day: 'numeric' })}.` : ''}
            </p>
            {pay && (
                <div>
                    <div className="flex justify-between text-xs">
                        <span className="font-semibold text-ink-muted">Paid {peso(pay.paid)} of {peso(pay.total)}</span>
                        <span className={`font-bold ${pay.balance > 0 ? 'text-warning' : 'text-accent'}`}>
                            {pay.balance > 0 ? `${peso(pay.balance)} left` : 'Fully paid'}
                        </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-label="Paid so far"
                        aria-valuemin={0} aria-valuemax={100} aria-valuenow={pay.pct}>
                        <div className="h-full rounded-full bg-accent-hover" style={{ width: `${pay.pct}%` }} />
                    </div>
                </div>
            )}
            <Link to="/my-bookings" className={`${LINK} mt-auto self-start`}>Booking details</Link>
        </article>
    );
}

function OrderCard({ order: o }) {
    const n = o.items?.length || 0;
    return (
        <article className={`${CARD} flex flex-col gap-4 p-5`}>
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="m-0 text-xs font-bold text-ink-muted">Order #{o.id}</p>
                    <h3 className="m-0 mt-0.5 text-base font-bold text-ink">{ORDER_STEPS[orderStep(o)]}</h3>
                </div>
                <span className="shrink-0 text-sm font-bold text-ink">{peso(o.total_price)}</span>
            </div>
            <Stepper labels={ORDER_STEPS} index={orderStep(o)} label={`Delivery progress: ${ORDER_STEPS[orderStep(o)]}`} />
            <p className="m-0 text-sm text-ink-muted">
                {n} item{n === 1 ? '' : 's'} · {o.payment_method === 'cod' ? 'Cash on delivery' : o.payment_status === 'Paid' ? 'Paid online' : 'Online payment'}
                {o.delivery_crew_name && o.status === 'Out for Delivery' ? ` · ${o.delivery_crew_name} is bringing it` : ''}
            </p>
            <Link to="/my-orders" className={`${LINK} mt-auto self-start`}>Track order</Link>
        </article>
    );
}

function Projects({ projects, orders }) {
    const empty = !projects.length && !orders.length;
    return (
        <section aria-labelledby="projects-title" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
                <h2 id="projects-title" className={H2}>Your projects</h2>
                {!empty && <Link to="/my-bookings" className={LINK}>All bookings <ChevronRight size={14} /></Link>}
            </div>
            {empty ? (
                <div className={`${CARD} flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center`}>
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-card bg-sage-wash text-accent"><Sparkles size={22} /></span>
                    <div className="flex-1">
                        <p className="m-0 text-sm font-bold text-ink">Nothing in progress right now</p>
                        <p className="m-0 mt-0.5 text-sm text-ink-muted">Start with a free AI design of your yard, then book us to build it.</p>
                    </div>
                    <Link to="/ai-designer" className="inline-flex min-h-[40px] items-center gap-1.5 rounded-control bg-accent px-4 text-sm font-bold text-white no-underline hover:bg-accent">
                        Design my yard
                    </Link>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {projects.map(b => <ProjectCard key={`b${b.id}`} booking={b} />)}
                    {orders.map(o => <OrderCard key={`o${o.id}`} order={o} />)}
                </div>
            )}
        </section>
    );
}

/* ── Designs shelf ────────────────────────────────────────────────────────── */
const SHELF = 4;

// Desktop: draw the card picture of a shelf design that has none, or shows an older version
// (designs saved before pictures existed, or changed by the office). Phones don't: they get one on save.
function useShelfPictures(shown) {
    const [made, setMade] = useState({});   // id → picture url made on this visit
    const ids = shown.filter(d => !previewIsCurrent(d)).map(d => d.id).join(',');
    useEffect(() => {
        if (!ids || !window.matchMedia?.('(min-width: 768px)').matches) return;
        let live = true;
        ids.split(',').map(Number).forEach(id => {
            loadDesign(id)
                .then(full => queuePreview(id, previewScene(full), full.revision))
                .then(res => { if (live && res?.preview_url) setMade(m => ({ ...m, [id]: res.preview_url })); })
                .catch(() => { /* the card keeps its placeholder */ });
        });
        return () => { live = false; };
    }, [ids]);
    return made;
}

function Designs({ designs, onOpen, opening }) {
    const shown = designs.slice(0, SHELF);
    const made = useShelfPictures(shown);
    return (
        <section aria-labelledby="designs-title" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
                <h2 id="designs-title" className={H2}>Your designs</h2>
                {designs.length > 0 && <Link to="/studio" className={LINK}>Open 3D Studio <ChevronRight size={14} /></Link>}
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {shown.map(d => {
                    // The garden itself first; the yard photo only until its picture exists
                    const img = made[d.id] || d.preview_url || d.reference_image_url || d.original_image_url;
                    const dims = d.dimensions || {};
                    return (
                        <article key={d.id} className={`${CARD} flex flex-col overflow-hidden`}>
                            <div className="relative aspect-[8/5] bg-gradient-to-br from-sage-wash to-sage-tint"
                                style={img ? { background: `url(${img}) center/cover no-repeat` } : undefined}>
                                {!img && <Sparkles size={26} className="absolute inset-0 m-auto text-accent/70" />}
                                {d.locked && (
                                    <span title="A booking uses this design. Our crew builds from it, so changes save as a new design."
                                        className="absolute left-2 top-2 rounded-full bg-surface/95 px-2 py-0.5 text-[11px] font-bold text-accent shadow-sm">
                                        Booked
                                    </span>
                                )}
                            </div>
                            <div className="flex flex-1 flex-col gap-3 p-4">
                                <div className="min-w-0">
                                    <h3 className="m-0 truncate text-sm font-bold text-ink" title={d.name}>{d.name || 'Untitled design'}</h3>
                                    <p className="m-0 mt-0.5 text-xs text-ink-muted">
                                        {dims.width && dims.length ? `${dims.width} × ${dims.length} m · ` : ''}
                                        {d.total_cost > 0 ? `${peso(d.total_cost)} · ` : ''}
                                        Edited {fmtDate(d.updated_at, { month: 'short', day: 'numeric' })}
                                    </p>
                                </div>
                                <button type="button" onClick={() => onOpen(d.id)} disabled={opening === d.id}
                                    className="mt-auto inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-control border border-sage-soft bg-surface text-xs font-bold text-accent cursor-pointer hover:bg-sage-wash disabled:opacity-60">
                                    {opening === d.id ? 'Opening…' : 'Open in 3D Studio'}
                                </button>
                            </div>
                        </article>
                    );
                })}
                {shown.length < SHELF && (
                    <Link to="/ai-designer"
                        className="flex min-h-[12rem] flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-line-2 bg-surface/60 p-4 text-center no-underline text-ink-muted hover:border-sage hover:text-accent">
                        <Plus size={24} />
                        <span className="text-sm font-bold">{designs.length ? 'New design' : 'Make your first design'}</span>
                        <span className="text-xs text-ink-muted">Upload a yard photo and get 3 ideas in 3D</span>
                    </Link>
                )}
            </div>
        </section>
    );
}

/* ── Recent activity ──────────────────────────────────────────────────────── */
const DOT = { slate: 'bg-line-2', emerald: 'bg-accent-hover', amber: 'bg-warning-border', red: 'bg-danger-border' };

function Activity({ rows }) {
    if (!rows.length) return null;
    return (
        <section aria-labelledby="activity-title" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
                <h2 id="activity-title" className={H2}>Recent activity</h2>
                <Link to="/my-orders" className={LINK}>Order history <ChevronRight size={14} /></Link>
            </div>
            <ul className={`${CARD} m-0 list-none divide-y divide-line p-0`}>
                {rows.map((r, i) => (
                    <li key={`${r.at}-${i}`}>
                        <Link to={r.to} className="flex items-center gap-3 px-4 py-3 no-underline hover:bg-canvas">
                            <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[r.tone]}`} />
                            <span className="min-w-0 flex-1 text-sm text-ink">{r.text}</span>
                            <time dateTime={r.at} className="shrink-0 text-xs text-ink-muted">{fmtDate(r.at, { month: 'short', day: 'numeric' })}</time>
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}

/* ── Page ─────────────────────────────────────────────────────────────────── */
const UserDashboard = () => {
    const { user, authTokens } = useAuth();
    const { dispatch } = useDesign();
    const navigate = useNavigate();

    // Each source loads on its own: a failed one shows its own error, the rest still show
    const [data, setData] = useState({ designs: null, bookings: null, orders: null, reviews: null });
    const [failed, setFailed] = useState({});
    const [reloadKey, setReloadKey] = useState(0);
    const [opening, setOpening] = useState(null);

    useEffect(() => {
        if (!authTokens) return;
        let live = true;
        const loaders = {
            designs: () => listDesigns(),
            bookings: () => api.get('/bookings/').then(r => r.data),
            orders: () => api.get('/orders/').then(r => r.data),
            reviews: () => api.get('/reviews/').then(r => r.data),
        };
        const want = reloadKey === 0 ? SOURCES : SOURCES.filter(k => failed[k]);
        setFailed(f => Object.fromEntries(Object.entries(f).filter(([k]) => !want.includes(k))));
        want.forEach(k => {
            loaders[k]()
                .then(v => { if (live) setData(d => ({ ...d, [k]: Array.isArray(v) ? v : (v?.results || []) })); })
                .catch(err => {
                    console.error(`Dashboard: ${k} failed`, err);
                    if (live) setFailed(f => ({ ...f, [k]: true }));
                });
        });
        return () => { live = false; };
        // `failed` is read only to pick what to retry; re-running on it would loop
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [authTokens, reloadKey]);

    const retry = () => setReloadKey(k => k + 1);

    const handleOpenDesign = async (id) => {
        setOpening(id);
        try {
            // Both design formats (AI Designer and Studio), extra items kept (data/studioDesign.js)
            const { payload, products } = await loadDesignForStudio(id, []);
            if (products) dispatch({ type: 'SET_PRODUCTS', payload: products });
            dispatch({ type: 'LOAD_DESIGN', payload });
            navigate('/studio');
        } catch (err) {
            console.error('Failed to load design:', err);
            notify('Could not open the design. Try again.');
            setOpening(null);
        }
    };

    const { designs, bookings, orders, reviews } = data;
    const reviewedIds = reviews ? new Set(reviews.map(r => r.booking)) : null;
    // Either list alone still gives its own items (a failed bookings load keeps the order ratings)
    const attention = (bookings || orders) ? attentionItems({ bookings: bookings || [], orders: orders || [], reviewedBookingIds: reviewedIds }) : [];
    const loadingWork = (bookings === null && !failed.bookings) || (orders === null && !failed.orders);

    return (
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-0 py-2 sm:px-2 md:py-4">
            <Header user={user}>
                {!loadingWork && <ComingUp data={comingUp({ bookings: bookings || [], orders: orders || [] })} />}
            </Header>

            {(failed.bookings || failed.orders) && <SectionError what={failed.bookings && failed.orders ? 'bookings and orders' : failed.bookings ? 'bookings' : 'orders'} onRetry={retry} />}
            <Attention items={attention} />
            {bookings && <Aftercare care={aftercare({ bookings })} />}
            <ProfileNudge />

            {loadingWork ? (
                <section aria-busy="true" aria-label="Loading your projects" className="flex flex-col gap-3">
                    <Skeleton className="h-6 w-40" />
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2"><Skeleton className="h-56" /><Skeleton className="h-56" /></div>
                </section>
            ) : (
                <Projects projects={activeProjects(bookings || [])} orders={(orders || []).filter(isActiveOrder)} />
            )}

            {/* A brand-new customer already gets "Design my yard" under Your projects: no second empty card */}
            {failed.designs ? <SectionError what="designs" onRetry={retry} />
                : designs?.length === 0 && !loadingWork && !activeProjects(bookings || []).length
                    && !(orders || []).some(isActiveOrder) ? null
                : designs === null ? (
                    <section aria-busy="true" aria-label="Loading your designs" className="flex flex-col gap-3">
                        <Skeleton className="h-6 w-36" />
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"><Skeleton className="h-48" /><Skeleton className="hidden h-48 sm:block" /></div>
                    </section>
                ) : <Designs designs={designs} onOpen={handleOpenDesign} opening={opening} />}

            {!loadingWork && <Activity rows={recentActivity({ bookings: bookings || [], orders: orders || [] })} />}

            <InstallAppCard reason="Follow your project and bookings from your home screen, like an app." />
        </div>
    );
};

export default UserDashboard;
