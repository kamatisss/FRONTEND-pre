import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
    X, Loader2, Pencil, Lock, KeyRound, LogOut, Shield, Clock, CheckCircle, Calendar, ShoppingBag, Info, XCircle,
    Smartphone, Power, UserPlus, Truck, Banknote, ScrollText,
} from 'lucide-react';
import useDialog from './ui/useDialog';
import RoleBadge from './RoleBadge';
import { ROLE_INFO, ROLE_ORDER, nameOf, roleOf, pesoAmount, fmtDay, fmtWhen, plural } from './accountShared';
import { getUserSummary, getUserHistory, updateUserDetails } from '../services/api';

/*
 * User accounts → one account, in a side panel (full screen on phones). The owner sees and corrects everything
 * about the account in one place:
 *   header     name, role, status, last sign-in, joined
 *   at a glance  customers: orders, bookings, paid, owed · crew: jobs, deliveries, hours, cash, phone sync
 *   details    name, email, mobile (editable); username = sign-in name, locked
 *   access     the four roles, said plainly; a change goes through the confirm in ManageUsers
 *   security   reset link, sign out everywhere, deactivate / re-activate (each confirmed in ManageUsers)
 *   history    one timeline: done TO the account (and by whom, with the reason), done BY them, their orders,
 *              bookings, shifts, deliveries and cash handed in (GET users/:id/history/)
 * Every change is confirmed and logged by ManageUsers (onAsk) or saved here (details). `version` goes up after
 * each change, so the summary reloads. `paused`: a confirm is open on top, so the panel is inert meanwhile.
 */
export default function AccountPanel({ user, isMe, isPhone, version, paused, onClose, onAsk, onDetailsSaved, toast }) {
    const ref = useDialog(true, onClose, { paused });
    const titleId = useId();
    const role = roleOf(user);

    // The summary for this account and version; the last one stays on screen while a newer one loads
    const key = `${user.id}:${version}`;
    const [summary, setSummary] = useState({ key: null, data: null, error: null });
    useEffect(() => {
        let live = true;
        getUserSummary(user.id)
            .then(data => live && setSummary({ key, data, error: null }))
            .catch(err => live && setSummary({ key, data: null, error: err.message }));
        return () => { live = false; };
    }, [key, user.id]);
    const s = summary.data?.id === user.id ? summary.data : null;
    const loading = summary.key !== key;

    return createPortal(
        <div className="fixed inset-0 z-[1050] flex justify-end" inert={paused}>
            <style>{`
                @keyframes acct-in { from { transform: translateX(24px); opacity: 0; } to { transform: none; opacity: 1; } }
                .acct-panel { animation: acct-in .18s ease-out; }
                @media (prefers-reduced-motion: reduce) { .acct-panel { animation: none; } }
            `}</style>
            <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
            <aside ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
                className={`acct-panel relative h-full bg-slate-50 shadow-2xl flex flex-col outline-none ${isPhone ? 'w-full' : 'w-[min(560px,100vw)] border-l border-slate-200'}`}>

                {/* Header */}
                <header className="bg-white border-b border-slate-200 px-5 pt-4 pb-4" style={{ paddingTop: 'calc(16px + env(safe-area-inset-top))' }}>
                    <div className="flex items-start gap-3">
                        <span aria-hidden className="shrink-0 w-12 h-12 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-lg flex items-center justify-center">
                            {(nameOf(user)[0] || '?').toUpperCase()}
                        </span>
                        <div className="flex-1 min-w-0">
                            <h2 id={titleId} className="m-0 text-xl font-extrabold text-slate-900 truncate">{nameOf(user)}</h2>
                            <p className="m-0 text-sm text-slate-500 truncate">@{user.username}{isMe && ' · you'}</p>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                                <RoleBadge role={role} />
                                {user.is_active
                                    ? <span className="rounded-full bg-green-50 border border-green-200 px-2.5 py-0.5 text-xs font-bold text-green-700">Active</span>
                                    : <span className="rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-xs font-bold text-red-700">Deactivated</span>}
                                {s?.crew?.on_shift && <span className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-xs font-bold text-sky-700">On shift now</span>}
                            </div>
                        </div>
                        <button type="button" onClick={onClose} aria-label="Close"
                            className="shrink-0 w-10 h-10 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 bg-transparent border-none cursor-pointer flex items-center justify-center">
                            <X size={20} />
                        </button>
                    </div>
                    <p className="mt-3 mb-0 text-[13px] text-slate-500">
                        Last sign-in: <b className="text-slate-700 font-semibold">{s ? (s.last_login ? fmtWhen(s.last_login) : 'none recorded yet') : '…'}</b>
                        <span className="mx-1.5">·</span>Joined {fmtDay(user.date_joined)}
                    </p>
                </header>

                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4" style={{ paddingBottom: 'calc(24px + env(safe-area-inset-bottom))' }}>
                    {summary.error && !s && (
                        <p className="m-0 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">Couldn’t load this account’s summary: {summary.error}</p>
                    )}
                    <AtAGlance s={s} role={role} loading={loading && !s} />
                    {/* Keys (unique among these siblings) start a section afresh for another account; Access also
                        after a role change, so its picker shows the new current role */}
                    <Details key={`details-${user.id}`} user={user} phone={s?.phone} ready={!!s} onSaved={onDetailsSaved} toast={toast} />
                    <Access key={`access-${user.id}-${role}`} role={role} isMe={isMe} onChange={(toRole) => onAsk('role', { toRole })} />
                    <Security user={user} s={s} isMe={isMe} onAsk={onAsk} />
                    <History key={`history-${user.id}`} userId={user.id} version={version} />
                </div>
            </aside>
        </div>,
        document.body,
    );
}

function Section({ title, action, children }) {
    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-3 mb-3">
                <h3 className="m-0 text-[12px] uppercase tracking-wider font-bold text-slate-500">{title}</h3>
                {action}
            </div>
            {children}
        </section>
    );
}

function Tile({ label, value, note, tone }) {
    const color = tone === 'warn' ? 'text-amber-700' : tone === 'good' ? 'text-emerald-700' : 'text-slate-900';
    return (
        <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2.5 min-w-0">
            <div className="text-[12px] font-semibold text-slate-500">{label}</div>
            <div className={`text-lg font-extrabold ${color}`}>{value}</div>
            {note && <div className="text-[12px] text-slate-500 truncate">{note}</div>}
        </div>
    );
}

const SYNC_TEXT = {
    ok: ['Up to date', 'good'],
    unsent: ['Actions waiting to send', 'warn'],
    refused: ['Some actions were refused', 'warn'],
    quiet: ['No signal from the phone for a while', 'warn'],
    never: ['Crew app not used on a phone yet', null],
};

function AtAGlance({ s, role, loading }) {
    if (loading) {
        return <Section title="At a glance"><p className="m-0 flex items-center gap-2 text-sm text-slate-500"><Loader2 size={15} className="animate-spin" /> Loading…</p></Section>;
    }
    if (!s) return null;
    if (s.crew) {
        const c = s.crew;
        const [syncText, syncTone] = SYNC_TEXT[c.sync.state] || [c.sync.state, null];
        const syncNote = [c.sync.waiting ? `${c.sync.waiting} waiting` : '', c.sync.failed ? `${c.sync.failed} refused` : '',
            c.sync.at ? `last ${fmtWhen(c.sync.at)}` : ''].filter(Boolean).join(' · ');
        return (
            <Section title="At a glance">
                <div className="grid grid-cols-2 gap-2">
                    <Tile label="Upcoming jobs" value={c.upcoming_jobs} />
                    <Tile label="Deliveries to do" value={c.deliveries} />
                    <Tile label="Hours this month" value={c.hours_this_month} />
                    <Tile label="Cash on hand" value={pesoAmount(c.cash_held.total)} tone={c.cash_held.orders ? 'warn' : null}
                        note={c.cash_held.orders ? `from ${plural(c.cash_held.orders, 'order')}` : 'All handed in'} />
                </div>
                <p className={`mt-3 mb-0 flex items-start gap-2 text-[13px] ${syncTone === 'warn' ? 'text-amber-800' : 'text-slate-600'}`}>
                    <Smartphone size={15} className="shrink-0 mt-0.5" />
                    <span><b className="font-semibold">Phone sync:</b> {syncText}{syncNote && ` (${syncNote})`}</span>
                </p>
            </Section>
        );
    }
    // Office staff and administrators usually have no orders of their own: nothing to show
    if (role !== 'CUSTOMER' && !s.orders.total && !s.bookings.total) return null;
    return (
        <Section title="At a glance">
            <div className="grid grid-cols-2 gap-2">
                <Tile label="Orders" value={s.orders.total} note={s.orders.open ? `${s.orders.open} open` : 'none open'} />
                <Tile label="Bookings" value={s.bookings.total} note={s.bookings.open ? `${s.bookings.open} open` : 'none open'} />
                <Tile label="Paid in total" value={pesoAmount(s.money.paid)} tone="good" />
                <Tile label="Still owed" value={pesoAmount(s.money.owed)} tone={s.money.owed > 0 ? 'warn' : null} />
            </div>
        </Section>
    );
}

const FIELDS = [
    ['first_name', 'First name', 'text', 'given-name'],
    ['last_name', 'Last name', 'text', 'family-name'],
    ['email', 'Email', 'email', 'email'],
    ['phone', 'Mobile number', 'tel', 'tel'],
];

function Details({ user, phone, ready, onSaved, toast }) {
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState({});
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const current = { first_name: user.first_name || '', last_name: user.last_name || '', email: user.email || '', phone: phone || '' };

    const start = () => { setForm(current); setErrors({}); setEditing(true); };
    const save = async (e) => {
        e.preventDefault();
        // Only what changed goes to the server (it logs exactly that)
        const changes = Object.fromEntries(Object.entries(form).filter(([k, v]) => v.trim() !== current[k]));
        if (!Object.keys(changes).length) { setEditing(false); return; }
        setSaving(true);
        try {
            const res = await updateUserDetails(user.id, changes);
            onSaved({ first_name: res.first_name, last_name: res.last_name, email: res.email });
            toast('Details saved.');
            setEditing(false);
        } catch (err) {
            setErrors(err.fields || {});
            if (!err.fields) toast(err.message, 'error');
        } finally {
            setSaving(false);
        }
    };

    if (!editing) {
        return (
            <Section title="Details" action={
                <button type="button" onClick={start} disabled={!ready}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold cursor-pointer hover:bg-slate-50 disabled:opacity-50">
                    <Pencil size={14} /> Edit
                </button>
            }>
                <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                    <dt className="text-slate-500">Name</dt><dd className="m-0 text-slate-900 font-semibold break-words">{nameOf(user)}</dd>
                    <dt className="text-slate-500">Email</dt><dd className="m-0 text-slate-900 break-all">{user.email || <span className="text-slate-400">None</span>}</dd>
                    <dt className="text-slate-500">Mobile</dt><dd className="m-0 text-slate-900">{phone || <span className="text-slate-400">{ready ? 'None' : '…'}</span>}</dd>
                    <dt className="text-slate-500">Username</dt>
                    <dd className="m-0 text-slate-900 flex items-center gap-1.5">{user.username} <Lock size={13} className="text-slate-400" aria-label="Can’t be changed" /></dd>
                </dl>
            </Section>
        );
    }
    return (
        <Section title="Edit details">
            <form onSubmit={save} className="space-y-3" noValidate>
                {FIELDS.map(([k, label, type, auto]) => (
                    <div key={k}>
                        <label htmlFor={`acct-${k}`} className="block text-[13px] font-bold text-slate-600 mb-1">{label}</label>
                        <input id={`acct-${k}`} type={type} autoComplete={auto} value={form[k]} disabled={saving}
                            placeholder={k === 'phone' ? '09XX XXX XXXX' : undefined}
                            aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `acct-${k}-err` : undefined}
                            onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                            className={`w-full rounded-lg border px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-emerald-400/40 ${errors[k] ? 'border-red-400' : 'border-slate-300'}`} />
                        {errors[k] && <p id={`acct-${k}-err`} className="m-0 mt-1 text-[13px] text-red-700">{[].concat(errors[k])[0]}</p>}
                        {k === 'email' && form.email.trim() !== current.email && !errors.email && (
                            <p className="m-0 mt-1 text-[12.5px] text-slate-500">“Forgot password” and reset links will go to this address.</p>
                        )}
                    </div>
                ))}
                <p className="m-0 flex items-center gap-1.5 text-[12.5px] text-slate-500"><Lock size={13} /> The username <b>{user.username}</b> is their sign-in name and stays as it is.</p>
                <div className="flex gap-2 justify-end pt-1">
                    <button type="button" onClick={() => setEditing(false)} disabled={saving}
                        className="min-h-[44px] px-4 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold cursor-pointer hover:bg-slate-50">Cancel</button>
                    <button type="submit" disabled={saving}
                        className="min-h-[44px] px-5 rounded-lg border-none bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer inline-flex items-center gap-2 disabled:opacity-50">
                        {saving && <Loader2 size={15} className="animate-spin" />} Save details
                    </button>
                </div>
            </form>
        </Section>
    );
}

function Access({ role, isMe, onChange }) {
    const [pick, setPick] = useState(role);
    return (
        <Section title="Access">
            <div role="radiogroup" aria-label="Role" className="space-y-2">
                {ROLE_ORDER.map((r) => {
                    const on = pick === r;
                    return (
                        <button key={r} type="button" role="radio" aria-checked={on} disabled={isMe} onClick={() => setPick(r)}
                            className={`w-full text-left rounded-xl border px-3 py-2.5 cursor-pointer bg-white disabled:cursor-not-allowed ${on ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200 hover:border-slate-300'}`}>
                            <span className="flex items-center gap-2">
                                <span aria-hidden className={`w-4 h-4 rounded-full border-2 shrink-0 ${on ? 'border-emerald-600 bg-emerald-600 shadow-[inset_0_0_0_3px_#fff]' : 'border-slate-300'}`} />
                                <b className="text-sm text-slate-900">{ROLE_INFO[r].name}</b>
                                {r === role && <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">current</span>}
                            </span>
                            <span className="block mt-0.5 pl-6 text-[12.5px] text-slate-500 leading-snug">{ROLE_INFO[r].can}</span>
                        </button>
                    );
                })}
            </div>
            {isMe ? (
                <p className="mt-3 mb-0 text-[13px] text-slate-500">This is your own account. Another administrator has to change your role.</p>
            ) : (
                <button type="button" disabled={pick === role} onClick={() => onChange(pick)}
                    className="mt-3 w-full min-h-[44px] rounded-lg border-none bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer inline-flex items-center justify-center gap-2 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed">
                    <Shield size={16} /> {pick === role ? 'Pick a role to change it' : `Change to ${ROLE_INFO[pick].name}…`}
                </button>
            )}
        </Section>
    );
}

function ActionRow({ icon, title, text, button, onClick, disabledWhy, tone = 'plain' }) {
    const btn = tone === 'danger' ? 'border-red-300 text-red-700 hover:bg-red-50' : tone === 'good' ? 'border-emerald-300 text-emerald-700 hover:bg-emerald-50' : 'border-slate-300 text-slate-700 hover:bg-slate-50';
    return (
        <div className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0 border-t first:border-t-0 border-slate-100">
            <span className="shrink-0 w-9 h-9 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">{icon}</span>
            <div className="flex-1 min-w-[180px]">
                <div className="text-sm font-bold text-slate-900">{title}</div>
                <div className="text-[12.5px] text-slate-500 leading-snug">{disabledWhy || text}</div>
            </div>
            <button type="button" onClick={onClick} disabled={!!disabledWhy}
                className={`min-h-[40px] px-3.5 rounded-lg border bg-white text-sm font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${btn}`}>
                {button}
            </button>
        </div>
    );
}

function Security({ user, s, isMe, onAsk }) {
    return (
        <Section title="Security & status">
            <ActionRow icon={<KeyRound size={17} />} title="Password" button="Send reset link" onClick={() => onAsk('reset')}
                text={`Emails ${user.email} a one-time link to choose a new password. You never see it.`}
                disabledWhy={!user.email ? 'Add an email under Details first.' : !user.is_active ? 'Re-activate the account first.' : ''} />
            <ActionRow icon={<LogOut size={17} />} title="Sessions" button="Sign out everywhere" onClick={() => onAsk('signout')}
                text={`Ends every sign-in on every device; the password stays the same.${s?.signed_out_everywhere_at ? ` Last done ${fmtWhen(s.signed_out_everywhere_at)}.` : ''}`}
                disabledWhy={isMe ? 'For your own account, use My account → Sign out everywhere.' : ''} />
            <ActionRow icon={<Power size={17} />} title="Account status"
                tone={user.is_active ? 'danger' : 'good'} button={user.is_active ? 'Deactivate' : 'Re-activate'}
                onClick={() => onAsk(user.is_active ? 'deactivate' : 'activate')}
                text={user.is_active ? 'They can sign in. Deactivating signs them out and keeps their records.' : 'They can’t sign in until re-activated.'}
                disabledWhy={isMe ? 'You can’t deactivate your own account.' : ''} />
        </Section>
    );
}

// History: the look of each kind of row, and the filters
const HISTORY_ICON = {
    user_added: UserPlus, role_changed: Shield, account_disabled: Power, account_enabled: Power,
    details_changed: Pencil, reset_link_sent: KeyRound, password_reset: KeyRound, password_changed: KeyRound,
    email_changed: Pencil, signed_out_everywhere: LogOut,
    order: ShoppingBag, booking: Calendar, clock_in: Clock, clock_out: CheckCircle, delivery: Truck, cash_handover: Banknote,
};
const GROUP_LOOK = {
    account: { label: 'Account change', dot: 'bg-purple-100 text-purple-700' },
    actions: { label: 'Their action', dot: 'bg-sky-100 text-sky-700' },
    records: { label: null, dot: 'bg-slate-100 text-slate-600' },
};
const SHOW = [['all', 'All'], ['account', 'Account changes'], ['actions', 'Their actions'], ['records', 'Orders & work']];
const EMPTY = {
    all: 'Nothing recorded for this account yet.',
    account: 'No changes made to this account yet.',
    actions: 'They haven’t made any recorded changes.',
    records: 'No orders, bookings or shifts yet.',
};

// "Today" / "Yesterday" / "Nov 19, 2026": the day headers in the timeline
const dayLabel = (iso) => {
    const d = new Date(iso);
    const today = new Date();
    const yesterday = new Date(today.getTime() - 86400000);
    if (d.toDateString() === today.toDateString()) return 'Today';
    if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return fmtDay(iso);
};

function History({ userId, version }) {
    const [show, setShow] = useState('all');
    // First page per (account, filter, version): a change made in the panel shows up here at once
    const key = `${userId}:${show}:${version}`;
    const [state, setState] = useState({ key: null, rows: [], next: null, error: null });
    const [loadingMore, setLoadingMore] = useState(false);
    useEffect(() => {
        let live = true;
        getUserHistory(userId, { show })
            .then(res => live && setState({ key, rows: res.results, next: res.next, error: null }))
            .catch(err => live && setState({ key, rows: [], next: null, error: err.message }));
        return () => { live = false; };
    }, [key, userId, show]);
    const loading = state.key !== key;

    const more = async () => {
        setLoadingMore(true);
        try {
            const res = await getUserHistory(userId, { show, cursor: state.next });
            setState(prev => (prev.key === key ? { ...prev, rows: [...prev.rows, ...res.results], next: res.next } : prev));
        } catch (err) {
            setState(prev => ({ ...prev, error: err.message }));
        } finally {
            setLoadingMore(false);
        }
    };

    let lastDay = null;
    return (
        <Section title="History" action={
            <Link to="/admin-activity" className="text-[13px] font-semibold text-emerald-700 hover:underline">Full activity log →</Link>
        }>
            <div role="group" aria-label="Show" className="flex gap-1.5 overflow-x-auto pb-1 mb-3 -mx-1 px-1">
                {SHOW.map(([k, label]) => (
                    <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)}
                        className={`shrink-0 min-h-[36px] px-3 rounded-full border text-[13px] font-semibold cursor-pointer ${show === k ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'}`}>
                        {label}
                    </button>
                ))}
            </div>
            {loading ? (
                <p className="m-0 flex items-center gap-2 text-sm text-slate-500"><Loader2 size={15} className="animate-spin" /> Loading…</p>
            ) : state.error && !state.rows.length ? (
                <p className="m-0 flex items-center gap-2 text-sm text-red-700"><XCircle size={15} /> {state.error}</p>
            ) : !state.rows.length ? (
                <p className="m-0 flex items-center gap-2 text-sm text-slate-500"><Info size={15} /> {EMPTY[show]}</p>
            ) : (
                <>
                    <ol className="m-0 p-0 list-none">
                        {state.rows.map((r, i) => {
                            const day = dayLabel(r.at);
                            const header = day !== lastDay;
                            lastDay = day;
                            const look = GROUP_LOOK[r.group] || GROUP_LOOK.records;
                            const Icon = HISTORY_ICON[r.type] || ScrollText;
                            return (
                                <li key={r.key}>
                                    {header && <h4 className={`m-0 ${i ? "mt-2" : ""} mb-2 text-[12px] font-bold text-slate-400 uppercase tracking-wide`}>{day}</h4>}
                                    <div className="flex gap-3 pb-3">
                                        <span className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${look.dot}`}><Icon size={15} /></span>
                                        <div className="min-w-0 flex-1">
                                            <div className="text-[13.5px] text-slate-800 leading-snug break-words">{r.text}</div>
                                            {r.reason && <div className="mt-0.5 text-[13px] text-slate-600 italic break-words">Reason: {r.reason}</div>}
                                            <div className="mt-0.5 text-[12px] text-slate-400">
                                                {new Date(r.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                                                {r.group === 'account' && r.by && <> · by <b className="font-semibold text-slate-500">{r.by}</b></>}
                                                {look.label && show === 'all' && <> · {look.label}</>}
                                            </div>
                                        </div>
                                    </div>
                                </li>
                            );
                        })}
                    </ol>
                    {state.error && <p className="m-0 mb-2 text-[13px] text-red-700">{state.error}</p>}
                    {state.next && (
                        <button type="button" onClick={more} disabled={loadingMore}
                            className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-semibold cursor-pointer hover:bg-slate-50 inline-flex items-center justify-center gap-2 disabled:opacity-60">
                            {loadingMore && <Loader2 size={14} className="animate-spin" />} Show older
                        </button>
                    )}
                </>
            )}
        </Section>
    );
}
