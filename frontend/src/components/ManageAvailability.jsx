import React, { useState, useEffect } from 'react';
import DatePicker from 'react-datepicker';
import "react-datepicker/dist/react-datepicker.css";
import { useAuth } from '../context/AuthContext';
import { Calendar as CalendarIcon } from 'lucide-react';
import { API_BASE_URL as API_ROOT } from '../config';

// Quick picks for the reason box; the office can still type anything.
const REASON_PICKS = ['Holiday', 'Bad weather', 'Crew day off', 'Fully booked', 'Company event'];
const REASON_MAX = 255;   // BlackoutDate.reason max_length

// 'YYYY-MM-DD' of a local date (the calendar's day, never shifted by the time zone)
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const longDay = (key) => new Date(key + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

const ManageAvailability = () => {
    const { authTokens } = useAuth();
    const [blackoutDates, setBlackoutDates] = useState([]);
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [loading, setLoading] = useState(true);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState(null);   // { ok, text }

    const fetchBlackoutDates = async () => {
        try {
            // Signed in as office → the reasons come too. A stale sign-in still gets the dates (they are public).
            let res = await fetch(`${API_ROOT}/blackout-dates/`, {
                headers: authTokens?.access ? { 'Authorization': `Bearer ${authTokens.access}` } : {},
            });
            if (res.status === 401) res = await fetch(`${API_ROOT}/blackout-dates/`);
            const data = await res.json();
            if (!Array.isArray(data)) throw new Error(`blackout-dates: ${res.status}`);
            data.sort((a, b) => new Date(a.date) - new Date(b.date));
            setBlackoutDates(data);
            return data;
        } catch (error) {
            console.error('Error fetching blackout dates:', error);
            setMessage({ ok: false, text: 'Could not load the closed dates. Check the connection and refresh.' });
            return null;
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchBlackoutDates().then((rows) => {
            const today = rows?.find(b => b.date === dayKey(new Date()));
            setReason(today?.reason || '');
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const selectedKey = dayKey(selectedDate);
    const selectedBlackout = blackoutDates.find(b => b.date === selectedKey);
    const savedReason = selectedBlackout?.reason || '';
    const cleanReason = reason.trim().replace(/\s+/g, ' ');

    // Picking a day only selects it: closing, reopening and the reason are done in the panel.
    const selectDay = (date) => {
        if (!date) return;
        setSelectedDate(date);
        setReason(blackoutDates.find(b => b.date === dayKey(date))?.reason || '');
        setMessage(null);
    };

    const send = async (url, method, body, done) => {
        setBusy(true);
        setMessage(null);
        try {
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authTokens?.access}` },
                body: body ? JSON.stringify(body) : undefined,
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                const why = data.reason?.[0] || data.date?.[0] || data.detail
                    || (res.status === 403 ? 'Only the office can change closed dates.' : `The server said no (${res.status}).`);
                setMessage({ ok: false, text: why });
                return;
            }
            const rows = await fetchBlackoutDates();
            setReason(rows?.find(b => b.date === selectedKey)?.reason || '');
            setMessage({ ok: true, text: done });
        } catch (error) {
            console.error('Error saving blackout date:', error);
            setMessage({ ok: false, text: 'Not saved: no connection. Try again.' });
        } finally {
            setBusy(false);
        }
    };

    const closeDay = () => send(`${API_ROOT}/blackout-dates/`, 'POST', { date: selectedKey, reason: cleanReason },
        `${longDay(selectedKey)} is closed. Customers can no longer pick it.`);
    const saveReason = () => send(`${API_ROOT}/blackout-dates/${selectedBlackout.id}/`, 'PATCH', { reason: cleanReason }, 'Reason saved.');
    const reopenDay = () => send(`${API_ROOT}/blackout-dates/${selectedBlackout.id}/`, 'DELETE', null,
        `${longDay(selectedKey)} is open for bookings again.`);

    const button = (bg, color, border) => ({
        padding: '10px 16px', borderRadius: '10px', fontSize: '14px', fontWeight: 700, cursor: busy ? 'wait' : 'pointer',
        background: bg, color, border: `1px solid ${border}`, opacity: busy ? 0.6 : 1,
    });

    const highlightWithRanges = [
        {
            "react-datepicker__day--highlighted-custom-1": blackoutDates.map(b => new Date(b.date + 'T00:00:00'))
        }
    ];

    return (
        <div style={{ backgroundColor: '#f1f5f9', minHeight: '100%', padding: 'clamp(0px, 3vw - 8px, 40px)', fontFamily: "'Inter', sans-serif" }}>
            <div style={{ 
                maxWidth: '1200px', 
                margin: '0 auto', 
                backgroundColor: '#ffffff', 
                borderRadius: '16px', 
                padding: 'clamp(16px, 4vw, 32px)',
                boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.01)'
            }}>
                
                {/* Header */}
                <div style={{ 
                    display: 'flex', 
                    alignItems: 'center',
                    marginBottom: '32px'
                }}>
                    <CalendarIcon size={28} color="#1e293b" style={{ marginRight: '16px' }} />
                    <div>
                        <h1 style={{ color: '#1e293b', fontSize: '24px', margin: '0 0 4px 0', fontWeight: '800' }}>Manage Availability</h1>
                        <p style={{ color: '#64748b', margin: 0, fontSize: '15px' }}>Pick a date to close it for bookings (with a reason) or open it again.</p>
                    </div>
                </div>

                <style>{`
                    .custom-datepicker-container .react-datepicker {
                        font-family: 'Inter', sans-serif;
                        border: 1px solid #e2e8f0;
                        border-radius: 12px;
                        box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
                        padding: 16px;
                    }
                    .custom-datepicker-container .react-datepicker__header {
                        background-color: transparent;
                        border-bottom: none;
                        padding-top: 0;
                    }
                    .custom-datepicker-container .react-datepicker__current-month {
                        color: #1e293b;
                        font-weight: 700;
                        font-size: 16px;
                        margin-bottom: 8px;
                    }
                    .custom-datepicker-container .react-datepicker__day-name {
                        color: #64748b;
                        font-weight: 600;
                        font-size: 13px;
                        width: 40px;
                        margin: 4px;
                    }
                    .custom-datepicker-container .react-datepicker__day {
                        color: #334155;
                        width: 40px;
                        line-height: 40px;
                        margin: 4px;
                        border-radius: 50%;
                        font-weight: 500;
                        transition: all 0.2s;
                    }
                    /* Phones: smaller day cells so the month fits the screen */
                    @media (max-width: 480px) {
                        .custom-datepicker-container .react-datepicker { padding: 8px; }
                        .custom-datepicker-container .react-datepicker__day-name,
                        .custom-datepicker-container .react-datepicker__day { width: 34px; line-height: 34px; margin: 2px; }
                    }
                    .custom-datepicker-container .react-datepicker__day:hover {
                        background-color: #f1f5f9;
                        border-radius: 50%;
                    }
                    .custom-datepicker-container .react-datepicker__day--selected,
                    .custom-datepicker-container .react-datepicker__day--keyboard-selected {
                        background-color: #3b82f6 !important;
                        color: white !important;
                        border-radius: 50%;
                        font-weight: 700;
                    }
                    .custom-datepicker-container .react-datepicker__day--highlighted-custom-1 {
                        background-color: #ef4444 !important;
                        color: white !important;
                        border-radius: 50%;
                        font-weight: 700;
                    }
                    .custom-datepicker-container .react-datepicker__navigation {
                        top: 16px;
                    }
                    .custom-datepicker-container .react-datepicker__navigation-icon::before {
                        border-color: #64748b;
                    }
                `}</style>

                <div style={{ display: 'flex', gap: '40px', flexWrap: 'wrap' }}>
                    {/* Left Side: Calendar */}
                    <div className="custom-datepicker-container" style={{ flex: '1', minWidth: 'min(350px, 100%)' }}>
                        {loading ? <p style={{ color: '#64748b' }}>Loading calendar...</p> : (
                            <DatePicker
                                selected={selectedDate}
                                onChange={selectDay}
                                inline
                                highlightDates={highlightWithRanges}
                            />
                        )}
                    </div>

                    {/* Right Side: Details Panel */}
                    <div style={{ flex: '1', minWidth: 'min(300px, 100%)', background: '#f8fafc', borderRadius: '12px', padding: '24px', border: '1px solid #e2e8f0' }}>
                        {/* The selected day: close it with a reason, edit the reason, or reopen it */}
                        <section aria-labelledby="day-heading" style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px', marginBottom: '24px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                                <h2 id="day-heading" style={{ margin: 0, color: '#1e293b', fontSize: '17px', fontWeight: 800 }}>{longDay(selectedKey)}</h2>
                                <span style={{
                                    fontSize: '12px', fontWeight: 700, padding: '3px 10px', borderRadius: '999px',
                                    background: selectedBlackout ? '#fee2e2' : '#dcfce7', color: selectedBlackout ? '#b91c1c' : '#15803d',
                                }}>{selectedBlackout ? 'Closed' : 'Open for bookings'}</span>
                            </div>

                            <label htmlFor="closed-reason" style={{ display: 'block', color: '#334155', fontSize: '14px', fontWeight: 600, marginBottom: '6px' }}>
                                Reason <span style={{ color: '#64748b', fontWeight: 400 }}>(optional, only the office sees it)</span>
                            </label>
                            <input
                                id="closed-reason"
                                type="text"
                                value={reason}
                                maxLength={REASON_MAX}
                                placeholder="e.g. Town fiesta, crew training"
                                onChange={(e) => setReason(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key !== 'Enter' || busy) return;
                                    if (!selectedBlackout) closeDay();
                                    else if (cleanReason !== savedReason) saveReason();
                                }}
                                style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', fontSize: '15px', border: '1px solid #cbd5e1', borderRadius: '10px', color: '#1e293b' }}
                            />
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '8px 0 16px' }}>
                                {REASON_PICKS.map((pick) => (
                                    <button key={pick} type="button" onClick={() => setReason(pick)} aria-pressed={cleanReason === pick}
                                        style={{
                                            padding: '5px 10px', fontSize: '13px', borderRadius: '999px', cursor: 'pointer',
                                            border: `1px solid ${cleanReason === pick ? '#3b82f6' : '#e2e8f0'}`,
                                            background: cleanReason === pick ? '#eff6ff' : '#fff', color: '#334155',
                                        }}>{pick}</button>
                                ))}
                            </div>

                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                {selectedBlackout ? (
                                    <>
                                        <button type="button" onClick={saveReason} disabled={busy || cleanReason === savedReason}
                                            style={{ ...button('#1e293b', '#fff', '#1e293b'), ...(cleanReason === savedReason ? { opacity: 0.4, cursor: 'default' } : {}) }}>
                                            Save reason
                                        </button>
                                        <button type="button" onClick={reopenDay} disabled={busy} style={button('#fff', '#15803d', '#86efac')}>
                                            Open this date again
                                        </button>
                                    </>
                                ) : (
                                    <button type="button" onClick={closeDay} disabled={busy} style={button('#ef4444', '#fff', '#ef4444')}>
                                        Close this date
                                    </button>
                                )}
                            </div>
                            <p role="status" aria-live="polite" style={{ margin: message ? '12px 0 0' : 0, fontSize: '14px', color: message?.ok ? '#15803d' : '#b91c1c' }}>
                                {message?.text}
                            </p>
                        </section>

                        <h3 style={{ margin: '0 0 16px 0', color: '#1e293b', fontSize: '16px', fontWeight: '700' }}>Legend</h3>
                        
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '32px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <div style={{ width: '16px', height: '16px', borderRadius: '50%', backgroundColor: '#3b82f6' }}></div>
                                <span style={{ color: '#475569', fontSize: '14px', fontWeight: '500' }}>Current / Selected</span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <div style={{ width: '16px', height: '16px', borderRadius: '50%', backgroundColor: '#ef4444' }}></div>
                                <span style={{ color: '#475569', fontSize: '14px', fontWeight: '500' }}>Unavailable / Closed</span>
                            </div>
                        </div>

                        <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', marginBottom: '24px' }} />

                        <h3 style={{ margin: '0 0 16px 0', color: '#1e293b', fontSize: '16px', fontWeight: '700' }}>Upcoming Closed Dates</h3>
                        
                        {blackoutDates.length === 0 ? (
                            <p style={{ color: '#64748b', fontSize: '14px' }}>No blackout dates set.</p>
                        ) : (
                            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                {blackoutDates.filter(b => new Date(b.date) >= new Date(new Date().setHours(0,0,0,0))).slice(0, 10).map(b => (
                                    <li key={b.id}>
                                        <button type="button" onClick={() => selectDay(new Date(b.date + 'T00:00:00'))}
                                            aria-current={b.date === selectedKey ? 'date' : undefined}
                                            style={{
                                                width: '100%', textAlign: 'left', display: 'flex', alignItems: 'baseline', gap: '8px', padding: '6px 8px',
                                                borderRadius: '8px', border: 'none', cursor: 'pointer', font: 'inherit',
                                                background: b.date === selectedKey ? '#e2e8f0' : 'transparent',
                                            }}>
                                            <span aria-hidden="true" style={{ flex: 'none', width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#ef4444', transform: 'translateY(-2px)' }}></span>
                                            <span style={{ minWidth: 0 }}>
                                                <span style={{ color: '#334155', fontSize: '14px', fontWeight: 500 }}>{longDay(b.date)}</span>
                                                {b.reason && <span style={{ display: 'block', color: '#64748b', fontSize: '13px', overflowWrap: 'anywhere' }}>{b.reason}</span>}
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>

            </div>
        </div>
    );
};

export default ManageAvailability;
