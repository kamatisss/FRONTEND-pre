import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle, Clock, XCircle, Leaf, CreditCard, Loader2, Shield } from 'lucide-react';
import { getProjectPayment, startProjectPayment } from '../services/api';
import { usePageScroll } from './ui/usePageScroll';

const POLL_MS = 3000;
const MAX_POLLS = 10; // ~30s for the e-wallet/bank confirmation to reach us

const peso = (v) => `₱${Number(v || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Header look per state; the payment state always comes from the server, never the URL
const HEADERS = {
  pending:   { Icon: CreditCard,  bg: 'from-accent to-accent-hover', title: 'Project Payment' },
  checking:  { Icon: Clock,       bg: 'from-info to-info',         title: 'Confirming Payment…' },
  paid:      { Icon: CheckCircle, bg: 'from-accent to-accent-hover', title: 'Payment Received!' },
  cancelled: { Icon: XCircle,     bg: 'from-ink-2 to-ink-muted',     title: 'Payment Request Cancelled' },
};

/**
 * /pay/:token — the link staff send for a project downpayment or installment.
 * Works without logging in; each "Pay" opens a fresh PayMongo checkout.
 */
export default function ProjectPayment() {
  const { token } = useParams();
  const [searchParams] = useSearchParams();
  const returned = searchParams.get('done') === '1';
  const navigate = useNavigate();

  const [req, setReq]         = useState(null);
  const [error, setError]     = useState('');
  const [polls, setPolls]     = useState(0);
  const [paying, setPaying]   = useState(false);
  const [payError, setPayError] = useState('');
  usePageScroll();

  useEffect(() => {
    getProjectPayment(token).then(setReq).catch(e => setError(e.message));
  }, [token]);

  // Back from PayMongo: the payment can land a moment after the redirect
  const waiting = req && req.status === 'PENDING' && returned && polls < MAX_POLLS;
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => {
      getProjectPayment(token).then(setReq).catch(() => {}).finally(() => setPolls(p => p + 1));
    }, POLL_MS);
    return () => clearTimeout(t);
  }, [waiting, polls, token]);

  const handlePay = async () => {
    setPaying(true);
    setPayError('');
    try {
      const { checkout_url } = await startProjectPayment(token);
      window.location.href = checkout_url;
    } catch (e) {
      setPayError(e.message);
      setPaying(false);
    }
  };

  if (error) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="bg-surface rounded-panel shadow-xl border border-line w-full max-w-md p-8 text-center">
          <XCircle size={48} className="mx-auto text-ink-subtle mb-3" />
          <h1 className="text-xl font-bold text-ink mb-2">Payment link not found</h1>
          <p className="text-sm text-ink-muted mb-6">{error} Please ask us for a new link.</p>
          <button onClick={() => navigate('/')}
            className="w-full py-3 bg-accent hover:bg-accent-hover text-white rounded-card font-bold border-none cursor-pointer">
            Go to Garden Studio
          </button>
        </div>
      </div>
    );
  }

  if (!req) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <Loader2 size={32} className="animate-spin text-accent" />
      </div>
    );
  }

  const state = req.status === 'PAID' ? 'paid'
    : req.status === 'CANCELLED' ? 'cancelled'
    : waiting ? 'checking'
    : 'pending';
  const { Icon, bg, title } = HEADERS[state];
  const sub = {
    pending: `Hi ${req.customer_first_name}! Here's the payment for your ${req.service.toLowerCase()} project.`,
    checking: 'Waiting for confirmation from your e-wallet or bank. This takes a few seconds.',
    paid: `Thank you, ${req.customer_first_name}! We've recorded your payment on your project.`,
    cancelled: 'This payment request is no longer active. Please contact us if you have questions.',
  }[state];

  return (
    <div className="min-h-screen bg-gradient-to-br from-sage-wash via-white to-canvas flex items-center justify-center p-4 sm:p-6">
      <div className="bg-surface rounded-panel shadow-2xl border border-line w-full max-w-lg overflow-hidden">

        <div className={`bg-gradient-to-r ${bg} px-6 sm:px-8 py-9 text-white text-center`}>
          <div className="flex justify-center mb-3">
            <Icon size={56} strokeWidth={1.5} className={`drop-shadow-lg ${state === 'checking' ? 'animate-pulse' : ''}`} />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold mb-1">{title}</h1>
          <p className="text-white/85 text-sm m-0">{sub}</p>
        </div>

        <div className="px-6 sm:px-8 py-6">
          <div className="flex items-center justify-center gap-2 mb-5">
            <Leaf size={20} className="text-accent" />
            <span className="text-lg font-bold text-ink tracking-tight">Garden Studio</span>
          </div>

          <div className="border border-dashed border-line rounded-card p-5 mb-5 space-y-3 bg-canvas/50 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-ink-muted font-medium">For</span>
              <span className="font-bold text-ink text-right">{req.label}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-ink-muted font-medium">Project</span>
              <span className="font-bold text-ink text-right">{req.service} · Booking #{req.booking_id}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-ink-muted font-medium">Project price</span>
              <span className="font-bold text-ink">{peso(req.project_total)}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-ink-muted font-medium">Balance {state === 'paid' ? 'now' : 'before this payment'}</span>
              <span className="font-bold text-ink">{peso(req.project_balance)}</span>
            </div>
          </div>

          <div className="bg-sage-wash border border-sage-tint rounded-card p-5 flex justify-between items-center mb-5">
            <span className="text-accent font-bold text-sm ">
              {state === 'paid' ? 'Amount Paid' : 'Amount Due'}
            </span>
            <span className="text-2xl font-bold text-accent">{peso(req.amount)}</span>
          </div>

          {state === 'pending' && returned && polls >= MAX_POLLS && (
            <p className="text-xs text-ink-muted text-center mb-4 leading-relaxed">
              We haven't received the confirmation yet. If you already paid, it will update shortly; there's no need to pay twice.
            </p>
          )}
          {payError && <p className="text-xs text-danger text-center mb-4">{payError}</p>}

          {state === 'pending' && (
            <>
              <button
                onClick={handlePay}
                disabled={paying}
                className="w-full flex items-center justify-center gap-2 py-3.5 bg-accent hover:bg-accent-hover disabled:bg-sage text-white rounded-card font-bold transition-all shadow-md active:scale-95 border-none cursor-pointer"
              >
                {paying ? <Loader2 size={18} className="animate-spin" /> : <CreditCard size={18} />}
                Pay {peso(req.amount)}
              </button>
              <p className="text-[11px] text-ink-subtle text-center mt-2 mb-0">QR Ph · GCash · Maya · Card</p>
            </>
          )}
          {state === 'paid' && (
            <button onClick={() => navigate('/my-bookings')}
              className="w-full py-3 bg-accent hover:bg-accent-hover text-white rounded-card font-bold border-none cursor-pointer">
              View My Bookings
            </button>
          )}

          <div className="flex gap-2.5 items-start mt-6 pt-4 border-t border-line">
            <Shield size={16} className="text-accent shrink-0 mt-0.5" />
            <p className="text-[11px] text-ink-subtle leading-normal m-0">
              You pay on PayMongo's secure page. We never see your card or e-wallet details.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
