import React, { useEffect, useEffectEvent, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link, useLocation } from 'react-router-dom';
import { Calendar, Check, Clock, MapPin, AlertTriangle, Star, CalendarPlus, CheckCircle2, CalendarCheck, Sparkles, X, AlertCircle, CreditCard } from 'lucide-react';
import DatePicker from 'react-datepicker';
import "react-datepicker/dist/react-datepicker.css";
import ServiceRatingModal from './ServiceRatingModal';
import PortfolioConsentCard from './PortfolioConsentCard';
import { getMyPortfolio } from '../services/api';
import SwipeCarousel from './ui/SwipeCarousel';
import { useIsPhone } from './ui/useMediaQuery';
import { API_BASE_URL as API_ROOT, MEDIA_BASE_URL as MEDIA_ROOT } from '../config';
import AddressPicker from './AddressPicker';
import { addressReady, toPayload, rememberAddress, firstError } from '../data/address';

import { CustomerDesignApproval } from './DesignApproval';
import { projectProgress } from '../data/customerDashboard';
import { useMe, phoneDiffers, saveMyPhone } from '../services/me';
import SavePhoneToggle from './ui/SavePhoneToggle';
import { normalizePhMobile } from '../services/checkout';
import { useBusiness } from '../services/business';
import { earliestBookingDate, leadTimeHint } from '../data/bookingDates';
import { workDaysText, capitalise } from '../data/projectLength';

import { ask, notify } from './ui/dialogs';
const OPEN_FOR_LENGTH = ['Pending', 'Preparing', 'Installing'];
// Same stages as the dashboard (data/customerDashboard.js projectProgress): the furthest of the office's
// project stage and the crew's booking status; Design only for jobs with a design; consultations are
// Requested → Visit → Done. A finished job shows every step done.
const BookingMilestoneTracker = ({ booking }) => {
    const status = booking.status;
    const progress = projectProgress(booking);
    const finished = progress.phase.key === 'done';
    const activeStep = finished ? progress.steps.length : progress.index;
    const steps = progress.steps.map(st => ({ label: st.label }));
    const caption = progress.help; // the stage itself is in the labels (phones: the line above) and the Project stage box

    if (status === 'Cancelled') {
        return (
            <div style={{
                background: '#F8E6DF',
                border: '1px solid #F8E6DF',
                borderRadius: '12px',
                padding: '16px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                marginTop: '1.5rem',
                marginBottom: '1.5rem',
            }}>
                <AlertTriangle size={20} style={{ color: '#9C3424', flexShrink: 0 }} />
                <div>
                    <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, color: '#7E2A1D' }}>Booking Cancelled</h4>
                    {/* Why: the office's reason, or that the customer cancelled it themselves */}
                    {booking.cancel_reason && booking.cancel_reason !== 'Cancelled by the customer' && (
                        <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: '#7E2A1D', fontWeight: 600 }}>
                            Reason: {booking.cancel_reason}
                        </p>
                    )}
                    <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: '#9C3424' }}>
                        {booking.cancel_reason === 'Cancelled by the customer' ? 'You cancelled this booking. ' : 'This booking has been cancelled. '}
                        If you need any assistance, please create a new booking request.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="stepper" style={{ marginTop: '2rem', marginBottom: '2rem', padding: '0 8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative', width: '100%' }}>
                
                {/* Background progress line */}
                <div 
                    className="stepper-line"
                    style={{
                        position: 'absolute',
                        top: '20px',
                        left: '7%',
                        right: '7%',
                        height: '4px',
                        background: '#E3D9C6',
                        zIndex: 0,
                    }} 
                />

                {/* Active progress line fill */}
                {activeStep > 0 && (
                    <div 
                        className="stepper-line-fill"
                        style={{
                            position: 'absolute',
                            top: '20px',
                            left: '7%',
                            width: `${(Math.min(activeStep, steps.length - 1) / (steps.length - 1)) * 86}%`,
                            height: '4px',
                            background: '#1F3D2C',
                            zIndex: 1,
                            transition: 'width 0.4s ease-in-out',
                        }} 
                    />
                )}

                {/* Steps */}
                {steps.map((step, idx) => {
                    const isCompleted = idx < activeStep;
                    const isActive = idx === activeStep;

                    let nodeStyle = {
                        width: '40px',
                        height: '40px',
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 2,
                        transition: 'all 0.3s ease',
                        boxSizing: 'border-box',
                    };

                    if (isCompleted) {
                        nodeStyle = {
                            ...nodeStyle,
                            background: '#1F3D2C',
                            color: '#F5EFE3',
                            border: '2px solid #1F3D2C',
                        };
                    } else if (isActive) {
                        nodeStyle = {
                            ...nodeStyle,
                            background: '#FFFFFF',
                            color: '#1F3D2C',
                            border: '3px solid #1F3D2C',
                        };
                    } else {
                        nodeStyle = {
                            ...nodeStyle,
                            background: '#EFE8DA',
                            color: '#6B6155',
                            border: '2px solid #E3D9C6',
                        };
                    }

                    return (
                        <div key={idx} style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            width: `${100 / steps.length}%`,
                            position: 'relative',
                            zIndex: 2,
                        }}>
                            {/* Circle Node */}
                            <div 
                                style={nodeStyle}
                                className={isActive ? "stepper-node stepper-active-node" : "stepper-node"}
                            >
                                {isCompleted ? (
                                    <Check size={18} strokeWidth={3} />
                                ) : isActive ? (
                                    <Clock size={18} strokeWidth={2.5} />
                                ) : (
                                    <span style={{ fontSize: '0.85rem', fontWeight: 700 }}>{idx + 1}</span>
                                )}
                            </div>

                            {/* Labels (hidden on phones, see the caption below) */}
                            <div className="stepper-labels-container" style={{ textAlign: 'center', marginTop: '12px' }}>
                                <div className="stepper-label" style={{
                                    fontSize: '0.8rem',
                                    fontWeight: isActive || isCompleted ? 700 : 500,
                                    color: isActive ? '#1F3D2C' : isCompleted ? '#1E1A16' : '#6B6155',
                                    lineHeight: 1.25,
                                    marginBottom: '4px',
                                }}>
                                    {step.label}
                                </div>

                            </div>
                        </div>
                    );
                })}
            </div>
            {/* What this step means for the customer (phones also get "Step N of M") */}
            <div style={{ marginTop: '14px', textAlign: 'center' }}>
                <div className="stepper-mobile-caption" style={{ display: 'none', fontSize: '0.8rem', fontWeight: 700, color: '#1F3D2C' }}>
                    {finished ? `All ${steps.length} steps done` : `Step ${activeStep + 1} of ${steps.length} · ${progress.stage}`}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#5E554A', fontWeight: 500, marginTop: '2px' }}>{caption}</div>
            </div>
        </div>
    );
};

/* ─── NewBookingModal Component ─── */
function NewBookingModal({ isOpen, onClose, onSuccess }) {
    const { authTokens, applyTokens } = useAuth();
    const me = useMe();   // My account: the saved mobile number fills the contact number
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
    const location = useLocation();

    // Auto-select design and set service type if user came from AI designer page
    useEffect(() => {
        if (isOpen && location.state?.designId) {
            setSelectedDesignId(String(location.state.designId));
            setServiceType('consultation');
        }
    }, [isOpen, location.state]);

    useEffect(() => {
        if (!isOpen) return;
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
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen || !authTokens) return;
        const fetchDesigns = async () => {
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
    }, [isOpen, authTokens]);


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

        if (contactInvalid) {
            setMessage('Enter a PH mobile number for the crew, e.g. 09171234567.');
            return;
        }
        setLoading(true);
        setMessage('');

        const offset = selectedDate.getTimezoneOffset();
        const localDate = new Date(selectedDate.getTime() - (offset*60*1000));
        const formattedDate = localDate.toISOString().split('T')[0];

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
                    notes: notes,
                    design: selectedDesignId ? parseInt(selectedDesignId, 10) : null
                })
            });

            if (res.ok) {
                const newBooking = await res.json();
                await rememberAddress(siteAddress);
                if (savePhoneOn && phoneDiffers(me, contactValue)) await saveMyPhone(contactValue, applyTokens);
                onSuccess(newBooking);
                // Reset form
                setSelectedDate(null);
                setContactNumber(null);
                setSiteAddress(null);
                setPreferredTime('anytime');
                setNotes('');
                setSelectedDesignId('');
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

    if (!isOpen) return null;
    const isError = message.includes('Error') || message.includes('Please select');

    return (
        <div 
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 animate-fade-in"
            style={{ background: 'rgba(30,26,22,0.72)', backdropFilter: 'blur(8px)' }}
            onClick={onClose}
        >
            <div 
                className="bg-surface rounded-[24px] border border-line overflow-hidden w-full max-w-[900px] shadow-2xl relative flex flex-col md:flex-row max-h-[90vh]"
                style={{ fontFamily: 'var(--font-ui)' }}
                onClick={e => e.stopPropagation()}
            >
                {/* Close Button */}
                <button 
                    onClick={onClose}
                    className="absolute top-4 right-4 p-1.5 text-ink-subtle hover:text-ink-2 hover:bg-sunken rounded-control transition-colors cursor-pointer bg-transparent border-none z-10"
                >
                    <X size={20} />
                </button>

                {/* Left Column: Form */}
                <div className="w-full md:w-[60%] p-6 md:p-8 overflow-y-auto max-h-[85vh] md:max-h-[90vh]">
                    <h3 className="text-[22px] font-bold text-ink flex items-center gap-2 mb-1">
                        <CalendarPlus style={{ color: '#1F3D2C' }} size={24} />
                        Book a Service
                    </h3>
                    <p className="text-ink-muted text-xs font-semibold mb-6">
                        Select a date, service type, and let us know how we can help.
                    </p>

                    {message && (
                        <div style={{
                            padding: '12px 14px',
                            marginBottom: '1.5rem',
                            borderRadius: '10px',
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: '8px',
                            background: isError ? '#F8E6DF' : '#ECEEE4',
                            border: isError ? '1px solid #EBC9BC' : '1px solid #C9D0BE',
                            color: isError ? '#7E2A1D' : '#16301F',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                        }}>
                            {isError
                                ? <AlertCircle style={{ flexShrink: 0, marginTop: '2px' }} size={16} />
                                : <CheckCircle2 style={{ flexShrink: 0, marginTop: '2px' }} size={16} />
                            }
                            <span>{message}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                        {/* Service Type */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-caption font-bold text-ink-muted ">Service Type</label>
                            <div className="relative">
                                <select
                                    value={serviceType}
                                    onChange={(e) => setServiceType(e.target.value)}
                                    className="w-full p-3 bg-canvas border border-line rounded-[12px] text-sm text-ink font-semibold focus:border-accent focus:ring-1 focus:ring-focus/20 outline-none appearance-none cursor-pointer"
                                >
                                    <option value="maintenance">Maintenance</option>
                                    <option value="consultation">Consultation</option>
                                    <option value="hardscaping">Full Hardscaping</option>
                                </select>
                                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-ink-subtle">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                                </div>
                            </div>
                        </div>

                        {/* Contact Number */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-caption font-bold text-ink-muted ">Contact Number</label>
                            <input
                                type="tel"
                                value={contactValue}
                                onChange={(e) => setContactNumber(e.target.value)}
                                placeholder="e.g. 09171234567"
                                className="w-full p-3 bg-canvas border border-line rounded-[12px] text-sm text-ink font-medium focus:border-accent focus:ring-1 focus:ring-focus/20 outline-none"
                                required
                            />
                            {contactInvalid && <span style={{ fontSize: 11, color: '#9C3424', fontWeight: 600 }}>Enter a PH mobile number, e.g. 09171234567.</span>}
                            <SavePhoneToggle me={me} phone={contactValue} checked={savePhoneOn} onChange={setSavePhone} id="mybookings-save-phone" />
                        </div>

                        {/* Scheduled Date + Preferred Time */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-caption font-bold text-ink-muted ">Scheduled Date</label>
                                <div className="relative custom-datepicker-wrapper">
                                    <DatePicker
                                        selected={selectedDate}
                                        onChange={(date) => setSelectedDate(date)}
                                        excludeDates={blackoutDates}
                                        minDate={earliestDate}
                                        placeholderText="Select a date"
                                        className="book-date-input"
                                        ariaDescribedBy="mybookings-lead-hint"
                                        required
                                    />
                                    <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-ink-subtle">
                                        <CalendarPlus size={16} />
                                    </div>
                                </div>
                                {leadTimeHint(minLeadDays) && (
                                    <span id="mybookings-lead-hint" className="text-[11px] text-ink-muted">{leadTimeHint(minLeadDays)}</span>
                                )}
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <label className="text-caption font-bold text-ink-muted ">Preferred Time</label>
                                <div className="relative">
                                    <select
                                        value={preferredTime}
                                        onChange={(e) => setPreferredTime(e.target.value)}
                                        className="w-full p-3 bg-canvas border border-line rounded-[12px] text-sm text-ink font-semibold focus:border-accent focus:ring-1 focus:ring-focus/20 outline-none appearance-none cursor-pointer"
                                    >
                                        <option value="anytime">Anytime</option>
                                        <option value="morning">Morning (8AM – 12PM)</option>
                                        <option value="afternoon">Afternoon (1PM – 5PM)</option>
                                    </select>
                                    <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-ink-subtle">
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Service address: town & barangay in Quezon, street, landmark, and the pin our crew
                            navigates to and checks in at */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-caption font-bold text-ink-muted ">Service Address</label>
                            <AddressPicker value={siteAddress} onChange={setSiteAddress} signedIn mapHeight={200} />
                        </div>

                        {/* Notes */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-caption font-bold text-ink-muted ">Project Details / Notes</label>
                            <textarea
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                rows={2}
                                placeholder="Tell us more about what you need..."
                                className="w-full p-3 bg-canvas border border-line rounded-[12px] text-sm text-ink font-medium focus:border-accent focus:ring-1 focus:ring-focus/20 outline-none resize-none"
                            />
                        </div>

                        {/* Attach Design */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-caption font-bold text-ink-muted ">Attach a Saved 3D Design (Optional)</label>
                            {designs.length > 0 ? (
                                <div className="relative">
                                    <select
                                        value={selectedDesignId}
                                        onChange={(e) => setSelectedDesignId(e.target.value)}
                                        className="w-full p-3 bg-canvas border border-line rounded-[12px] text-sm text-ink font-semibold focus:border-accent focus:ring-1 focus:ring-focus/20 outline-none appearance-none cursor-pointer"
                                    >
                                        <option value="">-- Select a saved design --</option>
                                        {designs.map((design) => (
                                            <option key={design.id} value={design.id}>
                                                {design.name || `Design #${design.id}`}
                                            </option>
                                        ))}
                                    </select>
                                    <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-ink-subtle">
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                                    </div>
                                </div>
                            ) : (
                                <p className="text-[11px] text-ink-muted m-0 p-3 bg-canvas rounded-[12px] border border-line leading-normal">
                                    No saved designs found.
                                </p>
                            )}
                        </div>

                        {/* Submit */}
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-3.5 bg-accent hover:bg-accent-hover disabled:bg-sage text-white text-sm font-bold rounded-[12px] border-none cursor-pointer shadow-md transition-all mt-2"
                        >
                            {loading ? 'Submitting...' : 'Confirm Booking'}
                        </button>
                    </form>
                </div>

                {/* Right Column: What to Expect */}
                <div className="w-full md:w-[40%] bg-sage-wash/50 p-6 md:p-8 flex flex-col justify-center border-t md:border-t-0 md:border-l border-sage-tint overflow-y-auto max-h-[85vh] md:max-h-[90vh]">
                    <h4 className="text-[16px] font-bold text-accent mb-6 tracking-normal">What Happens Next?</h4>

                    <div className="flex gap-4 mb-6">
                        <div className="shrink-0 w-9 h-9 rounded-full bg-sage-tint border-[2px] border-white flex items-center justify-center text-accent font-bold shadow-sm">
                            <CheckCircle2 size={16} />
                        </div>
                        <div>
                            <div className="font-bold text-accent text-xs mb-0.5">1. Request Submitted</div>
                            <div className="text-[11px] text-accent/80 leading-relaxed font-medium">
                                Your booking details are securely sent to our management team for initial review.
                            </div>
                        </div>
                    </div>

                    <div className="flex gap-4 mb-6">
                        <div className="shrink-0 w-9 h-9 rounded-full bg-sage-tint border-[2px] border-white flex items-center justify-center text-accent font-bold shadow-sm">
                            <Clock size={16} />
                        </div>
                        <div>
                            <div className="font-bold text-accent text-xs mb-0.5">2. Expert Review</div>
                            <div className="text-[11px] text-accent/80 leading-relaxed font-medium">
                                Our gardening experts will review your timeline and assess resource availability.
                            </div>
                        </div>
                    </div>

                    <div className="flex gap-4">
                        <div className="shrink-0 w-9 h-9 rounded-full bg-sage-tint border-[2px] border-white flex items-center justify-center text-accent font-bold shadow-sm">
                            <CalendarCheck size={16} />
                        </div>
                        <div>
                            <div className="font-bold text-accent text-xs mb-0.5">3. Booking Confirmed</div>
                            <div className="text-[11px] text-accent/80 leading-relaxed font-medium">
                                You'll receive an email confirmation with full details of your upcoming service.
                            </div>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    );
}

const MyBookings = () => {
    const { authTokens } = useAuth();
    const [bookings,         setBookings]         = useState([]);
    const [loading,          setLoading]          = useState(true);
    const [openCancelled,    setOpenCancelled]    = useState(new Set());   // cancelled bookings the customer expanded
    const [reviewedIds,      setReviewedIds]      = useState(new Set());
    const [reviewsChecked,   setReviewsChecked]   = useState(false); // ?rate= waits for this
    const [ratingModal,      setRatingModal]      = useState(null); // bookingId or null
    const [reviewSuccessIds, setReviewSuccessIds] = useState(new Set());
    const [showNewBookingModal, setShowNewBookingModal] = useState(false);
    const [portfolioByBooking,  setPortfolioByBooking]  = useState({}); // bookingId → portfolio entry
    const isPhone = useIsPhone();
    const location = useLocation();
    // The "final design is ready" notification links here with ?review=<booking id>
    const reviewParam = new URLSearchParams(location.search).get('review');
    // The dashboard's "Leave a review" links here with ?rate=<booking id>
    const rateParam = Number(new URLSearchParams(location.search).get('rate')) || null;
    const [rateOpened, setRateOpened] = useState(false);
    if (rateParam && !rateOpened && !loading && reviewsChecked) {
        const target = bookings.find(b => b.id === rateParam && ['Finished', 'Completed'].includes(b.status));
        setRateOpened(true);
        if (target && !reviewedIds.has(target.id)) setRatingModal(target.id);
    }

    // Automatically open the booking modal if user is redirected from AI Designer page
    useEffect(() => {
        if (location.state?.autoOpenModal) {
            setShowNewBookingModal(true);
        }
    }, [location.state]);

    const handleNewBookingSuccess = (newBooking) => {
        setBookings(prev => [newBooking, ...prev]);
        setShowNewBookingModal(false);
    };

    const apiBase = API_ROOT;

    const fetchMyBookings = async () => {
        try {
            const res = await fetch(`${apiBase}/bookings/`, {
                headers: { 'Authorization': `Bearer ${authTokens.access}` }
            });
            const data = await res.json();
            setBookings(data);
        } catch (error) {
            console.error('Error fetching my bookings:', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchMyReviews = async () => {
        try {
            const res = await fetch(`${apiBase}/reviews/`, {
                headers: { 'Authorization': `Bearer ${authTokens.access}` }
            });
            if (res.ok) {
                const data = await res.json();
                setReviewedIds(new Set(data.map(r => r.booking)));
            }
        } catch { /* non-critical */ }
        setReviewsChecked(true);
    };

    const fetchMyPortfolio = async () => {
        try {
            const entries = await getMyPortfolio();
            setPortfolioByBooking(Object.fromEntries(entries.map(e => [e.booking, e])));
        } catch { /* non-critical */ }
    };

    const loadAll = useEffectEvent(() => {
        fetchMyBookings();
        fetchMyReviews();
        fetchMyPortfolio();
    });
    useEffect(() => { loadAll(); }, []);

    const handleCancelBooking = async (bookingId) => {
        if (await ask({ title: 'Cancel this booking?', confirmLabel: 'Cancel booking', cancelLabel: 'Keep booking' })) {
            try {
                const res = await fetch(`${API_ROOT}/bookings/${bookingId}/`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${authTokens.access}` }
                });
                if (res.ok) {
                    // The booking is kept as Cancelled (our team is told); it no longer disappears
                    setBookings(prevBookings => prevBookings.map(b => (b.id === bookingId ? { ...b, status: 'Cancelled', cancel_reason: 'Cancelled by the customer' } : b)));
                } else {
                    const d = await res.json().catch(() => ({}));
                    notify(d.error || "Could not cancel the booking. Try again.");
                }
            } catch (err) {
                console.error("Error cancelling booking:", err);
            }
        }
    };

    const getStatusBadge = (status) => {
        const base = {
            padding: '4px 14px',
            borderRadius: '9999px',
            fontSize: '0.75rem',
            fontWeight: 700,
            display: 'inline-block',
            letterSpacing: '0.02em',
            border: '1.5px solid transparent'
        };
        switch (status) {
            case 'Pending':
                return { ...base, background: '#F7ECD2', color: '#7A4E00', borderColor: '#EBD3A0' };
            case 'Confirmed':
            case 'Preparing':
                return { ...base, background: '#ECEEE4', color: '#1F3D2C', borderColor: '#A8B5A0' };
            case 'In Progress':
            case 'Installing':
            case 'For Review':
                return { ...base, background: '#EFE8DA', color: '#5E554A', borderColor: '#D8CCB6' };
            case 'Completed':
            case 'Finished':
                return { ...base, background: '#ECEEE4', color: '#1F3D2C', borderColor: '#A8B5A0' };
            case 'Cancelled':
                return { ...base, background: '#F8E6DF', color: '#7E2A1D', borderColor: '#EBC9BC' };
            default:
                return { ...base, background: '#EFE8DA', color: '#6B6155', borderColor: '#E3D9C6' };
        }
    };

    // One booking card, shared by the phone carousel/list and the desktop list
    // A cancelled booking is one short row; "Show details" opens the full card
    const renderBooking = (b) => (b.status === 'Cancelled' && !openCancelled.has(b.id)) ? (
            <div key={b.id} style={{
                display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap',
                padding: '12px 16px', border: '1px solid #E3D9C6', borderRadius: '10px', background: '#F5EFE3',
            }}>
                <span style={{ fontSize: '0.875rem', fontWeight: 600, color: '#3A332C', textTransform: 'capitalize' }}>{b.service_type}</span>
                <span style={{ fontSize: '0.875rem', color: '#5E554A' }}>{b.scheduled_date}</span>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#7E2A1D', background: '#F8E6DF', padding: '2px 8px', borderRadius: '4px' }}>Cancelled</span>
                <button type="button" onClick={() => setOpenCancelled(prev => new Set(prev).add(b.id))}
                    aria-label={`Show details of the cancelled ${b.service_type} booking on ${b.scheduled_date}`}
                    style={{ marginLeft: 'auto', minHeight: '36px', padding: '0 12px', background: 'transparent', border: '1px solid #D8CCB6',
                        borderRadius: '6px', fontSize: '0.8125rem', fontWeight: 600, color: '#3A332C', cursor: 'pointer' }}>
                    Show details
                </button>
            </div>
        ) : (
            <div key={b.id} style={{
                background: '#ffffff',
                borderRadius: '16px',
                border: '1.5px solid #E3D9C6',
                padding: isPhone ? '16px' : '24px',
                boxShadow: '0 4px 12px rgba(30,26,22, 0.03)',
                display: 'flex',
                flexDirection: 'column',
                transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            }}
            onMouseEnter={e => {
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.borderColor = '#A8B5A0';
                e.currentTarget.style.boxShadow = '0 8px 24px rgba(30,26,22, 0.08)';
            }}
            onMouseLeave={e => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.borderColor = '#E3D9C6';
                e.currentTarget.style.boxShadow = '0 4px 12px rgba(30,26,22, 0.03)';
            }}
            >
                {/* Top row: Service Type & Status Badge */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600, color: '#1E1A16', textTransform: 'capitalize' }}>
                            {b.service_type}
                        </h3>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                        <span style={getStatusBadge(b.status)}>
                            {b.status === 'For Review' ? 'Final Inspection' : b.status}
                        </span>
                        {b.status.toLowerCase() === 'pending' && (
                            <button
                                onClick={() => handleCancelBooking(b.id)}
                                style={{
                                    fontSize: '0.8rem', fontWeight: 700, color: '#9C3424',
                                    background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                                    textDecoration: 'none'
                                }}
                                onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
                                onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}
                            >
                                Cancel Booking
                            </button>
                        )}
                        {(b.status === 'Finished' || b.status === 'Completed') && (
                            reviewSuccessIds.has(b.id) || reviewedIds.has(b.id) ? (
                                <span style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                                    fontSize: '0.75rem', fontWeight: 700, color: '#1F3D2C',
                                    background: '#ECEEE4', padding: '4px 10px',
                                    borderRadius: '9999px', border: '1px solid #C9D0BE',
                                }}>
                                    <Star size={11} fill="#1F3D2C" color="#1F3D2C" /> Reviewed
                                </span>
                            ) : (
                                <button
                                    onClick={() => setRatingModal(b.id)}
                                    style={{
                                        display: 'inline-flex', alignItems: 'center', gap: '6px',
                                        fontSize: '0.78rem', fontWeight: 700, color: '#fff',
                                        background: '#2A4F3A', border: 'none', padding: '5px 12px',
                                        borderRadius: '9999px', cursor: 'pointer', transition: 'background .15s',
                                    }}
                                    onMouseEnter={e => e.currentTarget.style.background = '#1F3D2C'}
                                    onMouseLeave={e => e.currentTarget.style.background = '#2A4F3A'}
                                >
                                    <Star size={12} fill="white" color="white" /> Rate Our Service
                                </button>
                            )
                        )}
                    </div>
                </div>

                {/* Booking details grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: isPhone ? '12px' : '16px', marginBottom: isPhone ? '16px' : '24px', paddingBottom: '16px', borderBottom: '1.5px solid #EFE8DA' }}>
                    <div>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#5E554A', display: 'block', marginBottom: '4px' }}>Date & Time</span>
                        <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#1E1A16' }}>
                            {b.scheduled_date} {b.preferred_time ? `• ${b.preferred_time}` : ''}
                        </span>
                    </div>
                    {b.service_address && (
                        <div style={{ gridColumn: isPhone ? '1 / -1' : 'span 2' }}>
                            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#5E554A', display: 'block', marginBottom: '4px' }}>Location</span>
                            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#1E1A16', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <MapPin size={14} style={{ color: '#1F3D2C', flexShrink: 0 }} />
                                {b.service_address}
                            </span>
                        </div>
                    )}
                    {b.contact_number && (
                        <div>
                            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#5E554A', display: 'block', marginBottom: '4px' }}>Contact</span>
                            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#1E1A16' }}>{b.contact_number}</span>
                        </div>
                    )}
                </div>

                {/* Milestone Tracker */}
                <BookingMilestoneTracker booking={b} />

                {/* Final design to approve (design_review.py) */}
                <CustomerDesignApproval booking={b} initiallyOpen={reviewParam === String(b.id)}
                    onChanged={(nb) => setBookings(prev => prev.map(x => (x.id === nb.id ? nb : x)))} />

                {/* Project stage & billing (from the project tracker) */}
                {b.tracker && b.status !== 'Cancelled' && b.tracker.total_price > 0 && (
                    <div style={{ marginTop: '16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px', padding: '14px 16px', background: '#FFFFFF', borderRadius: '12px', border: '1.5px solid #E3D9C6' }}>
                        {[
                            ['Project stage', b.tracker.status_display],
                            ['Project price', `₱${b.tracker.total_price.toLocaleString()}`],
                            ['Paid', `₱${b.tracker.amount_paid.toLocaleString()}`],
                            ['Balance', b.tracker.remaining_balance > 0 ? `₱${b.tracker.remaining_balance.toLocaleString()}` : 'Fully paid'],
                        ].map(([label, value]) => (
                            <div key={label}>
                                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#5E554A', display: 'block', marginBottom: '3px' }}>{label}</span>
                                <span style={{ fontSize: '0.9rem', fontWeight: 700, color: label === 'Balance' && b.tracker.remaining_balance > 0 ? '#7A4E00' : '#1E1A16' }}>{value}</span>
                            </div>
                        ))}
                    </div>
                )}

                {/* How long the work takes (BACKEND duration.py) and when it should be done */}
                {OPEN_FOR_LENGTH.includes(b.status) && b.tracker?.work_days && (
                    <p style={{ marginTop: '12px', marginBottom: 0, fontSize: '0.85rem', color: '#3A332C' }}>
                        <b>{capitalise(workDaysText(b.tracker.work_days))}</b> on site
                        {b.tracker.estimated_end_date && <>, expected to be done by <b>{new Date(`${b.tracker.estimated_end_date}T00:00`).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' })}</b></>}.
                    </p>
                )}

                {/* The downpayment is set by the rate card: say it up front, before the office confirms */}
                {b.status === 'Pending' && b.tracker?.downpayment?.amount > 0 && !b.tracker.downpayment.paid && !b.tracker.downpayment.open_request && (
                    <p style={{ marginTop: '12px', marginBottom: 0, padding: '10px 14px', background: '#ECEEE4', borderRadius: '12px', border: '1.5px solid #C9D0BE', fontSize: '0.85rem', color: '#16301F' }}>
                        Downpayment ({b.tracker.downpayment.percent}% of the project price): <b>₱{b.tracker.downpayment.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</b>.
                        {' '}We'll send you a payment link when we confirm your booking.
                    </p>
                )}

                {/* Payments the office has requested (downpayment etc.), payable online */}
                {b.tracker?.pending_payments?.map(p => (
                    <div key={p.id} style={{ marginTop: '12px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '12px 16px', background: '#F7ECD2', borderRadius: '12px', border: '1.5px solid #EBD3A0' }}>
                        <div>
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#7A4E00', display: 'block', marginBottom: '2px' }}>Payment requested</span>
                            <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#1E1A16' }}>
                                {p.label} · ₱{p.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </span>
                        </div>
                        <Link
                            to={`/pay/${p.token}`}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 16px', background: '#1F3D2C', color: '#fff', borderRadius: 999, fontSize: '0.8rem', fontWeight: 700, textDecoration: 'none' }}
                        >
                            <CreditCard size={14} /> Pay now
                        </Link>
                    </div>
                ))}

                {/* Notes section if present */}
                {b.notes && (
                    <div style={{ marginTop: '16px', padding: '12px 16px', background: '#F5EFE3', borderRadius: '10px', border: '1px solid #EFE8DA' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#5E554A', display: 'block', marginBottom: '4px' }}>Notes</span>
                        <p style={{ margin: 0, fontSize: '0.85rem', color: '#5E554A', lineHeight: 1.5 }}>{b.notes}</p>
                    </div>
                )}

                {/* Completed Photo Proof */}
                {['Finished', 'Completed'].includes(b.status) && b.clock_out_photo_url && (
                    <div style={{ marginTop: '16px', padding: '16px', background: '#ECEEE4', borderRadius: '12px', border: '1px solid #C9D0BE' }}>
                        <h4 style={{ margin: '0 0 8px 0', fontSize: '0.85rem', color: '#16301F', fontWeight: 700 }}>
                            Service Completed Proof Photo
                        </h4>
                        <img 
                            src={b.clock_out_photo_url.startsWith('http') ? b.clock_out_photo_url : `${MEDIA_ROOT}${b.clock_out_photo_url}`} 
                            alt="Finished work proof" 
                            style={{
                                maxWidth: '400px',
                                width: '100%',
                                height: isPhone ? '180px' : '240px',
                                objectFit: 'cover',
                                borderRadius: '8px',
                                border: '1px solid #D8CCB6',
                                boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
                            }}
                        />
                    </div>
                )}

                {/* Project Hub: permission to feature this garden */}
                {portfolioByBooking[b.id] && (
                    <PortfolioConsentCard
                        entry={portfolioByBooking[b.id]}
                        onUpdated={entry => setPortfolioByBooking(prev => ({ ...prev, [entry.booking]: entry }))}
                    />
                )}
            </div>
    );

    // Phones: bookings still in motion swipe in a carousel; finished/cancelled ones are a list
    const ACTIVE_STATUSES = ['Pending', 'Confirmed', 'Preparing', 'In Progress', 'Installing', 'For Review'];
    const activeBookings = bookings.filter(b => ACTIVE_STATUSES.includes(b.status));
    const pastBookings = bookings.filter(b => !ACTIVE_STATUSES.includes(b.status));
    const sectionTitle = (text, n) => (
        <h3 style={{ margin: '0 0 12px', fontSize: '0.8rem', fontWeight: 700, color: '#3A332C', letterSpacing: '0.05em' }}>
            {text} <span style={{ color: '#6B6155' }}>({n})</span>
        </h3>
    );

    const s = {
        page: {
            minHeight: 'calc(100vh - 64px)',
            background: 'linear-gradient(160deg, #F5EFE3 0%, #ECEEE4 60%, #EFE8DA 100%)',
            padding: 'clamp(1rem, 4vw, 2.5rem) clamp(0.25rem, 2vw, 1.5rem)',
            fontFamily: 'var(--font-ui)',
        },
        card: {
            width: '100%',
            maxWidth: '1024px',
            margin: '0 auto',
            background: '#FFFFFF',
            borderRadius: '20px',
            border: '1.5px solid #E3D9C6',
            boxShadow: '0 8px 30px rgba(30,26,22, 0.05)',
            overflow: 'hidden',
            padding: 'clamp(1.25rem, 4vw, 2.5rem)',
        },
        header: {
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            marginBottom: '2rem',
            paddingBottom: '1.25rem',
            borderBottom: '1.5px solid #E3D9C6',
        },
        title: {
            fontFamily: 'var(--font-ui)',
            fontSize: 'clamp(1.5rem, 5vw, 2rem)',
            fontWeight: 700,
            color: '#1E1A16',
            letterSpacing: '-0.01em',
            margin: 0,
        },
        empty: {
            padding: '4rem 1rem',
            textAlign: 'center',
            color: '#6B6155',
            fontSize: '1rem',
            fontWeight: 500,
        },
        loading: {
            padding: '4rem 1rem',
            textAlign: 'center',
            color: '#6B6155',
            fontSize: '1rem',
            fontWeight: 500,
        },
    };

    return (
        <>
        <div style={s.page}>
            <style>{`
                @keyframes stepperPulse {
                    0% { box-shadow: 0 0 0 0 rgba(31,61,44, 0.4); }
                    70% { box-shadow: 0 0 0 10px rgba(31,61,44, 0); }
                    100% { box-shadow: 0 0 0 0 rgba(31,61,44, 0); }
                }
                .stepper-active-node {
                    animation: stepperPulse 2s infinite;
                }
                @media (max-width: 768px) {
                    .stepper-desc {
                        display: none !important;
                    }
                    .stepper-label {
                        font-size: 0.65rem !important;
                        margin-top: 4px !important;
                    }
                    .stepper-node {
                        width: 32px !important;
                        height: 32px !important;
                    }
                    .stepper-line, .stepper-line-fill {
                        top: 16px !important;
                    }
                }
                @media (max-width: 640px) {
                    .stepper { margin-top: 1.25rem !important; margin-bottom: 1.25rem !important; }
                    .stepper-labels-container { display: none !important; }
                    .stepper-mobile-caption { display: block !important; }
                }
                @media (max-width: 480px) {
                    .stepper-label {
                        font-size: 0.55rem !important;
                        font-weight: 700 !important;
                    }
                    .stepper-node {
                        width: 24px !important;
                        height: 24px !important;
                    }
                    .stepper-node span {
                        font-size: 0.7rem !important;
                    }
                    .stepper-line, .stepper-line-fill {
                        top: 12px !important;
                        height: 3px !important;
                    }
                }
            `}</style>
            <div style={s.card}>

                {/* Card Header */}
                <div style={{ ...s.header, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                    <h1 className="ui-page-title">My bookings</h1>
                    <button
                        onClick={() => setShowNewBookingModal(true)}
                        style={{
                            padding: '10px 20px',
                            background: '#1F3D2C',
                            color: '#FFFFFF',
                            border: 'none',
                            borderRadius: '12px',
                            fontSize: '0.85rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            boxShadow: '0 4px 12px rgba(31,61,44, 0.15)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            transition: 'all 0.2s',
                        }}
                        onMouseEnter={e => { e.currentTarget.style.background = '#1F3D2C'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = '#1F3D2C'; }}
                    >
                        <CalendarPlus size={16} /> Book a service
                    </button>
                </div>

                {loading ? (
                    <div style={s.loading}>Loading your bookings...</div>
                ) : bookings.length === 0 ? (
                    <div style={s.empty}>You don't have any bookings yet.</div>
                ) : isPhone ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
                        {activeBookings.length > 0 && (
                            <section>
                                {sectionTitle('In progress', activeBookings.length)}
                                <SwipeCarousel label="Bookings in progress" caption={i => activeBookings[i].status === 'For Review' ? 'Final Inspection' : activeBookings[i].status}>
                                    {activeBookings.map(renderBooking)}
                                </SwipeCarousel>
                            </section>
                        )}
                        {pastBookings.length > 0 && (
                            <section>
                                {sectionTitle('Past bookings', pastBookings.length)}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                    {pastBookings.map(renderBooking)}
                                </div>
                            </section>
                        )}
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                        {bookings.map(renderBooking)}
                    </div>
                )}

            </div>

            {/* New Service Booking Modal */}
            {showNewBookingModal && (
                <NewBookingModal
                    isOpen={showNewBookingModal}
                    onClose={() => setShowNewBookingModal(false)}
                    onSuccess={handleNewBookingSuccess}
                />
            )}
        </div>

        {ratingModal !== null && (
            <ServiceRatingModal
                bookingId={ratingModal}
                onClose={() => setRatingModal(null)}
                onSuccess={() => {
                    setReviewSuccessIds(prev => new Set([...prev, ratingModal]));
                    setRatingModal(null);
                }}
            />
        )}
        </>
    );
};

export default MyBookings;
