import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { listUsersPage, createUser, updateUser, getUserSummary, sendUserResetLink, signOutUserEverywhere } from '../services/api';
import { Users, Plus, CheckCircle, XCircle, Search, Loader2, ChevronRight, AlertTriangle, ArrowRight } from 'lucide-react';
import { useIsPhone } from './ui/useMediaQuery';
import ConfirmDialog from './ui/ConfirmDialog';
import AccountPanel from './AccountPanel';
import RoleBadge from './RoleBadge';
import { ROLE_INFO, roleOf, nameOf, plural, fmtDay, fmtWhen, pesoAmount } from './accountShared';

// Staff first: they are the accounts the owner actually manages; customers are many
const GROUPS = [
    ['staff', 'Staff', (u) => !u.closed && roleOf(u) !== 'CUSTOMER'],
    ['customers', 'Customers', (u) => !u.closed && roleOf(u) === 'CUSTOMER'],
    ['all', 'All', (u) => !u.closed],
    // Customers who closed their account (My account → Privacy): only what the business kept
    ['closed', 'Closed', (u) => !!u.closed],
];

const keptText = (r) => [[r.orders, 'order'], [r.bookings, 'booking'], [r.reviews, 'review']]
    .filter(([n]) => n > 0).map(([n, w]) => `${n} ${w}${n === 1 ? '' : 's'}`).join(' · ') || 'Nothing kept';

/* Closed accounts: who it was is gone (erased at the customer's request); the records the business must keep
   remain, so the owner can still answer "what happened to order #…" and the totals stay right. Read-only. */
function ClosedAccounts({ rows, isPhone }) {
    const note = (
        <p style={{ margin: '0 0 12px', padding: '10px 14px', borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0',
            color: '#475569', fontSize: 13.5, lineHeight: 1.5 }}>
            These customers closed their account. Their name, email, mobile number and addresses were erased; their orders,
            bookings, payments and reviews stay as business records. A closed account can't be re-activated, edited or deleted.
        </p>
    );
    if (!rows.length) {
        return <>{note}<p style={{ padding: 24, color: '#64748b', textAlign: 'center', margin: 0, border: '1px solid #e2e8f0', borderRadius: 12 }}>No closed accounts.</p></>;
    }
    if (isPhone) {
        return (
            <>
                {note}
                <ul style={{ listStyle: 'none', margin: 0, padding: 0, border: '1px solid #e2e8f0', borderRadius: 12, overflow: 'hidden', background: '#ffffff' }}>
                    {rows.map((r, i) => (
                        <li key={r.id} style={{ borderTop: i ? '1px solid #f1f5f9' : 'none', padding: '12px 14px' }}>
                            <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                                <b style={{ color: '#1e293b', fontSize: 15 }}>Closed account #{r.id}</b>
                                <span style={{ color: '#0f766e', fontWeight: 700, fontSize: 14 }}>{pesoAmount(r.paid_total)}</span>
                            </span>
                            <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: '#64748b' }}>Closed {fmtDay(r.closed_at)} · joined {fmtDay(r.date_joined)}</span>
                            <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: '#475569' }}>{keptText(r)}</span>
                        </li>
                    ))}
                </ul>
            </>
        );
    }
    const th = { padding: '14px 16px', color: '#475569', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid #e2e8f0', fontWeight: 700 };
    const td = { padding: '14px 16px', borderBottom: '1px solid #f1f5f9', color: '#334155', fontSize: 14 };
    return (
        <>
            {note}
            <div className="rs-scroll-x" style={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <table style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead style={{ background: '#f8fafc' }}>
                        <tr><th style={th}>Account</th><th style={th}>Closed</th><th style={th}>Joined</th><th style={th}>Records kept</th><th style={{ ...th, textAlign: 'right' }}>Paid in total</th></tr>
                    </thead>
                    <tbody>
                        {rows.map(r => (
                            <tr key={r.id}>
                                <td style={{ ...td, fontWeight: 700, color: '#1e293b' }}>Closed account #{r.id}</td>
                                <td style={{ ...td, whiteSpace: 'nowrap' }}>{fmtDay(r.closed_at)}</td>
                                <td style={{ ...td, whiteSpace: 'nowrap', color: '#64748b' }}>{fmtDay(r.date_joined)}</td>
                                <td style={td}>{keptText(r)}</td>
                                <td style={{ ...td, textAlign: 'right', fontWeight: 700, color: '#0f766e' }}>{pesoAmount(r.paid_total)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </>
    );
}

/* The warnings in a confirm: open work and cash tied to the account (GET users/:id/summary/). Warn only:
   the owner can still go ahead. Crew warnings show when they stop being crew (deactivated or moved to another role).
   signsOut: the account's sign-ins end (deactivate, sign out everywhere). The app then clears the crew phone's
   offline data (AuthContext clearSession → clearCrewOffline), so actions the phone hasn't sent yet are lost. */
function ImpactNotes({ impact, losesCrew = false, deactivating = false, signsOut = deactivating }) {
    if (impact.loading) {
        return <p className="mt-3 flex items-center gap-2 text-slate-500 text-[13.5px]"><Loader2 size={15} className="animate-spin" /> Checking open work for this account…</p>;
    }
    if (impact.error) {
        return <p className="mt-3 text-[13.5px] text-amber-800">Couldn’t check open work for this account ({impact.error}). You can still continue.</p>;
    }
    const d = impact.data;
    if (!d) return null;
    const notes = [];
    const unsent = signsOut ? (d.crew?.sync?.waiting || 0) : 0;
    if (unsent) {
        notes.push([`Their phone last reported ${plural(unsent, 'action')} not sent yet${d.crew.sync.at ? ` (${fmtWhen(d.crew.sync.at)})` : ''}. `
            + 'Signing them out deletes those from the phone for good. If you can, wait until they have signal and it shows “Up to date”.']);
    }
    const crew = losesCrew && d.crew;
    if (crew?.upcoming_jobs) notes.push([`${plural(crew.upcoming_jobs, 'upcoming job')} assigned to them will stay assigned.`, '/staff-dashboard?tab=bookings', 'Reassign in Bookings']);
    if (crew?.deliveries) notes.push([`${plural(crew.deliveries, 'delivery')} assigned to them ${crew.deliveries === 1 ? 'is' : 'are'} not done yet.`, '/staff-dashboard?tab=orders', 'Reassign in Orders']);
    if (crew?.cash_held?.orders) notes.push([`They still hold ${pesoAmount(crew.cash_held.total)} of cash-on-delivery money from ${plural(crew.cash_held.orders, 'order')}.`, '/staff-dashboard?tab=cash', 'Count it in under Cash']);
    const openOwn = [d.orders.open && plural(d.orders.open, 'open order'), d.bookings.open && plural(d.bookings.open, 'open booking')].filter(Boolean);
    if (openOwn.length && deactivating) {
        notes.push([`They have ${openOwn.join(' and ')}. The office keeps working on ${d.orders.open + d.bookings.open > 1 ? 'them' : 'it'}, but they can’t sign in to follow along.`]);
    }
    if (!notes.length) return null;
    return (
        <ul className="mt-3 list-none p-0 m-0 space-y-2">
            {notes.map(([text, to, label]) => (
                <li key={text} className="flex gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[13.5px] text-amber-900">
                    <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
                    <span>{text}{to && <> <Link to={to} className="font-bold text-amber-900 underline whitespace-nowrap">{label} →</Link></>}</span>
                </li>
            ))}
        </ul>
    );
}

/* The confirms, by risk:
     activate, reset link  plain confirm
     sign out everywhere   what happens (password stays) + optional reason
     deactivate            consequences + open-work warnings + optional reason (saved in the Activity Log)
     role change           from → to, what the new role can do, warnings; granting or removing System Administrator
                           also asks for the username to be typed */
function AccountConfirm({ confirm, impact, busy, onConfirm, onCancel }) {
    const { kind, user, toRole } = confirm;
    const name = nameOf(user);
    const first = user.first_name || user.username;
    const reason = { label: 'Reason (optional, saved in the Activity Log)', placeholder: 'e.g. Resigned, on leave, duplicate account' };

    if (kind === 'reset') {
        return (
            <ConfirmDialog open title={`Email ${name} a reset link?`} tone="primary" confirmLabel="Send reset link" busy={busy}
                onConfirm={onConfirm} onCancel={onCancel}>
                A one-time link goes to <b className="break-all">{user.email}</b>. They choose the new password themselves; you
                never see it. Their current password keeps working until they use the link.
            </ConfirmDialog>
        );
    }
    if (kind === 'signout') {
        return (
            <ConfirmDialog open title={`Sign ${name} out everywhere?`} confirmLabel={`Sign ${first} out`} busy={busy}
                onConfirm={onConfirm} onCancel={onCancel}>
                <ul className="m-0 pl-5 space-y-1">
                    <li>Every phone and computer they’re signed in on is signed out right away.</li>
                    <li>Their password stays the same, so they can sign in again.</li>
                    <li>Use it for a lost phone, or so a role change shows at once.</li>
                </ul>
                <ImpactNotes impact={impact} signsOut />
            </ConfirmDialog>
        );
    }

    if (kind === 'activate') {
        return (
            <ConfirmDialog open title={`Re-activate ${name}?`} tone="primary" confirmLabel={`Re-activate ${first}`} busy={busy}
                reason={reason} onConfirm={onConfirm} onCancel={onCancel}>
                They’ll be able to sign in again with their existing password, as <b>{ROLE_INFO[roleOf(user)]?.name}</b>.
            </ConfirmDialog>
        );
    }
    if (kind === 'deactivate') {
        return (
            <ConfirmDialog open title={`Deactivate ${name}?`} confirmLabel={`Deactivate ${first}`} busy={busy}
                reason={reason} onConfirm={onConfirm} onCancel={onCancel}>
                <ul className="m-0 pl-5 space-y-1">
                    <li>They’re signed out on every device right away.</li>
                    <li>They can’t sign in until you re-activate the account.</li>
                    <li>Their orders, bookings and history stay on record.</li>
                </ul>
                <ImpactNotes impact={impact} losesCrew deactivating />
            </ConfirmDialog>
        );
    }
    const from = roleOf(user);
    const owner = from === 'SUPER_ADMIN' || toRole === 'SUPER_ADMIN';
    return (
        <ConfirmDialog open title={`Change ${name}’s role?`} tone={owner || toRole === 'CUSTOMER' ? 'danger' : 'primary'}
            confirmLabel={`Make ${first} ${ROLE_INFO[toRole].name}`} busy={busy}
            requireText={owner ? user.username : ''} onConfirm={onConfirm} onCancel={onCancel}>
            <p className="m-0 flex items-center gap-2 flex-wrap">
                <RoleBadge role={from} /> <ArrowRight size={16} className="text-slate-400" /> <RoleBadge role={toRole} />
            </p>
            <p className="mt-3 mb-0"><b>{ROLE_INFO[toRole].name}:</b> {ROLE_INFO[toRole].can}</p>
            {toRole === 'SUPER_ADMIN' && (
                <p className="mt-2 mb-0 font-semibold text-red-700">This gives full control of the business, including adding, removing and deactivating other administrators.</p>
            )}
            {from === 'SUPER_ADMIN' && (
                <p className="mt-2 mb-0 font-semibold text-red-700">They lose access to user accounts, roles and the Activity Log.</p>
            )}
            <p className="mt-2 mb-0 text-slate-500 text-[13.5px]">The server applies it right away. Their app shows the new menus after a refresh or their next sign-in.</p>
            <ImpactNotes impact={impact} losesCrew={from === 'FIELD_CREW'} />
        </ConfirmDialog>
    );
}

const ManageUsers = () => {
    const { user: currentUser } = useAuth();
    const isMe = (u) => !!currentUser && String(u?.id) === String(currentUser.user_id);
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [params, setParams] = useSearchParams();
    const group = GROUPS.some(([k]) => k === params.get('group')) ? params.get('group') : 'staff';
    const isPhone = useIsPhone();
    
    // Modal states
    const [modalOpen, setModalOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState(null);
    const [formData, setFormData] = useState({
        fullName: '',
        username: '',
        email: '',
        password: '',
        role: 'CUSTOMER'
    });

    // The account open in the side panel (AccountPanel); panelVersion goes up after each change so it reloads
    const [selectedUser, setSelectedUser] = useState(null);
    const [panelVersion, setPanelVersion] = useState(0);
    const [toasts, setToasts] = useState([]);
    
    const showToast = (msg, type = 'success') => {
        const id = Date.now();
        setToasts(prev => [...prev, { id, msg, type }]);
        setTimeout(() => {
            setToasts(prev => prev.filter(t => t.id !== id));
        }, 4000);
    };

    // The server pages the accounts (30 at a time) and counts each tab, so the owner's phone doesn't
    // download every customer (UserViewSet.list ?page=&group=&q=)
    const [counts, setCounts] = useState({ staff: 0, customers: 0, all: 0, closed: 0 });
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [query, setQuery] = useState('');
    useEffect(() => {
        const t = setTimeout(() => setQuery(searchTerm), 300);
        return () => clearTimeout(t);
    }, [searchTerm]);

    const fetchUsers = async () => {
        try {
            setLoading(true);
            setError(null);
            const data = await listUsersPage({ group, q: query, page: 1 });
            setUsers(data.results);
            setCounts(data.counts);
            setHasMore(data.has_more);
            setPage(1);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };
    const loadMore = async () => {
        setLoadingMore(true);
        try {
            const data = await listUsersPage({ group, q: query, page: page + 1 });
            setUsers(prev => [...prev, ...data.results.filter(u => !prev.some(p => p.id === u.id))]);
            setHasMore(data.has_more);
            setPage(page + 1);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoadingMore(false);
        }
    };

    useEffect(() => {
        fetchUsers();
    }, [group, query]); // eslint-disable-line react-hooks/exhaustive-deps -- a new tab or search starts from page 1

    // Every status, role or security change goes through a confirm (ConfirmDialog):
    // { kind: 'deactivate'|'activate'|'role'|'reset'|'signout', user, toRole }
    const [confirm, setConfirm] = useState(null);
    const [confirmBusy, setConfirmBusy] = useState(false);
    const [impact, setImpact] = useState({ loading: false, data: null, error: null });
    const impactReq = useRef(0);

    const askConfirm = (next) => {
        setConfirm(next);
        const req = ++impactReq.current;
        if (next.kind === 'activate' || next.kind === 'reset') { setImpact({ loading: false, data: null, error: null }); return; }
        setImpact({ loading: true, data: null, error: null });
        getUserSummary(next.user.id)
            .then(data => req === impactReq.current && setImpact({ loading: false, data, error: null }))
            .catch(err => req === impactReq.current && setImpact({ loading: false, data: null, error: err.message }));
    };
    const closeConfirm = () => { if (!confirmBusy) setConfirm(null); };

    const patchLocal = (id, fields) => {
        setUsers(prev => prev.map(u => u.id === id ? { ...u, ...fields } : u));
        setSelectedUser(prev => (prev && prev.id === id ? { ...prev, ...fields } : prev));
        setPanelVersion(v => v + 1);
    };

    const handleToggleStatus = (userObj) => {
        if (isMe(userObj)) {
            showToast("You can't deactivate your own account.", 'error');
            return;
        }
        askConfirm({ kind: userObj.is_active ? 'deactivate' : 'activate', user: userObj });
    };

    const runConfirm = async ({ reason }) => {
        const { kind, user: target, toRole } = confirm;
        setConfirmBusy(true);
        try {
            if (kind === 'role') {
                const res = await updateUser(target.id, { role: toRole, reason });
                patchLocal(target.id, { is_staff: res.is_staff, is_superuser: res.is_superuser, role: res.role });
                showToast(`${nameOf(target)} is now ${ROLE_INFO[res.role]?.name || res.role}.`);
            } else if (kind === 'reset') {
                const res = await sendUserResetLink(target.id);
                showToast(res.message || 'Reset link sent.');
            } else if (kind === 'signout') {
                await signOutUserEverywhere(target.id);
                setPanelVersion(v => v + 1);
                showToast(`${nameOf(target)} was signed out on every device.`);
            } else {
                const active = kind === 'activate';
                await updateUser(target.id, { is_active: active, reason });
                patchLocal(target.id, { is_active: active });
                showToast(active ? `${nameOf(target)} can sign in again.` : `${nameOf(target)} was deactivated and signed out.`);
            }
            setConfirmBusy(false);
            setConfirm(null);
        } catch (err) {
            setConfirmBusy(false);
            showToast(err.message || 'Could not save the change.', 'error');
        }
    };

    const handleOpenEditModal = (userObj) => setSelectedUser(userObj);

    const handleInputChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    const handleOpenModal = () => {
        setFormData({
            fullName: '',
            username: '',
            email: '',
            password: '',
            role: 'CUSTOMER'
        });
        setFormError(null);
        setModalOpen(true);
    };

    const handleCloseModal = () => {
        setModalOpen(false);
    };

    const handleCreateAccount = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        setFormError(null);

        if (!formData.username.trim()) {
            setFormError("Username is required.");
            setSubmitting(false);
            return;
        }

        // Split fullName into first_name and last_name
        const nameParts = formData.fullName.trim().split(/\s+/);
        const firstName = nameParts[0] || '';
        const lastName = nameParts.slice(1).join(' ') || '';

        try {
            await createUser({
                username: formData.username.trim(),
                first_name: firstName,
                last_name: lastName,
                email: formData.email,
                password: formData.password,
                role: formData.role,
                input_role: formData.role.toLowerCase() === 'super_admin' ? 'admin' : (formData.role.toLowerCase() === 'customer' ? 'customer' : 'staff'),
                input_staff_role: formData.role
            });
            
            // Reload user list and close modal
            await fetchUsers();
            setModalOpen(false);
        } catch (err) {
            setFormError(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    // The server already searched and picked the tab's accounts; a role changed here may move out of it
    const filteredUsers = users.filter(GROUPS.find(([k]) => k === group)[2]);
    const shownUsers = filteredUsers;
    const setGroup = (k) => {
        setParams(prev => {
            const next = new URLSearchParams(prev);
            if (k === 'staff') next.delete('group'); else next.set('group', k);
            return next;
        }, { replace: true });
    };

    return (
        <div style={{ backgroundColor: '#f1f5f9', minHeight: '100%', padding: 'clamp(0px, 3vw - 8px, 40px)', fontFamily: "'Inter', sans-serif" }}>
            {/* Modal */}
            {modalOpen && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    width: '100vw',
                    height: '100vh',
                    backgroundColor: 'rgba(15, 23, 42, 0.4)',
                    backdropFilter: 'blur(4px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 1000,
                }}>
                    <div style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '16px',
                        width: '100%',
                        maxWidth: '450px',
                        padding: 'clamp(16px, 4vw, 32px)',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                        border: '1px solid #e2e8f0',
                        animation: 'modal-in 0.2s ease-out'
                    }}>
                        <style>{`
                            @keyframes modal-in {
                                from { opacity: 0; transform: scale(0.95) translateY(10px); }
                                to { opacity: 1; transform: scale(1) translateY(0); }
                            }
                        `}</style>
                        <h3 style={{ color: '#1e293b', fontSize: '20px', fontWeight: '800', margin: '0 0 8px 0' }}>Add New Account</h3>
                        <p style={{ color: '#64748b', fontSize: '14px', margin: '0 0 24px 0' }}>Create a new staff or customer account.</p>

                        {formError && (
                            <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fca5a5', color: '#b91c1c', padding: '12px', borderRadius: '8px', fontSize: '13px', fontWeight: '500', marginBottom: '20px' }}>
                                {formError}
                            </div>
                        )}

                        <form onSubmit={handleCreateAccount} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#475569', marginBottom: '6px' }}>Full Name</label>
                                <input
                                    type="text"
                                    name="fullName"
                                    required
                                    value={formData.fullName}
                                    onChange={handleInputChange}
                                    style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', outline: 'none', color: '#1e293b' }}
                                />
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#475569', marginBottom: '6px' }}>Username</label>
                                <input
                                    type="text"
                                    name="username"
                                    required
                                    value={formData.username}
                                    onChange={handleInputChange}
                                    style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', outline: 'none', color: '#1e293b' }}
                                />
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#475569', marginBottom: '6px' }}>Email Address</label>
                                <input
                                    type="email"
                                    name="email"
                                    required
                                    value={formData.email}
                                    onChange={handleInputChange}
                                    style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', outline: 'none', color: '#1e293b' }}
                                />
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#475569', marginBottom: '6px' }}>Password</label>
                                <input
                                    type="password"
                                    name="password"
                                    required
                                    value={formData.password}
                                    onChange={handleInputChange}
                                    style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', outline: 'none', color: '#1e293b' }}
                                />
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#475569', marginBottom: '6px' }}>Account Role</label>
                                <select
                                    name="role"
                                    value={formData.role}
                                    onChange={handleInputChange}
                                    style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', outline: 'none', color: '#1e293b', backgroundColor: '#ffffff', cursor: 'pointer' }}
                                >
                                    <option value="CUSTOMER">Customer (Read-Only Portal)</option>
                                    <option value="FIELD_CREW">Field Crew (Mobile Execution)</option>
                                    <option value="OFFICE_ADMIN">Office Staff (Operations & Dispatch)</option>
                                    <option value="SUPER_ADMIN">System Administrator (Full Access)</option>
                                </select>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '16px' }}>
                                <button
                                    type="button"
                                    onClick={handleCloseModal}
                                    disabled={submitting}
                                    style={{ padding: '10px 20px', border: '1px solid #cbd5e1', borderRadius: '8px', background: '#ffffff', color: '#475569', fontWeight: '600', fontSize: '14px', cursor: 'pointer', transition: 'background 0.2s' }}
                                    onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
                                    onMouseLeave={e => e.currentTarget.style.background = '#ffffff'}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    style={{ padding: '10px 20px', border: 'none', borderRadius: '8px', background: '#10b981', color: '#ffffff', fontWeight: '700', fontSize: '14px', cursor: 'pointer', transition: 'background 0.2s', boxShadow: '0 4px 14px rgba(16,185,129,0.25)', display: 'flex', alignItems: 'center', gap: '6px' }}
                                    onMouseEnter={e => e.currentTarget.style.background = '#059669'}
                                    onMouseLeave={e => e.currentTarget.style.background = '#10b981'}
                                >
                                    {submitting ? 'Creating...' : 'Create Account'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <div style={{ 
                maxWidth: '1200px', 
                margin: '0 auto', 
                backgroundColor: '#ffffff', 
                borderRadius: '16px', 
                padding: 'clamp(16px, 4vw, 32px)',
                boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.01)'
            }}>
                {/* Header / Hero */}
                <div className="rs-wrap" style={{ 
                    display: 'flex', 
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '32px'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                        <Users size={36} color="#10b981" style={{ marginRight: '16px', flexShrink: 0 }} />
                        <div>
                            <h1 style={{ color: '#1e293b', fontSize: 'clamp(22px, 5vw, 28px)', margin: '0 0 4px 0', fontWeight: '800' }}>User Management</h1>
                            <p style={{ color: '#64748b', margin: 0, fontSize: '15px' }}>Manage administrative, staff, and customer accounts</p>
                        </div>
                    </div>
                    <button
                        onClick={handleOpenModal}
                        className="rs-full-sm"
                        style={{
                            padding: '12px 24px',
                            cursor: 'pointer',
                            background: '#10b981',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '8px',
                            fontWeight: '700',
                            fontSize: '15px',
                            transition: 'all 0.2s',
                            boxShadow: '0 4px 14px rgba(16,185,129,0.3)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px'
                        }}
                        onMouseEnter={e => { e.currentTarget.style.background = '#059669'; e.currentTarget.style.boxShadow = '0 6px 20px rgba(16,185,129,0.45)'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = '#10b981'; e.currentTarget.style.boxShadow = '0 4px 14px rgba(16,185,129,0.3)'; }}
                    >
                        <Plus size={18} /> Add New Account
                    </button>
                </div>

                {/* Search Bar / Filter Panel */}
                <div style={{ position: 'relative', marginBottom: '24px', maxWidth: '400px' }}>
                    <Search size={18} color="#94a3b8" style={{ position: 'absolute', top: '50%', left: '14px', transform: 'translateY(-50%)' }} />
                    <input
                        type="text"
                        placeholder="Search users by name, email, or username..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        style={{
                            width: '100%',
                            padding: '12px 16px 12px 42px',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            fontSize: '14px',
                            outline: 'none',
                            color: '#334155',
                            transition: 'all 0.2s',
                            fontFamily: 'inherit'
                        }}
                        onFocus={e => e.currentTarget.style.borderColor = '#10b981'}
                        onBlur={e => e.currentTarget.style.borderColor = '#cbd5e1'}
                    />
                </div>

                <div role="tablist" aria-label="Accounts" style={{ display: 'flex', gap: 8, marginBottom: 16, overflowX: 'auto' }}>
                    {GROUPS.map(([k, label]) => {
                        const on = group === k;
                        return (
                            <button key={k} role="tab" aria-selected={on} onClick={() => setGroup(k)}
                                // Phones: the tab row scrolls sideways; keep the chosen tab (e.g. Closed) in view
                                ref={on ? (el) => el?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) : undefined}
                                style={{ flexShrink: 0, minHeight: 44, padding: '0 16px', borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit',
                                    fontSize: 14, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 8,
                                    border: `1px solid ${on ? '#0f172a' : '#e2e8f0'}`, background: on ? '#0f172a' : '#ffffff', color: on ? '#ffffff' : '#475569' }}>
                                {label}
                                <span style={{ fontSize: 12, fontWeight: 700, padding: '1px 8px', borderRadius: 999,
                                    background: on ? 'rgba(255,255,255,0.2)' : '#f1f5f9', color: on ? '#ffffff' : '#475569' }}>{counts[k]}</span>
                            </button>
                        );
                    })}
                </div>

                {loading ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '60px 0', gap: '12px' }}>
                        <Loader2 size={36} color="#10b981" style={{ animation: 'spin 1s linear infinite' }} />
                        <span style={{ color: '#64748b', fontSize: '15px', fontWeight: '500' }}>Loading accounts...</span>
                        <style>{`
                            @keyframes spin {
                                from { transform: rotate(0deg); }
                                to { transform: rotate(360deg); }
                            }
                        `}</style>
                    </div>
                ) : error ? (
                    <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fca5a5', color: '#b91c1c', padding: '16px', borderRadius: '12px', textAlign: 'center' }}>
                        <p style={{ margin: '0 0 12px 0', fontWeight: '700' }}>Failed to load users</p>
                        <p style={{ margin: 0, fontSize: '14px' }}>{error}</p>
                    </div>
                ) : group === 'closed' ? (
                    <ClosedAccounts rows={shownUsers} isPhone={isPhone} />
                ) : isPhone ? (
                    filteredUsers.length === 0 ? (
                        <p style={{ padding: 24, color: '#64748b', textAlign: 'center', margin: 0, border: '1px solid #e2e8f0', borderRadius: 12 }}>No matching accounts found.</p>
                    ) : (
                        <ul style={{ listStyle: 'none', margin: 0, padding: 0, border: '1px solid #e2e8f0', borderRadius: 12, overflow: 'hidden', background: '#ffffff' }}>
                            {shownUsers.map((item, i) => (
                                <li key={item.id} style={{ borderTop: i ? '1px solid #f1f5f9' : 'none' }}>
                                    <button onClick={() => handleOpenEditModal(item)}
                                        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', background: 'transparent',
                                            border: 'none', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', minHeight: 64 }}>
                                        <span style={{ flex: 1, minWidth: 0 }}>
                                            <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                                <b style={{ color: '#1e293b', fontSize: 15 }}>{nameOf(item)}</b>
                                                <RoleBadge role={roleOf(item)} />
                                                {!item.is_active && <span style={{ fontSize: 12, fontWeight: 700, color: '#b91c1c' }}>Deactivated</span>}
                                            </span>
                                            <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                {item.email || `@${item.username}`}
                                            </span>
                                        </span>
                                        <ChevronRight size={18} color="#94a3b8" style={{ flexShrink: 0 }} />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )
                ) : (
                    // Columns by the card's own width (container queries), not the window's: beside the sidebar a
                    // 1366 px laptop left too little room and "Deactivate" was pushed out of sight. User ID shows
                    // from 1000 px of card, Date Created from 900 px; Action is pinned to the right edge.
                    <div className="rs-scroll-x @container" style={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                        {filteredUsers.length === 0 ? (
                            <p style={{ padding: 'clamp(16px, 4vw, 32px)', color: '#64748b', textAlign: 'center', margin: 0 }}>No matching accounts found.</p>
                        ) : (
                            <table style={{ width: '100%', minWidth: '760px', borderCollapse: 'collapse', textAlign: 'left' }}>
                                <thead>
                                    <tr style={{ background: '#f8fafc' }}>
                                        <th className="hidden @min-[1000px]:table-cell" style={{ padding: '14px 16px', color: '#475569', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid #e2e8f0', fontWeight: '700' }}>User ID</th>
                                        <th style={{ padding: '14px 16px', color: '#475569', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid #e2e8f0', fontWeight: '700' }}>Name</th>
                                        <th style={{ padding: '14px 16px', color: '#475569', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid #e2e8f0', fontWeight: '700' }}>Email</th>
                                        <th style={{ padding: '14px 16px', color: '#475569', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid #e2e8f0', fontWeight: '700' }}>Role</th>
                                        <th style={{ padding: '14px 16px', color: '#475569', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid #e2e8f0', fontWeight: '700' }}>Status</th>
                                        <th className="hidden @min-[900px]:table-cell" style={{ padding: '14px 16px', color: '#475569', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid #e2e8f0', fontWeight: '700' }}>Date Created</th>
                                        <th style={{ padding: '14px 16px', color: '#475569', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid #e2e8f0', fontWeight: '700', position: 'sticky', right: 0, background: 'inherit' }}>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {shownUsers.map((item) => {
                                        return (
                                            <tr 
                                                key={item.id} 
                                                onClick={() => handleOpenEditModal(item)}
                                                style={{ background: '#ffffff', transition: 'background 0.2s', cursor: 'pointer' }} 
                                                onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'} 
                                                onMouseLeave={e => e.currentTarget.style.background = '#ffffff'}
                                            >
                                                <td className="hidden @min-[1000px]:table-cell" style={{ padding: '14px 16px', color: '#475569', borderBottom: '1px solid #f1f5f9', fontWeight: '600' }}>{item.id}</td>
                                                <td style={{ padding: '14px 16px', color: '#1e293b', borderBottom: '1px solid #f1f5f9', fontWeight: '700' }}>
                                                    {nameOf(item)}
                                                </td>
                                                <td style={{ padding: '14px 16px', color: '#334155', borderBottom: '1px solid #f1f5f9', fontWeight: '500', overflowWrap: 'anywhere' }}>{item.email || '-'}</td>
                                                <td style={{ padding: '14px 16px', borderBottom: '1px solid #f1f5f9' }}>
                                                    <RoleBadge role={roleOf(item)} />
                                                </td>
                                                <td style={{ padding: '14px 16px', borderBottom: '1px solid #f1f5f9' }}>
                                                    {item.is_active ? (
                                                        <span className="inline-flex items-center gap-x-1.5 rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-green-700 border border-green-200/50">
                                                            Active
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-x-1.5 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 border border-red-200/50">
                                                            Deactivated
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="hidden @min-[900px]:table-cell" style={{ padding: '14px 16px', color: '#64748b', borderBottom: '1px solid #f1f5f9', fontSize: '13.5px', whiteSpace: 'nowrap' }}>
                                                    {new Date(item.date_joined).toLocaleDateString()}
                                                </td>
                                                {/* Pinned right; takes the row's hover colour so it never looks detached */}
                                                <td style={{ padding: '14px 16px', borderBottom: '1px solid #f1f5f9', position: 'sticky', right: 0, background: 'inherit' }}>
                                                    <button 
                                                        onClick={(e) => { e.stopPropagation(); handleToggleStatus(item); }}
                                                        disabled={isMe(item)}
                                                        style={{ 
                                                            padding: '8px 16px', 
                                                            display: 'flex', 
                                                            alignItems: 'center', 
                                                            gap: '8px', 
                                                            cursor: isMe(item) ? 'not-allowed' : 'pointer', 
                                                            background: '#ffffff', 
                                                            color: isMe(item) ? '#94a3b8' : (item.is_active ? '#ef4444' : '#10b981'), 
                                                            border: `1px solid ${isMe(item) ? '#e2e8f0' : (item.is_active ? '#fca5a5' : '#86efac')}`, 
                                                            borderRadius: '8px', 
                                                            fontWeight: '700', 
                                                            fontSize: '13px',
                                                            transition: 'all 0.2s',
                                                            opacity: isMe(item) ? 0.6 : 1
                                                        }}
                                                        onMouseEnter={(e) => { 
                                                            if (!isMe(item)) {
                                                                e.currentTarget.style.background = item.is_active ? '#fef2f2' : '#f0fdf4'; 
                                                                e.currentTarget.style.borderColor = item.is_active ? '#ef4444' : '#10b981';
                                                            }
                                                        }}
                                                        onMouseLeave={(e) => { 
                                                            if (!isMe(item)) {
                                                                e.currentTarget.style.background = '#ffffff'; 
                                                                e.currentTarget.style.borderColor = item.is_active ? '#fca5a5' : '#86efac';
                                                            }
                                                        }}
                                                    >
                                                        {item.is_active ? 'Deactivate' : 'Activate'}
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        )}
                    </div>
                )}
                {!loading && !error && hasMore && (
                    <button onClick={loadMore} disabled={loadingMore}
                        style={{ display: 'block', width: '100%', minHeight: 48, marginTop: 12, borderRadius: 12, border: '1px solid #e2e8f0',
                            background: '#ffffff', color: '#334155', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                        {loadingMore ? 'Loading…' : `Show more (${Math.max(0, (counts[group] || 0) - users.length)} left)`}
                    </button>
                )}
            </div>

            {/* One account, in a side panel (full screen on phones): details, access, security, activity */}
            {selectedUser && (
                <AccountPanel user={selectedUser} isMe={isMe(selectedUser)} isPhone={isPhone} version={panelVersion}
                    paused={!!confirm} onClose={() => setSelectedUser(null)}
                    onAsk={(kind, extra = {}) => askConfirm({ kind, user: selectedUser, ...extra })}
                    onDetailsSaved={(fields) => patchLocal(selectedUser.id, fields)} toast={showToast} />
            )}
            {/* Toast Notifications */}
            <div style={{ position: 'fixed', bottom: '24px', right: '24px', zIndex: 9999, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {toasts.map(t => (
                    <div key={t.id} style={{
                        display: 'flex', alignItems: 'center', gap: '12px',
                        padding: '12px 16px', borderRadius: '8px',
                        background: t.type === 'success' ? '#ECFDF5' : '#FEF2F2',
                        color: t.type === 'success' ? '#065F46' : '#991B1B',
                        border: `1px solid ${t.type === 'success' ? '#A7F3D0' : '#FCA5A5'}`,
                        boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                        fontSize: '14px', fontWeight: '600', minWidth: 'min(250px, 100%)',
                        transition: 'all 0.2s ease-in-out'
                    }}>
                        {t.type === 'success' ? <CheckCircle size={16} /> : <XCircle size={16} />}
                        <span>{t.msg}</span>
                    </div>
                ))}
            </div>
            {confirm && <AccountConfirm confirm={confirm} impact={impact} busy={confirmBusy} onConfirm={runConfirm} onCancel={closeConfirm} />}
        </div>
    );
};

export default ManageUsers;
