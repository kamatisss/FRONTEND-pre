import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle, Clock, XCircle, Leaf, ShoppingBag, ClipboardList, CreditCard, Loader2 } from 'lucide-react';
import { getOrderReceipt, createCheckoutSession } from '../services/api';
import { usePageScroll } from './ui/usePageScroll';

const POLL_MS = 3000;
const MAX_POLLS = 10; // ~30s for the GCash/Maya confirmation to reach us

// Header look per state; the payment state always comes from the server, never the URL
const HEADERS = {
  paid:      { Icon: CheckCircle, bg: 'from-accent to-accent-hover', title: 'Payment Received!', sub: 'Thank you! Your order is paid and will be prepared for delivery.' },
  cod:       { Icon: CheckCircle, bg: 'from-accent to-accent-hover', title: 'Order Confirmed!', sub: 'Your garden order has been placed and is awaiting processing.' },
  checking:  { Icon: Clock,       bg: 'from-info to-info',         title: 'Confirming Payment…', sub: 'Waiting for confirmation from your e-wallet or bank. This takes a few seconds.' },
  unpaid:    { Icon: Clock,       bg: 'from-warning-border to-warning-border',     title: 'Payment Not Completed', sub: 'Your order is saved. Finish paying to confirm it.' },
  expired:   { Icon: XCircle,     bg: 'from-ink-2 to-ink-muted',     title: 'Order Expired', sub: 'This order was not paid in time and has been cancelled.' },
};

export default function OrderSuccess() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const orderId   = searchParams.get('order_id');
  const token     = searchParams.get('token');
  const cancelled = searchParams.get('cancelled') === '1';

  const [order, setOrder]     = useState(null);
  const [loadError, setError] = useState('');
  const error = orderId ? loadError : 'No order to show.';
  const [polls, setPolls]     = useState(0);
  const [paying, setPaying]   = useState(false);
  const [payError, setPayError] = useState('');
  usePageScroll();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!orderId) return;
    getOrderReceipt(orderId, token).then(setOrder).catch(e => setError(e.message));
  }, [orderId, token]);

  // Coming back from PayMongo, the payment can land a moment after the redirect
  const waiting = order && order.payment_method === 'online' && order.payment_status === 'Pending'
    && order.status !== 'Cancelled' && !cancelled && polls < MAX_POLLS;
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => {
      getOrderReceipt(orderId, token).then(setOrder).catch(() => {}).finally(() => setPolls(p => p + 1));
    }, POLL_MS);
    return () => clearTimeout(t);
  }, [waiting, polls, orderId, token]);

  const handlePayNow = async () => {
    setPaying(true);
    setPayError('');
    try {
      const { checkout_url } = await createCheckoutSession(order.id);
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
          <h1 className="text-xl font-bold text-ink mb-2">Order not found</h1>
          <p className="text-sm text-ink-muted mb-6">{error}</p>
          <button onClick={() => navigate('/my-orders')}
            className="w-full py-3 bg-accent hover:bg-accent-hover text-white rounded-card font-bold border-none cursor-pointer">
            View My Orders
          </button>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <Loader2 size={32} className="animate-spin text-accent" />
      </div>
    );
  }

  const isCod = order.payment_method === 'cod';
  const state = order.payment_status === 'Paid' ? 'paid'
    : order.status === 'Cancelled' ? 'expired'
    : isCod ? 'cod'
    : waiting ? 'checking'
    : 'unpaid';
  const { Icon, bg, title, sub } = HEADERS[state];
  const placed = new Date(order.created_at);

  return (
    <>
      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { background: white !important; }
          .print-container { box-shadow: none !important; border: none !important; }
        }
      `}</style>

      <div className="min-h-screen bg-gradient-to-br from-sage-wash via-white to-canvas flex items-center justify-center p-6">
        <div className="print-container bg-surface rounded-panel shadow-2xl border border-line w-full max-w-lg overflow-hidden">

          {/* ── Header ── */}
          <div className={`bg-gradient-to-r ${bg} px-8 py-10 text-white text-center`}>
            <div className="flex justify-center mb-4">
              <Icon size={64} strokeWidth={1.5} className={`drop-shadow-lg ${state === 'checking' ? 'animate-pulse' : ''}`} />
            </div>
            <h1 className="text-3xl font-bold mb-1">{title}</h1>
            <p className="text-white/80 text-sm">{sub}</p>
          </div>

          {/* ── Receipt Body ── */}
          <div className="px-8 py-6">

            {/* Brand */}
            <div className="flex items-center justify-center gap-2 mb-5">
              <Leaf size={20} className="text-accent" />
              <span className="text-lg font-bold text-ink tracking-tight">Garden Studio</span>
            </div>

            {/* Section label: Order Details */}
            <div className="text-caption font-bold text-ink-subtle mb-2 px-1">
              Order Details
            </div>

            {/* Order Meta */}
            <div className="border border-dashed border-line rounded-card p-5 mb-6 space-y-3 bg-canvas/50">
              <div className="flex justify-between text-sm">
                <span className="text-ink-muted font-medium">Order Number</span>
                <span className="font-bold text-ink">#{order.id}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-ink-muted font-medium">Customer</span>
                <span className="font-bold text-ink">{order.customer_name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-ink-muted font-medium">Placed</span>
                <span className="font-bold text-ink">
                  {placed.toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' })}{' '}
                  {placed.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-ink-muted font-medium">Payment Method</span>
                <span className="font-bold text-ink">
                  {isCod ? 'Cash on Delivery (COD)' : 'Online (QR Ph / GCash / Maya / Card)'}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-ink-muted font-medium">Payment Status</span>
                <span className={`font-bold ${order.payment_status === 'Paid' ? 'text-accent' : 'text-warning'}`}>
                  {order.payment_status}
                </span>
              </div>
              {order.items.length > 0 && (
                <div className="pt-2 border-t border-line text-xs text-ink-muted space-y-1">
                  {order.items.map((it, i) => (
                    <div key={i} className="flex justify-between">
                      <span>{it.name}</span><span className="font-bold">×{it.quantity}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Total */}
            <div className="bg-sage-wash border border-sage-tint rounded-card p-5 flex flex-col gap-1.5 mb-6">
              <div className="flex justify-between items-center">
                <span className="text-accent font-bold text-sm ">
                  {state === 'paid' ? 'Total Paid' : 'Total Payable'}
                </span>
                <span className="text-2xl font-bold text-accent">
                  ₱{Number(order.total_price).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                </span>
              </div>
              {state === 'cod' && (
                <div className="text-[10px] text-accent/80 font-semibold border-t border-sage-soft pt-1.5 mt-0.5 leading-normal">
                  * Please prepare the exact amount to be paid to the delivery driver upon arrival.
                </div>
              )}
            </div>

            {state === 'unpaid' && (
              <p className="text-xs text-ink-muted text-center mb-4 leading-relaxed">
                {polls >= MAX_POLLS
                  ? "We haven't received the confirmation yet. If you already paid, it will update shortly; there's no need to pay twice."
                  : 'Unpaid online orders are cancelled after a while and the items go back on sale.'}
              </p>
            )}
            {payError && <p className="text-xs text-danger text-center mb-4">{payError}</p>}

            {/* ── Actions ── */}
            <div className="no-print flex flex-col gap-3">
              {state === 'unpaid' && (
                <button
                  onClick={handlePayNow}
                  disabled={paying}
                  className="w-full flex items-center justify-center gap-2 py-3 bg-accent hover:bg-accent-hover disabled:bg-sage text-white rounded-card font-bold transition-all shadow-md active:scale-95 border-none cursor-pointer"
                >
                  {paying ? <Loader2 size={18} className="animate-spin" /> : <CreditCard size={18} />}
                  Pay Now with QR Ph / GCash / Maya / Card
                </button>
              )}
              <button
                onClick={() => navigate('/my-orders')}
                className={`w-full flex items-center justify-center gap-2 py-3 rounded-card font-bold transition-all active:scale-95 cursor-pointer ${
                  state === 'unpaid'
                    ? 'bg-surface hover:bg-canvas text-ink-2 border border-line'
                    : 'bg-accent hover:bg-accent-hover text-white shadow-md border-none'
                }`}
              >
                <ClipboardList size={18} />
                View Orders
              </button>
              <button
                onClick={() => navigate('/shop')}
                className="w-full flex items-center justify-center gap-2 py-3 bg-surface hover:bg-canvas text-ink-2 border border-line rounded-card font-bold transition-all active:scale-95 cursor-pointer"
              >
                <ShoppingBag size={18} />
                Back to Shop
              </button>
            </div>
          </div>

          {/* ── Footer ── */}
          <div className="bg-canvas border-t border-line px-8 py-4 text-center">
            <p className="text-xs text-ink-subtle">
              Thank you for choosing <span className="font-bold text-accent">Garden Studio</span>. Happy gardening! 🌿
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
