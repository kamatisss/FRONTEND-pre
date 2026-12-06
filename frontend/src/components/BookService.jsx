import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import DatePicker from 'react-datepicker';
import "react-datepicker/dist/react-datepicker.css";
import { useAuth } from '../context/AuthContext';
import { CalendarPlus, CheckCircle2, Clock, CalendarCheck, AlertCircle, Sparkles } from 'lucide-react';
import { API_BASE_URL as API_ROOT } from '../config';
import AddressPicker from './AddressPicker';
import { addressReady, toPayload, rememberAddress, firstError } from '../data/address';

import { useMe, phoneDiffers, saveMyPhone } from '../services/me';
import SavePhoneToggle from './ui/SavePhoneToggle';
import { normalizePhMobile } from '../services/checkout';
import { useBusiness } from '../services/business';
import { earliestBookingDate, leadTimeHint } from '../data/bookingDates';
import { takePendingBooking } from '../data/pendingBooking';
const BookService = () => {
    const { authTokens, applyTokens } = useAuth();
    const me = useMe();   // My account: the saved mobile number fills the contact number
    const location = useLocation();
    const incomingDesign = location.state || {};

    const [blackoutDates, setBlackoutDates] = useState([]);
    const [selectedDate, setSelectedDate] = useState(null);
    // The owner's minimum notice (Business profile): the earliest day this picker offers
    const { minLeadDays } = useBusiness();
    const earliestDate = earliestBookingDate(minLeadDays);
    const [serviceType, setServiceType] = useState('maintenance');
    const [contactNumber, setContactNumber] = useState(null);   // null = not typed: show the account's number
    const contactValue = contactNumber ?? me?.phone ?? '';
    const contactInvalid = contactValue.trim() !== '' && !normalizePhMobile(contactValue);
    const [savePhone, setSavePhone] = useState(null);   // null = default: save only if the account has no number yet
    const savePhoneOn = savePhone ?? !me?.phone;
    const [siteAddress, setSiteAddress] = useState(null);   // AddressPicker value (pinned, Quezon)
    const [preferredTime, setPreferredTime] = useState('anytime');
    const [notes, setNotes] = useState('');
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');
    const [designs, setDesigns] = useState([]);
    const [selectedDesignId, setSelectedDesignId] = useState('');

    // Pre-populated states from AI Designer Context
    const [budget, setBudget] = useState('');
    const [lotWidth, setLotWidth] = useState('');
    const [lotLength, setLotLength] = useState('');
    const [designProfile, setDesignProfile] = useState('');
    const [estimatedPricing, setEstimatedPricing] = useState('');
    const [previewImage, setPreviewImage] = useState('');

    // Load pending booking context on mount
    useEffect(() => {
        const context = takePendingBooking();
        if (context) {
            try {
                if (context.budget) setBudget(context.budget);
                if (context.lotWidth) setLotWidth(context.lotWidth);
                if (context.lotLength) setLotLength(context.lotLength);
                if (context.selectedProfile || context.designName) {
                    setDesignProfile(context.selectedProfile || context.designName);
                }
                if (context.estimatedPricing || context.totalCost) {
                    setEstimatedPricing(context.estimatedPricing || context.totalCost);
                }
                if (context.imagePreview) {
                    setPreviewImage(context.imagePreview);
                }
                // "Book a similar project" from the Project Hub sets serviceType + notes
                setServiceType(context.serviceType || 'consultation');
                if (context.notes) setNotes(context.notes);
            } catch (e) {
                console.error("Error reading the saved booking:", e);
            }
        }
    }, []);

    useEffect(() => {
        const fetchBlackoutDates = async () => {
            try {
                const res = await fetch(`${API_ROOT}/blackout-dates/`);
                const data = await res.json();
                setBlackoutDates(data.map(b => new Date(b.date + 'T00:00:00')));
            } catch (error) {
                console.error('Error fetching blackout dates:', error);
            }
        };
        fetchBlackoutDates();
    }, []);

    useEffect(() => {
        const fetchDesigns = async () => {
            if (!authTokens) return;
            try {
                const res = await fetch(`${API_ROOT}/designs/`, {
                    headers: {
                        'Authorization': `Bearer ${authTokens.access}`
                    }
                });
                if (res.ok) {
                    const data = await res.json();
                    setDesigns(data);
                }
            } catch (error) {
                console.error('Error fetching designs:', error);
            }
        };
        fetchDesigns();
    }, [authTokens]);

    // Auto-select the design that was passed from the AI Designer
    useEffect(() => {
        if (!incomingDesign.designId || designs.length === 0) return;
        const match = designs.find(
            d => String(d.id) === String(incomingDesign.designId)
        );
        if (match) {
            setSelectedDesignId(String(match.id));
            setServiceType('consultation');
        }
    }, [designs, incomingDesign.designId]);


    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!selectedDate) {
            setMessage('Please select a valid date.');
            return;
        }
        if (selectedDate < earliestDate) {
            setMessage(leadTimeHint(minLeadDays));
            return;
        }
        if (!addressReady(siteAddress)) {
            setMessage('Choose your town and barangay, enter your street, and pin your house on the map.');
            return;
        }

        setLoading(true);
        setMessage('');

        const offset = selectedDate.getTimezoneOffset();
        const localDate = new Date(selectedDate.getTime() - (offset*60*1000));
        const formattedDate = localDate.toISOString().split('T')[0];

        // Format custom notes to append budget & dimensions for server tracking
        if (contactInvalid) {
            setMessage('Enter a PH mobile number for the crew, e.g. 09171234567.');
            return;
        }
        let finalNotes = notes;
        if (budget || lotWidth || lotLength || designProfile) {
            finalNotes += `\n\n--- AI Designer Context ---`;
            if (designProfile) finalNotes += `\nDesign Profile: ${designProfile}`;
            if (estimatedPricing) finalNotes += `\nEstimated Pricing: ₱${Number(estimatedPricing).toLocaleString()}`;
            if (budget) finalNotes += `\nBudget: ₱${Number(budget).toLocaleString()}`;
            if (lotWidth || lotLength) finalNotes += `\nDimensions: ${lotWidth}m x ${lotLength}m`;
        }

        try {
            const res = await fetch(`${API_ROOT}/bookings/`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${authTokens.access}`
                },
                body: JSON.stringify({
                    service_type: serviceType,
                    scheduled_date: formattedDate,
                    contact_number: normalizePhMobile(contactValue) || contactValue.trim(),
                    preferred_time: preferredTime,
                    address: toPayload(siteAddress),
                    notes: finalNotes,
                    design: selectedDesignId ? parseInt(selectedDesignId, 10) : null
                })
            });

            if (res.ok) {
                await rememberAddress(siteAddress);
                if (savePhoneOn && phoneDiffers(me, contactValue)) await saveMyPhone(contactValue, applyTokens);
                setMessage('Booking submitted successfully! Our staff will review it shortly.');
                setSelectedDate(null);
                setContactNumber(null);
                setSiteAddress(null);
                setPreferredTime('anytime');
                setNotes('');
                setSelectedDesignId('');
                
                // Clear the temporary storage item once the final booking payload is safely committed to the server
                localStorage.removeItem('pending_booking_context');
                setBudget('');
                setLotWidth('');
                setLotLength('');
                setDesignProfile('');
                setEstimatedPricing('');
                setPreviewImage('');
            } else {
                const data = await res.json();
                setMessage(firstError(data));
            }
        } catch {
            setMessage('Error submitting booking.');
        } finally {
            setLoading(false);
        }
    };

    /* Inline style objects -- guarantees rendering regardless of Tailwind JIT */
    const styles = {
        page: {
            minHeight: '100vh',
            background: '#F5EFE3',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            padding: 'clamp(1rem, 4vw, 6rem) clamp(0px, 3vw - 8px, 2rem) 5rem',
            fontFamily: 'var(--font-ui)',
            boxSizing: 'border-box',
            overflowY: 'auto',
        },
        card: {
            width: '100%',
            maxWidth: '960px',
            background: '#FBF8F2',
            borderRadius: '14px',
            border: '1px solid #E3D9C6',
            boxShadow: '0 1px 2px rgba(30,26,22,0.05), 0 12px 32px -20px rgba(30,26,22,0.25)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'stretch',
        },
        leftCol: {
            width: '58%',
            padding: 'clamp(1.25rem, 5vw, 3rem) clamp(1.25rem, 5vw, 3rem) 48px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-start',
        },
        rightCol: {
            width: '42%',
            background: '#EFE8DA',
            padding: 'clamp(1.25rem, 5vw, 3rem)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-start',
            borderLeft: '1px solid #E3D9C6',
        },
        heading: {
            fontSize: '1.75rem',
            fontWeight: 700,
            color: '#1E1A16',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            marginBottom: '8px',
            letterSpacing: '-0.02em',
        },
        subtitle: {
            fontSize: '0.9375rem',
            lineHeight: 1.5,
            color: '#5E554A',
            fontWeight: 400,
            margin: '8px 0 2rem',
        },
        label: {
            display: 'block',
            fontSize: '0.875rem',
            fontWeight: 600,
            color: '#1E1A16',
            marginBottom: '6px',
        },
        inputBase: {
            width: '100%',
            minHeight: '44px',
            padding: '10px 12px',
            borderRadius: '6px',
            border: '1px solid #8A7F6E',
            background: '#FBF8F2',
            color: '#1E1A16',
            fontSize: '0.9375rem',
            fontWeight: 400,
            outline: 'none',
            boxSizing: 'border-box',
            transition: 'border-color 0.2s, box-shadow 0.2s',
        },
        selectWrap: {
            position: 'relative',
        },
        selectArrow: {
            position: 'absolute',
            right: '16px',
            top: '50%',
            transform: 'translateY(-50%)',
            pointerEvents: 'none',
            color: '#6B6155',
        },
        formGroup: {
            marginBottom: '1.5rem',
        },
        twoColRow: {
            display: 'flex',
            gap: '1rem',
        },
        halfCol: {
            flex: 1,
        },
        button: {
            width: '100%',
            minHeight: '52px',
            padding: '0 16px',
            background: '#1F3D2C',
            color: '#FBF8F2',
            border: 'none',
            borderRadius: '6px',
            fontSize: '0.9375rem',
            fontWeight: 600,
            cursor: 'pointer',
            marginTop: '1.5rem',
            marginBottom: '0.5rem',
            transition: 'background 0.2s, transform 0.15s',
        },
        buttonDisabled: {
            background: '#EFE8DA',
            color: '#6B6155',
            cursor: 'not-allowed',
        },
        rightHeading: {
            fontSize: '1.125rem',
            fontWeight: 600,
            color: '#1E1A16',
            margin: '0 0 1.5rem',
        },
        stepRow: {
            display: 'flex',
            gap: '16px',
            marginBottom: '2rem',
        },
        stepIcon: {
            flexShrink: 0,
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            background: '#FBF8F2',
            border: '1px solid #D8CCB6',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#1F3D2C',
        },
        stepTitle: {
            fontWeight: 600,
            color: '#1E1A16',
            fontSize: '0.9375rem',
            marginBottom: '2px',
        },
        stepDesc: {
            color: '#5E554A',
            fontSize: '0.875rem',
            lineHeight: 1.5,
        },
        alertSuccess: {
            padding: '14px 16px',
            marginBottom: '1.5rem',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
            background: '#ECEEE4',
            border: '1px solid #C9D0BE',
            color: '#16301F',
            fontSize: '0.88rem',
            fontWeight: 500,
        },
        alertError: {
            padding: '14px 16px',
            marginBottom: '1.5rem',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
            background: '#F8E6DF',
            border: '1px solid #EBC9BC',
            color: '#7E2A1D',
            fontSize: '0.88rem',
            fontWeight: 500,
        },
    };

    const isError = message.includes('Error') || message.includes('Please select');

    return (
        <div style={styles.page}>
            <div className="rs-stack" style={styles.card}>

                {/* Left Column: The Form */}
                <div style={styles.leftCol}>
                    <h1 className="ui-page-title">Book a service</h1>
                    <p style={styles.subtitle}>
                        Select a date, service type, and let us know how we can help.
                    </p>

                    {message && (
                        <div style={isError ? styles.alertError : styles.alertSuccess}>
                            {isError
                                ? <AlertCircle style={{ flexShrink: 0, marginTop: '2px' }} size={18} />
                                : <CheckCircle2 style={{ flexShrink: 0, marginTop: '2px' }} size={18} />
                            }
                            <span>{message}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit}>
                        {/* Service Type */}
                        <div style={styles.formGroup}>
                            <label style={styles.label}>Service type</label>
                            <div style={styles.selectWrap}>
                                <select
                                    aria-label="Service type"
                                    value={serviceType}
                                    onChange={(e) => setServiceType(e.target.value)}
                                    style={{ ...styles.inputBase, appearance: 'none', cursor: 'pointer', paddingRight: '40px' }}
                                >
                                    <option value="maintenance">Maintenance</option>
                                    <option value="consultation">Consultation</option>
                                    <option value="hardscaping">Full Hardscaping</option>
                                    <option value="Softscape">Softscape / Planting Services</option>
                                </select>
                                <div style={styles.selectArrow}>
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                                </div>
                            </div>
                        </div>

                        {/* Service address: town & barangay in Quezon, street, landmark, and a pin our crew navigates
                            to (and checks in at) */}
                        <div style={styles.formGroup}>
                            <label style={styles.label}>Service address</label>
                            <AddressPicker value={siteAddress} onChange={setSiteAddress} signedIn />
                        </div>

                        {/* Scheduled Date + Preferred Time (Side by Side) */}
                        <div style={{ ...styles.formGroup, ...styles.twoColRow }}>
                            <div style={styles.halfCol}>
                                <label style={styles.label}>Preferred date</label>
                                <div className="custom-datepicker-wrapper" style={{ position: 'relative' }}>
                                    <DatePicker
                                        selected={selectedDate}
                                        onChange={(date) => setSelectedDate(date)}
                                        excludeDates={blackoutDates}
                                        minDate={earliestDate}
                                        placeholderText="Select a date"
                                        className="book-date-input"
                                        ariaDescribedBy="bookservice-lead-hint"
                                    />
                                    <div style={styles.selectArrow}>
                                        <CalendarPlus size={18} />
                                    </div>
                                </div>
                                {leadTimeHint(minLeadDays) && (
                                    <span id="bookservice-lead-hint" style={{ display: 'block', marginTop: 6, fontSize: 12, color: '#5E554A' }}>{leadTimeHint(minLeadDays)}</span>
                                )}
                                <style>{`
                                    .custom-datepicker-wrapper .react-datepicker-wrapper {
                                        width: 100%;
                                    }
                                    .book-date-input {
                                        width: 100%;
                                        padding: 12px 40px 12px 16px;
                                        border-radius: 10px;
                                        border: 1px solid #E3D9C6;
                                        background: #F5EFE3;
                                        color: #3A332C;
                                        font-size: 0.95rem;
                                        font-weight: 500;
                                        outline: none;
                                        box-sizing: border-box;
                                        cursor: pointer;
                                        transition: border-color 0.2s, box-shadow 0.2s;
                                    }
                                    .book-date-input:focus {
                                        border-color: #2A4F3A;
                                        box-shadow: 0 0 0 3px rgba(31,61,44,0.15);
                                    }
                                    .book-date-input::placeholder {
                                        color: #6B6155;
                                    }
                                    .react-datepicker {
                                        font-family: inherit;
                                        border: 1px solid #E3D9C6;
                                        border-radius: 12px;
                                        box-shadow: 0 10px 25px rgba(0,0,0,0.1);
                                        padding: 8px;
                                    }
                                    .react-datepicker__header {
                                        background-color: white;
                                        border-bottom: 1px solid #EFE8DA;
                                    }
                                    .react-datepicker__day--selected,
                                    .react-datepicker__day--keyboard-selected {
                                        background-color: #2A4F3A !important;
                                        color: white !important;
                                        border-radius: 8px;
                                    }
                                    .react-datepicker__day:hover {
                                        border-radius: 8px;
                                        background-color: #E4E8DA;
                                    }
                                    .react-datepicker__day--excluded {
                                        color: #D8CCB6 !important;
                                        text-decoration: line-through;
                                    }
                                    @keyframes spin {
                                        from { transform: rotate(0deg); }
                                        to { transform: rotate(360deg); }
                                    }
                                `}</style>
                            </div>
                            <div style={styles.halfCol}>
                                <label style={styles.label}>Preferred time</label>
                                <div style={styles.selectWrap}>
                                    <select aria-label="Preferred time"
                                        value={preferredTime}
                                        onChange={(e) => setPreferredTime(e.target.value)}
                                        style={{ ...styles.inputBase, appearance: 'none', cursor: 'pointer', paddingRight: '40px' }}
                                    >
                                        <option value="anytime">Anytime</option>
                                        <option value="morning">Morning (8AM – 12PM)</option>
                                        <option value="afternoon">Afternoon (1PM – 5PM)</option>
                                    </select>
                                    <div style={styles.selectArrow}>
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Contact Number */}
                        <div style={styles.formGroup}>
                            <label style={styles.label}>Contact number</label>
                            <input
                                type="tel"
                                value={contactValue}
                                onChange={(e) => setContactNumber(e.target.value)}
                                placeholder="e.g. 09171234567"
                                style={styles.inputBase}
                            />
                            {contactInvalid && <span style={{ fontSize: 11, color: '#9C3424', fontWeight: 600 }}>Enter a PH mobile number, e.g. 09171234567.</span>}
                            <SavePhoneToggle me={me} phone={contactValue} checked={savePhoneOn} onChange={setSavePhone} id="bookservice-save-phone" />
                        </div>

                        {/* Budget (₱) */}
                        <div style={styles.formGroup}>
                            <label style={styles.label}>Budget (₱)</label>
                            <input
                                type="number"
                                value={budget}
                                onChange={(e) => setBudget(e.target.value)}
                                placeholder="e.g. 5000"
                                style={styles.inputBase}
                            />
                        </div>

                        {/* Dimensions (Lot Width x Lot Length in meters) */}
                        <div style={{ ...styles.formGroup, ...styles.twoColRow }}>
                            <div style={styles.halfCol}>
                                <label style={styles.label}>Lot width (m)</label>
                                <input
                                    type="number"
                                    value={lotWidth}
                                    onChange={(e) => setLotWidth(e.target.value)}
                                    placeholder="e.g. 10"
                                    style={styles.inputBase}
                                />
                            </div>
                            <div style={styles.halfCol}>
                                <label style={styles.label}>Lot length (m)</label>
                                <input
                                    type="number"
                                    value={lotLength}
                                    onChange={(e) => setLotLength(e.target.value)}
                                    placeholder="e.g. 15"
                                    style={styles.inputBase}
                                />
                            </div>
                        </div>

                        {/* Notes */}
                        <div style={styles.formGroup}>
                            <label style={styles.label}>Project details or notes</label>
                            <textarea
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                rows={3}
                                placeholder="Tell us more about what you need..."
                                style={{ ...styles.inputBase, resize: 'none' }}
                            />
                        </div>

                        {/* Attach a Saved 3D Design (Optional) */}
                        <div style={styles.formGroup}>
                            <label style={styles.label}>Attach a saved 3D design (optional)</label>

                            {/* Confirmation badge — shown when navigated from AI Designer or loaded from context */}
                            {(incomingDesign.designName || designProfile) && (
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '16px',
                                    padding: '14px 18px',
                                    background: '#ECEEE4',
                                    border: '1.5px solid #C9D0BE',
                                    borderRadius: '12px',
                                    marginBottom: '14px',
                                }}>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                                            <Sparkles size={15} color="#2A4F3A" style={{ flexShrink: 0 }} />
                                            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#16301F', letterSpacing: '0.06em' }}>
                                                Pre-filled from AI Designer
                                            </div>
                                        </div>
                                        <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#16301F', marginBottom: '4px' }}>
                                            {incomingDesign.designName || designProfile}
                                        </div>
                                        {(incomingDesign.totalCost != null || estimatedPricing) && (
                                            <div style={{ fontSize: '0.85rem', color: '#5E554A', fontWeight: 600 }}>
                                                Estimated Pricing: <span style={{ color: '#2A4F3A' }}>₱{Number(incomingDesign.totalCost || estimatedPricing).toLocaleString()}</span>
                                            </div>
                                        )}
                                    </div>
                                    {(previewImage || incomingDesign.previewImage) && (
                                        <div style={{ flexShrink: 0 }}>
                                            <img
                                                src={previewImage || incomingDesign.previewImage}
                                                alt="Design Preview"
                                                style={{
                                                    maxWidth: '120px',
                                                    height: 'auto',
                                                    borderRadius: '8px',
                                                    border: '1.5px solid #C9D0BE',
                                                    boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
                                                    display: 'block'
                                                }}
                                            />
                                        </div>
                                    )}
                                    {(selectedDesignId || designProfile) && (
                                        <CheckCircle2 size={20} color="#2A4F3A" style={{ flexShrink: 0 }} />
                                    )}
                                </div>
                            )}

                            {designs.length > 0 ? (
                                <div style={styles.selectWrap}>
                                    <select
                                        aria-label="Saved 3D design"
                                        value={selectedDesignId}
                                        onChange={(e) => setSelectedDesignId(e.target.value)}
                                        style={{ ...styles.inputBase, appearance: 'none', cursor: 'pointer', paddingRight: '40px' }}
                                    >
                                        <option value="">Choose a saved design</option>
                                        {designs.map((design) => (
                                            <option key={design.id} value={design.id}>
                                                {design.name || `Design #${design.id}`}
                                            </option>
                                        ))}
                                    </select>
                                    <div style={styles.selectArrow}>
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                                    </div>
                                </div>
                            ) : (
                                <p style={{ fontSize: '0.85rem', color: '#5E554A', margin: 0, padding: '12px 16px', background: '#F5EFE3', borderRadius: '10px', border: '1px solid #E3D9C6', lineHeight: 1.5 }}>
                                    No saved designs found. You can create one in the <a href="/studio" style={{ color: '#2A4F3A', fontWeight: 600, textDecoration: 'none' }}>My 3D Studio</a> link above before booking.
                                </p>
                            )}
                        </div>

                        {/* Submit Button */}
                        <button
                            type="submit"
                            disabled={loading}
                            style={{
                                ...styles.button,
                                ...(loading ? styles.buttonDisabled : {}),
                            }}
                            onMouseEnter={(e) => { if (!loading) e.currentTarget.style.background = '#2A4F3A'; }}
                            onMouseLeave={(e) => { if (!loading) e.currentTarget.style.background = '#1F3D2C'; }}
                        >
                            {loading ? 'Sending your request…' : 'Request this booking'}
                        </button>
                    </form>
                </div>

                {/* Right Column: What to Expect */}
                <div style={styles.rightCol}>
                    <h3 style={styles.rightHeading}>What happens next</h3>

                    <div style={styles.stepRow}>
                        <div style={styles.stepIcon}>
                            <CheckCircle2 size={20} strokeWidth={2.5} />
                        </div>
                        <div>
                            <div style={styles.stepTitle}>1. Request sent</div>
                            <div style={styles.stepDesc}>
                                Your booking details are securely sent to our management team for initial review.
                            </div>
                        </div>
                    </div>

                    <div style={styles.stepRow}>
                        <div style={styles.stepIcon}>
                            <Clock size={20} strokeWidth={2.5} />
                        </div>
                        <div>
                            <div style={styles.stepTitle}>2. We review it</div>
                            <div style={styles.stepDesc}>
                                Our gardening experts will review your timeline and assess resource availability.
                            </div>
                        </div>
                    </div>

                    <div style={{ ...styles.stepRow, marginBottom: 0 }}>
                        <div style={styles.stepIcon}>
                            <CalendarCheck size={20} strokeWidth={2.5} />
                        </div>
                        <div>
                            <div style={styles.stepTitle}>3. Booking confirmed</div>
                            <div style={styles.stepDesc}>
                                You'll receive an email confirmation with full details of your upcoming service.
                            </div>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default BookService;
