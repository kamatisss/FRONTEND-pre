import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import useDialog from './ui/useDialog';
import { useDesign } from '../context/DesignContext';
import {
  ShoppingCart, X, CreditCard, Loader2, Truck,
  Pencil, Trash2, Leaf, GripVertical, Minus,
  ChevronUp, ChevronDown, Package,
} from 'lucide-react';
import { submitOrder, createCheckoutSession, getPricing, getEstimate } from '../services/api';
import { workDaysText, capitalise } from '../data/projectLength';
import { normalizePhMobile, codBlockReason, PHONE_HINT } from '../services/checkout';
import { useAuth } from '../context/AuthContext';
import { lotArea, lotOf } from '../data/lot';
import { designTips } from '../data/designTips';
import AddressPicker from './AddressPicker';
import { addressReady, toPayload, rememberAddress } from '../data/address';

import { useMe, phoneDiffers, saveMyPhone } from '../services/me';
import SavePhoneToggle from './ui/SavePhoneToggle';
/* ─────────────────────────────────────────────────────────────────────────
   GLOBAL STYLES
───────────────────────────────────────────────────────────────────────── */
const STYLE_ID = 'psp-global-styles-v4';   // bump when the CSS below changes (it is injected once)
if (typeof document !== 'undefined') {
  let s = document.getElementById(STYLE_ID);
  if (!s) {
    s = document.createElement('style');
    s.id = STYLE_ID;
    document.head.appendChild(s);
  }
  s.textContent = `

    @keyframes psp-panelIn {
      from { opacity: 0; transform: scale(0.97) translateY(10px); }
      to   { opacity: 1; transform: scale(1) translateY(0); }
    }
    @keyframes psp-modalIn {
      from { opacity: 0; transform: scale(0.95) translateY(12px); }
      to   { opacity: 1; transform: scale(1) translateY(0); }
    }
    /* "Reduce motion" (OS setting): the checkout dialog just appears, the summary pill stays still */
    @media (prefers-reduced-motion: reduce) {
      .psp-root [role="dialog"] { animation: none !important; }
      .psp-pill { animation: none !important; }   /* no endless floating either */
    }
    @keyframes psp-spin {
      from { transform: rotate(0deg); }
      to   { transform: rotate(360deg); }
    }
    @keyframes psp-rowIn {
      from { opacity: 0; transform: translateX(-6px); }
      to   { opacity: 1; transform: translateX(0); }
    }
    @keyframes psp-pillFloat {
      0%, 100% { transform: translateY(0px); box-shadow: 0 8px 32px rgba(15,23,42,0.08), 0 0 0 1px rgba(16,185,129,0.2); }
      50%       { transform: translateY(-3px); box-shadow: 0 14px 40px rgba(15,23,42,0.12), 0 0 0 1px rgba(16,185,129,0.35); }
    }
    @keyframes psp-badgePop {
      0%   { transform: scale(0.6); opacity: 0; }
      70%  { transform: scale(1.15); }
      100% { transform: scale(1); opacity: 1; }
    }
    @keyframes psp-shimmer {
      from { background-position: -200% center; }
      to   { background-position: 200% center; }
    }

    .psp-root * { box-sizing: border-box; font-family: 'Inter', system-ui, sans-serif; }

    /* Scrollbar */
    .psp-scroll::-webkit-scrollbar { width: 3px; }
    .psp-scroll::-webkit-scrollbar-track { background: transparent; }
    .psp-scroll::-webkit-scrollbar-thumb { background: rgba(16,185,129,0.25); border-radius: 99px; }
    .psp-scroll::-webkit-scrollbar-thumb:hover { background: rgba(16,185,129,0.5); }

    /* Row */
    .psp-item-row {
      animation: psp-rowIn 0.24s cubic-bezier(.22,1,.36,1) both;
      transition: background 0.15s;
    }
    .psp-item-row:hover { background: #f8fafc !important; }

    /* Icon buttons */
    .psp-icon-btn {
      border: none; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
      transition: all 0.15s cubic-bezier(.22,1,.36,1);
      position: relative;
    }
    .psp-icon-btn:hover { transform: scale(1.1); }
    .psp-icon-btn:active { transform: scale(0.93); }

    /* Tooltip */
    .psp-tooltip {
      position: absolute;
      bottom: calc(100% + 7px);
      left: 50%; transform: translateX(-50%);
      background: rgba(15,23,42,0.95);
      color: #fff; font-size: 10px; font-weight: 600;
      padding: 4px 9px; border-radius: 6px;
      white-space: nowrap; pointer-events: none;
      opacity: 0; transition: opacity 0.15s;
      z-index: 300;
      letter-spacing: 0.03em;
    }
    .psp-icon-btn:hover .psp-tooltip { opacity: 1; }

    /* Pill trigger */
    .psp-pill {
      display: flex; align-items: center; gap: 12px;
      padding: 10px 10px 10px 16px;
      background: rgba(255, 255, 255, 0.96);
      backdrop-filter: blur(20px) saturate(1.5);
      -webkit-backdrop-filter: blur(20px) saturate(1.5);
      border: 1px solid rgba(16,185,129,0.3);
      border-radius: 99px;
      cursor: pointer;
      animation: psp-pillFloat 3s ease-in-out infinite;
      user-select: none;
    }
    .psp-pill:hover {
      animation: none;
      transform: scale(1.02);
      border-color: rgba(16,185,129,0.5);
      box-shadow: 0 12px 40px rgba(15,23,42,0.12), 0 0 0 1px rgba(16,185,129,0.35);
    }
    .psp-pill:active { transform: scale(0.98); }

    /* Checkout button */
    .psp-checkout-btn {
      width: 100%; padding: 13px 20px;
      background: linear-gradient(135deg, #059669 0%, #10b981 100%);
      color: #fff; border: none; border-radius: 12px;
      font-weight: 800; font-size: 0.78rem; letter-spacing: 0.07em; text-transform: uppercase;
      cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 9px;
      box-shadow: 0 4px 20px rgba(16,185,129,0.25), inset 0 1px 0 rgba(255,255,255,0.2);
      transition: all 0.2s cubic-bezier(.34,1.56,.64,1);
      position: relative; overflow: hidden;
    }
    .psp-checkout-btn::after {
      content: '';
      position: absolute; inset: 0;
      background: linear-gradient(135deg, rgba(255,255,255,0.12) 0%, transparent 60%);
      opacity: 0; transition: opacity 0.2s;
    }
    .psp-checkout-btn:hover { transform: translateY(-2px); box-shadow: 0 8px 28px rgba(16,185,129,0.4), inset 0 1px 0 rgba(255,255,255,0.2); }
    .psp-checkout-btn:hover::after { opacity: 1; }
    .psp-checkout-btn:active { transform: translateY(0); }
    .psp-checkout-btn:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }

    /* Submit button */
    .psp-submit-btn {
      width: 100%; padding: 14px 20px; border: none; border-radius: 12px;
      font-weight: 800; font-size: 0.78rem; letter-spacing: 0.07em; text-transform: uppercase;
      cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 10px;
      transition: all 0.2s cubic-bezier(.34,1.56,.64,1);
      position: relative; overflow: hidden;
    }
    .psp-submit-btn::after {
      content: '';
      position: absolute; inset: 0;
      background: linear-gradient(135deg, rgba(255,255,255,0.1) 0%, transparent 60%);
      opacity: 0; transition: opacity 0.2s;
    }
    .psp-submit-btn:hover { transform: translateY(-2px); }
    .psp-submit-btn:hover::after { opacity: 1; }
    .psp-submit-btn:active { transform: translateY(0); }
    .psp-submit-btn:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }

    /* Input fields */
    .psp-field {
      width: 100%; padding: 11px 14px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 10px; color: #0f172a;
      font-size: 0.85rem; font-weight: 500; outline: none;
      box-sizing: border-box;
      transition: border-color 0.2s, box-shadow 0.2s, background 0.2s;
      font-family: 'Inter', system-ui, sans-serif;
    }
    .psp-field::placeholder { color: #94a3b8; }
    .psp-field:focus {
      border-color: #10b981;
      box-shadow: 0 0 0 3px rgba(16,185,129,0.15);
      background: #ffffff;
    }

    /* Payment card */
    .psp-pay-card {
      flex: 1; padding: 14px 10px; border-radius: 12px; cursor: pointer;
      display: flex; flex-direction: column; align-items: center; gap: 8px;
      transition: all 0.2s cubic-bezier(.22,1,.36,1);
    }
    .psp-pay-card:hover { transform: translateY(-1px); }
  `;
}

/* ─────────────────────────────────────────────────────────────────────────
   DESIGN TOKENS — kept in sync with system palette
───────────────────────────────────────────────────────────────────────── */
const C = {
  // Surfaces
  panel:       'rgba(255, 255, 255, 0.98)',
  panelBorder: '#cbd5e1',
  header:      '#f8fafc',
  surface:     '#f1f5f9',
  surfaceHov:  '#e2e8f0',
  // Brand green
  green:       '#10b981',
  greenDark:   '#059669',
  greenDeep:   '#047857',
  greenDim:    '#ecfdf5',
  greenDimBdr: '#a7f3d0',
  greenGlow:   'rgba(16, 185, 129, 0.15)',
  // Text
  text:        '#0f172a',
  textMid:     '#475569',
  textDim:     '#64748b',
  // Danger
  red:         '#ef4444',
  redDim:      '#fef2f2',
  // Borders
  border:      '#e2e8f0',
  borderMid:   '#cbd5e1',
  // Mono font
  mono:        '"Courier New", ui-monospace, monospace',
};

/* ─────────────────────────────────────────────────────────────────────────
   SMALL SHARED ATOMS
───────────────────────────────────────────────────────────────────────── */
const Label = ({ children, style }) => (
  <span style={{
    fontSize: 9.5, fontWeight: 700, color: C.textDim,
    textTransform: 'uppercase', letterSpacing: '0.1em',
    ...style,
  }}>{children}</span>
);

const IconBtn = ({ onClick, bg, color, tooltip, size = 28, radius = 8, children }) => (
  <button
    type="button"
    aria-label={tooltip}
    className="psp-icon-btn"
    onClick={onClick}
    style={{ width: size, height: size, borderRadius: radius, background: bg, color }}
  >
    {children}
    {tooltip && <span className="psp-tooltip">{tooltip}</span>}
  </button>
);

/* color dot for items — cycles through nature-ish hues */
const hues = [142, 160, 120, 175, 100, 195, 80];
const Dot = ({ i }) => (
  <span style={{
    width: 7, height: 7, borderRadius: '50%', flexShrink: 0,
    background: `hsl(${hues[i % hues.length]}, 60%, 52%)`,
  }} />
);

/* ─────────────────────────────────────────────────────────────────────────
   MAIN COMPONENT
───────────────────────────────────────────────────────────────────────── */
// onCheckout: optional override (the guest Studio asks visitors to sign in first)
// compact: phones. Starts as the pill and opens to the screen width.
// onOpenChange(open): told when the panel opens or closes (the Studio moves its other floating buttons aside).
export default function ProjectSummaryPanel({ onCheckout, compact = false, onOpenChange }) {
  const { totalCost, costBreakdown, state, dispatch, ground } = useDesign();
  const { placedItems } = state;

  /* ── UI state ── */
  const [minimized, setMinimized]       = useState(false);
  const [collapsed, setCollapsedState]  = useState(compact);
  const setCollapsed = (v) => { setCollapsedState(v); onOpenChange?.(!v); };
  const [showCheckout, setShowCheckout] = useState(false);
  // null = not typed yet: show what My account holds (name, email, mobile)
  const [formData, setFormData]         = useState({ name: null, email: null, phone: null });
  const [deliveryAddress, setDeliveryAddress] = useState(null);   // AddressPicker value (pinned, Quezon)
  const [payMethod, setPayMethod]       = useState('online');
  const [loading, setLoading]           = useState(false);
  const [shippingFee, setShippingFee]   = useState(150);   // from the admin rate card
  const [codMax, setCodMax]             = useState(5000);  // COD cap, also from the rate card
  const { user, applyTokens } = useAuth() || {};
  const me = useMe();
  const fields = {
    name: formData.name ?? (me ? `${me.first_name} ${me.last_name}`.trim() : ''),
    email: formData.email ?? me?.email ?? '',
    phone: formData.phone ?? me?.phone ?? '',
  };
  const [savePhone, setSavePhone] = useState(null);   // null = default: save only if the account has no number yet
  const savePhoneOn = savePhone ?? !me?.phone;
  const [installEst, setInstallEst]     = useState(null);  // { low, high } with crew installation
  // The checkout dialog: focus inside, Tab kept in, Escape closes (not while the order is being placed)
  const dialogRef = useDialog(showCheckout, () => setShowCheckout(false), { busy: loading });

  useEffect(() => {
    getPricing().then(p => {
      setShippingFee(Number(p.shipping_fee));
      setCodMax(Number(p.cod_max_amount ?? 5000));
    }).catch(() => {});
  }, []);

  const codBlocked = codBlockReason({ total: totalCost + shippingFee, codMax, loggedIn: !!user });
  // Cash on delivery stopped being allowed (total over the limit…): switch to paying now.
  // Adjusted while rendering rather than in an effect, so there's no extra render with COD shown.
  if (codBlocked && payMethod === 'cod') setPayMethod('online');
  const phoneInvalid = fields.phone.trim() !== '' && !normalizePhMobile(fields.phone);

  // Installed-by-our-crew estimate from the rate card (debounced while the design changes)
  const itemCounts = JSON.stringify(placedItems.reduce((acc, i) => {
    if (i.productId != null) acc[i.productId] = (acc[i.productId] || 0) + 1;
    return acc;
  }, (ground?.entries || []).reduce((acc, g) => ({ ...acc, [g.plant_id]: g.area_sqm }), {})));   // groundcover: m²
  const lot = lotOf(state.dimensions);   // the same (clamped) lot the 3D ground shows
  const area = lotArea(lot);   // the yard's own shape when it has one
  // A design from the AI Designer keeps an open lawn: priced as turf (or left alone), like the designer did
  const plan = state.dimensions?.gardenPlan;
  // A hand-made design: lawn everywhere but the beds round its plants (data/plantBeds.js)
  const lawnSqm = plan?.lawn ? Number(plan.lawn_area) || 0 : Math.max(0, Math.round(area - (ground?.bedArea || 0)));
  const newLawn = plan?.newLawn !== false;
  // Bed edging the customer added in the AI Designer (a lawn garden's upgrade): by the beds' edge as they are now
  const edgingM = plan?.edging && !plan?.lawn ? Number(ground?.beds?.edge) || 0 : 0;
  // Design tips (data/designTips.js): the planting rules as gentle suggestions; dismissed ones stay hidden this visit
  const [dismissedTips, setDismissedTips] = useState(() => new Set());
  const tips = designTips(placedItems, state.products, { ground, lotWidth: lot.width }).filter(t => !dismissedTips.has(t.id)).slice(0, 3);
  useEffect(() => {
    const counts = JSON.parse(itemCounts);
    const items = Object.entries(counts).map(([product_id, quantity]) => ({ product_id: Number(product_id), quantity }));
    if (!items.length) return undefined;  // nothing to estimate (the line is hidden below)
    const t = setTimeout(() => {
      getEstimate(items, area, lawnSqm ? { sqm: lawnSqm, newLawn } : null, edgingM)
        .then(e => setInstallEst({ low: e.low, high: e.high, duration: e.duration })).catch(() => setInstallEst(null));
    }, 600);
    return () => clearTimeout(t);
  }, [itemCounts, area, lawnSqm, newLawn, edgingM]);

  /* ── Drag ── */
  const panelRef  = useRef(null);
  const drag      = useRef({ active: false, sx: 0, sy: 0, ox: 0, oy: 0 });
  const [pos, setPos] = useState({ x: 0, y: 0 });

  const onDragStart = useCallback((e) => {
    if (e.button !== 0) return;
    drag.current = { active: true, sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y };
    e.preventDefault();
  }, [pos]);

  useEffect(() => {
    const onMove = (e) => {
      if (!drag.current.active) return;
      setPos({
        x: drag.current.ox + (e.clientX - drag.current.sx),
        y: drag.current.oy + (e.clientY - drag.current.sy),
      });
    };
    const onUp = () => { drag.current.active = false; };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  }, []);

  /* ── Handlers ── */
  const handleEdit = (itemId) => dispatch({ type: 'START_EDITING', payload: itemId });

  const handleRemoveAll = (itemName) =>
    placedItems.filter(p => p.name === itemName).forEach(p =>
      dispatch({ type: 'REMOVE_ITEM', payload: p.id })
    );

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (!placedItems.length) return;
    const phone = normalizePhMobile(fields.phone);
    if (!phone) { alert(PHONE_HINT); return; }
    if (!addressReady(deliveryAddress)) {
      alert('Choose your town and barangay, enter your street, and pin your house on the map.');
      return;
    }
    setLoading(true);
    try {
      const items = costBreakdown.map(item => {
        const product = state.products?.find(p => p.name === item.name);
        return { id: product?.id ?? null, quantity: item.quantity };
      }).filter(i => i.id !== null);

      const orderPayload = {
        customer_name: fields.name,
        customer_email: fields.email,
        customer_phone: phone,
        address: toPayload(deliveryAddress),
        payment_method: payMethod,
        items,
      };

      const orderResult = await submitOrder(orderPayload);
      await rememberAddress(deliveryAddress);
      if (savePhoneOn && phoneDiffers(me, phone)) await saveMyPhone(phone, applyTokens);

      if (payMethod === 'online') {
        const receiptUrl = `/order-success?order_id=${orderResult.order_id}&token=${orderResult.receipt_token}`;
        dispatch({ type: 'CLEAR_DESIGN' });
        try {
          const sessionData = await createCheckoutSession(orderResult.order_id);
          window.location.href = sessionData.checkout_url;
        } catch {
          // The order exists; its receipt page offers "Pay now" to retry
          window.location.href = `${receiptUrl}&cancelled=1`;
        }
      } else {
        dispatch({ type: 'CLEAR_DESIGN' });
        setShowCheckout(false);
        setMinimized(false);
        setFormData({ name: null, email: null, phone: null });
        setDeliveryAddress(null);
        alert('🌿 Order confirmed! Your garden will be delivered. Pay on arrival.');
        setLoading(false);
      }
    } catch (err) {
      alert(`Checkout failed: ${err.message}`);
      setLoading(false);
    }
  };

  /* ═══════════════════════════════════════════════════════════
     PILL (collapsed) STATE
  ═══════════════════════════════════════════════════════════ */
  if (collapsed) {
    return (
      <div
        className="psp-root"
        style={{
          position: 'absolute', bottom: 0, right: 0,
          transform: `translate(${pos.x}px, ${pos.y}px)`,
          userSelect: 'none',
        }}
      >
        {/* A button for keyboards and screen readers too (it was only clickable): on phones it is the way to checkout */}
        <div className="psp-pill" role="button" tabIndex={0}
          aria-label={`Open project summary: ₱${totalCost.toLocaleString()}, ${placedItems.length} ${placedItems.length === 1 ? 'item' : 'items'}`}
          onClick={() => setCollapsed(false)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setCollapsed(false); } }}>
          {/* Brand icon */}
          <span style={{
            width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
            background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 2px 8px rgba(16,185,129,0.25)',
          }}>
            <Leaf size={15} color="#fff" />
          </span>

          {/* Cost + count */}
          <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1 }}>
            <span style={{ fontSize: 13, fontWeight: 900, color: C.text, letterSpacing: '-0.02em' }}>
              ₱{totalCost.toLocaleString()}
            </span>
            <span style={{ fontSize: 9.5, color: C.textDim, fontWeight: 600, letterSpacing: '0.07em', textTransform: 'uppercase', marginTop: 3 }}>
              {placedItems.length} {placedItems.length === 1 ? 'item' : 'items'}
            </span>
          </div>

          {/* CTA chip */}
          <span style={{
            background: 'linear-gradient(135deg, #059669, #10b981)',
            color: '#fff', fontSize: 10, fontWeight: 800,
            borderRadius: 99, padding: '5px 12px',
            letterSpacing: '0.06em', textTransform: 'uppercase',
            boxShadow: '0 2px 8px rgba(16,185,129,0.25)',
            whiteSpace: 'nowrap',
          }}>
            View
          </span>
        </div>
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════
     FULL PANEL
  ═══════════════════════════════════════════════════════════ */
  return (
    <div className="psp-root">
      {/* ── PANEL ── */}
      <div
        ref={panelRef}
        style={{
          position: 'absolute', bottom: 0, right: 0,
          transform: compact ? 'none' : `translate(${pos.x}px, ${pos.y}px)`,
          width: compact ? 'calc(100vw - 24px)' : 358,
          maxHeight: compact ? 'calc(100dvh - 200px)' : undefined,
          overflowY: compact ? 'auto' : undefined,
          background: C.panel,
          backdropFilter: 'blur(24px) saturate(1.7)',
          WebkitBackdropFilter: 'blur(24px) saturate(1.7)',
          border: `1px solid ${C.panelBorder}`,
          borderRadius: 18,
          boxShadow: `0 20px 60px rgba(15,23,42,0.08), 0 2px 8px rgba(15,23,42,0.04), inset 0 1px 0 rgba(255,255,255,0.6)`,
          overflow: 'hidden',
          animation: 'psp-panelIn 0.3s cubic-bezier(.22,1,.36,1) both',
          userSelect: 'none',
        }}
      >
        {/* ── HEADER ── */}
        <div
          onMouseDown={onDragStart}
          style={{
            padding: '13px 14px 13px 12px',
            background: C.header,
            borderBottom: `1px solid ${C.border}`,
            display: 'flex', alignItems: 'center', gap: 9,
            cursor: 'grab',
          }}
        >
          {/* Drag grip */}
          <span style={{ color: C.textDim, display: 'flex', padding: '0 2px', opacity: 0.5 }}>
            <GripVertical size={14} />
          </span>

          {/* Icon */}
          <div style={{
            width: 32, height: 32, borderRadius: 10, flexShrink: 0,
            background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 2px 8px rgba(16,185,129,0.25)',
          }}>
            <Package size={14} color="#fff" />
          </div>

          {/* Title */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: '0.83rem', fontWeight: 800, color: C.text, letterSpacing: '-0.02em', lineHeight: 1.2 }}>
              Project Summary
            </p>
            <p style={{ margin: 0, marginTop: 2, fontSize: 9.5, color: C.textDim, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              {placedItems.length} {placedItems.length === 1 ? 'item' : 'items'} selected
            </p>
          </div>

          {/* Controls */}
          <div style={{ display: 'flex', gap: 5 }}>
            <IconBtn
              onClick={() => setMinimized(m => !m)}
              bg={C.surface} color={C.textMid}
              tooltip={minimized ? 'Expand' : 'Minimize'}
            >
              {minimized ? <ChevronDown size={13} /> : <Minus size={13} />}
            </IconBtn>
            <IconBtn
              onClick={() => setCollapsed(true)}
              bg={C.surface} color={C.textMid}
              tooltip="Compact view"
            >
              <ChevronUp size={13} />
            </IconBtn>
          </div>
        </div>

        {/* ── BODY (collapses on minimize) ── */}
        <div style={{
          maxHeight: minimized ? 0 : 560,
          overflow: 'hidden',
          transition: 'max-height 0.38s cubic-bezier(.22,1,.36,1)',
        }}>

          {/* Item list */}
          <div className="psp-scroll" style={{ maxHeight: 272, overflowY: 'auto' }}>
            {placedItems.length === 0 ? (
              /* Empty state */
              <div style={{ padding: '36px 24px', textAlign: 'center' }}>
                <div style={{
                  width: 56, height: 56, borderRadius: '50%',
                  background: C.greenDim, border: `1px solid ${C.greenDimBdr}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  margin: '0 auto 16px',
                }}>
                  <Leaf size={24} color={C.green} style={{ opacity: 0.65 }} />
                </div>
                <p style={{ margin: 0, fontSize: '0.82rem', fontWeight: 700, color: C.textMid }}>
                  Your garden is empty
                </p>
                <p style={{ margin: '5px 0 0', fontSize: '0.73rem', color: C.textDim, fontStyle: 'italic', lineHeight: 1.5 }}>
                  Place plants from the library to start designing
                </p>
              </div>
            ) : (
              <>
                {/* Column headers */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 44px 76px',
                  padding: '7px 16px',
                  borderBottom: `1px solid ${C.border}`,
                  background: 'rgba(255,255,255,0.02)',
                }}>
                  {[['Item', 'left'], ['Qty', 'center'], ['Total', 'right']].map(([h, align]) => (
                    <Label key={h} style={{ textAlign: align }}>{h}</Label>
                  ))}
                </div>

                {tips.length > 0 && (
                  <div role="region" aria-label="Design tips" style={{ margin: '10px 12px 4px', padding: '10px 12px', borderRadius: 12,
                    background: '#F0FDF4', border: '1px solid #BBF7D0' }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#166534', letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: 6 }}>
                      Design tips
                    </div>
                    {tips.map(t => (
                      <div key={t.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12, color: '#14532D', lineHeight: 1.45, marginTop: 4 }}>
                        <span style={{ flex: 1 }}>{t.text}</span>
                        <button type="button" aria-label="Hide this tip" title="Hide this tip"
                          onClick={() => setDismissedTips(prev => new Set(prev).add(t.id))}
                          style={{ border: 'none', background: 'transparent', color: '#4D7C0F', cursor: 'pointer', fontSize: 14, lineHeight: 1, padding: '0 2px', minWidth: 24, minHeight: 24 }}>
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* An AI design's groundcover covers what its budget allowed: offer the rest */}
                {ground?.partial && (
                  <div role="region" aria-label="Groundcover" style={{ margin: '10px 12px 4px', padding: '10px 12px', borderRadius: 12,
                    background: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: 12, color: '#334155', lineHeight: 1.45 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      <Leaf size={14} style={{ color: '#059669', flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                      <span>
                        Groundcover covers <b>{Math.round(ground.coverArea)} of {Math.round(ground.bedArea)} m²</b> of beds,
                        as your AI design&rsquo;s budget allowed. The rest is mulched.
                      </span>
                    </div>
                    <button type="button"
                      onClick={() => dispatch({ type: 'SET_DIMENSIONS', payload: { groundcoverArea: null } })}
                      style={{ marginTop: 8, width: '100%', minHeight: 40, borderRadius: 10, border: '1px solid #059669',
                        background: '#ECFDF5', color: '#047857', fontWeight: 700, fontSize: 12.5, cursor: 'pointer' }}>
                      Cover all beds (+₱{Math.round(ground.coverAllExtra).toLocaleString()})
                    </button>
                  </div>
                )}

                {/* Rows */}
                {costBreakdown.map((item, i) => (
                  <div
                    key={item.name + i}
                    className="psp-item-row"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 44px 76px',
                      alignItems: 'center',
                      padding: '10px 16px',
                      borderBottom: `1px solid ${C.border}`,
                      animationDelay: `${i * 0.05}s`,
                    }}
                  >
                    {/* Name + actions */}
                    <div style={{ minWidth: 0, paddingRight: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 6 }}>
                        <Dot i={i} />
                        <span style={{
                          fontSize: '0.8rem', fontWeight: 700, color: C.text,
                          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                          letterSpacing: '-0.015em',
                        }}>
                          {item.name}
                        </span>
                      </div>
                      {/* Action row */}
                      <div style={{ display: 'flex', gap: 5, paddingLeft: 14 }}>
                        {item.groundcover ? (
                          <IconBtn
                            onClick={() => dispatch({ type: 'SET_DIMENSIONS', payload: { groundcoverOff: true } })}
                            bg={C.redDim} color={C.red}
                            size={26} radius={7}
                            tooltip="Mulch the beds instead (no groundcover)"
                          >
                            <Trash2 size={10} />
                          </IconBtn>
                        ) : (
                          <>
                            <IconBtn
                              onClick={() => {
                                const found = placedItems.find(p => p.name === item.name);
                                if (found) handleEdit(found.id);
                              }}
                              bg={C.greenDim} color={C.green}
                              size={26} radius={7}
                              tooltip="Edit placement"
                            >
                              <Pencil size={10} />
                            </IconBtn>
                            <IconBtn
                              onClick={() => handleRemoveAll(item.name)}
                              bg={C.redDim} color={C.red}
                              size={26} radius={7}
                              tooltip="Remove all"
                            >
                              <Trash2 size={10} />
                            </IconBtn>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Qty */}
                    <div style={{ textAlign: 'center' }}>
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        width: 26, height: 26, borderRadius: 8,
                        background: C.greenDim, border: `1px solid ${C.greenDimBdr}`,
                        fontSize: '0.75rem', fontWeight: 800, color: C.green,
                        ...(item.unit && { width: 'auto', padding: '0 5px', fontSize: '0.68rem' }),
                      }}>
                        {item.quantity}{item.unit ? ` ${item.unit}` : ''}
                      </span>
                    </div>

                    {/* Price */}
                    <div style={{ textAlign: 'right' }}>
                      <span style={{
                        fontSize: '0.8rem', fontWeight: 800,
                        color: C.green, fontFamily: C.mono,
                        letterSpacing: '-0.02em',
                      }}>
                        ₱{item.subtotal.toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>

          {/* ── FOOTER ── */}
          {placedItems.length > 0 && (
            <div style={{ padding: '14px 14px 16px', borderTop: `1px solid ${C.border}` }}>

              {/* Total row */}
              <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '11px 14px',
                background: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)',
                border: `1px solid ${C.greenDimBdr}`,
                borderRadius: 12,
                marginBottom: 11,
              }}>
                <div>
                  <Label style={{ color: C.greenDark }}>Items Total</Label>
                  <p style={{ margin: '3px 0 0', fontSize: 9.5, color: C.textDim, fontWeight: 500 }}>
                    {costBreakdown.length} line{costBreakdown.length !== 1 ? 's' : ''} · + ₱{shippingFee.toLocaleString()} delivery
                  </p>
                </div>
                <span style={{
                  fontSize: '1.5rem', fontWeight: 900,
                  color: C.greenDark, fontFamily: C.mono,
                  letterSpacing: '-0.04em', lineHeight: 1,
                }}>
                  ₱{totalCost.toLocaleString()}
                </span>
              </div>

              {/* What it would cost installed by our crew (rate card estimate) */}
              {installEst && itemCounts !== '{}' && (
                <p style={{ margin: '0 0 11px', fontSize: 10.5, color: C.textMid, lineHeight: 1.45 }}>
                  <strong style={{ color: C.greenDark }}>Installed by our crew:</strong>{' '}
                  est. ₱{installEst.low.toLocaleString()}–₱{installEst.high.toLocaleString()} incl. site prep, soil &amp; labour
                  {area ? ` for ${lot.width} × ${lot.length} m` : ''}. Final price after a site visit.
                  {installEst.duration && ` ${capitalise(workDaysText(installEst.duration))} on site with a crew of ${installEst.duration.crew_count}.`}
                </p>
              )}

              {/* Checkout CTA */}
              <button
                className="psp-checkout-btn"
                onClick={() => (onCheckout ? onCheckout() : setShowCheckout(true))}
              >
                <ShoppingCart size={15} strokeWidth={2.5} />
                Checkout &amp; Order
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════
          CHECKOUT MODAL
      ═══════════════════════════════════════════════════════════ */}
      {/* Rendered into document.body: this panel sits in a low corner layer of the Studio, so a dialog
          drawn inside it stayed BELOW the tool rail, the Plant Library and the site header (they stayed
          sharp and clickable over the backdrop, and the dialog's top slid under the header).
          From the body it covers the whole page; useDialog makes the page behind inert. */}
      {showCheckout && createPortal(
        <div
          className="psp-root"
          style={{
            position: 'fixed', inset: 0, zIndex: 1100,   // above the site header (200) and every Studio layer
            background: 'rgba(15,23,42,0.4)',
            backdropFilter: 'blur(10px)',
            WebkitBackdropFilter: 'blur(10px)',
            display: 'flex', alignItems: compact ? 'flex-end' : 'center', justifyContent: 'center',
            padding: compact ? 0 : 16,
          }}
          onClick={(e) => { if (e.target === e.currentTarget && !loading) setShowCheckout(false); }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="psp-checkout-title"
            tabIndex={-1}
            style={{
            background: '#ffffff',
            border: `1px solid ${C.panelBorder}`,
            // Phones: a sheet from the bottom with room for the form and the address map
            borderRadius: compact ? '22px 22px 0 0' : 22,
            width: '100%', maxWidth: compact ? '100%' : 440,
            maxHeight: compact ? '92dvh' : 'min(90dvh, 860px)',
            outline: 'none',
            display: 'flex', flexDirection: 'column',
            boxShadow: '0 32px 80px rgba(15,23,42,0.12), inset 0 1px 0 rgba(255,255,255,0.8)',
            overflow: 'hidden',
            animation: 'psp-modalIn 0.28s cubic-bezier(.22,1,.36,1) both',
          }}>

            {/* Modal header */}
            <div style={{
              padding: '18px 20px',
              borderBottom: `1px solid ${C.border}`,
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              flexShrink: 0,
              background: 'rgba(255,255,255,0.02)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 13 }}>
                <div style={{
                  width: 42, height: 42, borderRadius: 13, flexShrink: 0,
                  background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 4px 14px rgba(16,185,129,0.25)',
                }}>
                  <ShoppingCart size={18} color="#fff" />
                </div>
                <div>
                  <h2 id="psp-checkout-title" style={{ margin: 0, fontSize: '1rem', fontWeight: 900, color: C.text, letterSpacing: '-0.025em' }}>
                    Complete Order
                  </h2>
                  <p style={{ margin: '2px 0 0', fontSize: 9.5, color: C.textDim, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                    Garden Studio
                  </p>
                </div>
              </div>

              <IconBtn
                onClick={() => { if (!loading) setShowCheckout(false); }}
                bg={C.surface} color={C.textMid}
                size={34} radius={10}
                tooltip="Close"
              >
                <X size={15} />
              </IconBtn>
            </div>

            {/* Scrollable form body */}
            <form
              onSubmit={handleCheckout}
              className="psp-scroll"
              style={{ padding: '20px 20px 22px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}
            >
              {/* Section label */}
              <div style={{
                display: 'flex', alignItems: 'center', gap: 8, marginBottom: -4,
              }}>
                <Label>Delivery details</Label>
                <div style={{ flex: 1, height: 1, background: C.border }} />
              </div>

              {/* Full name */}
              <div>
                <label style={{ display: 'block', marginBottom: 6 }}>
                  <Label>Full Name</Label>
                </label>
                <input
                  required type="text" className="w-full px-4 py-2 bg-gray-50 border border-gray-300 rounded-lg text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#10b981] focus:border-transparent transition-all duration-200"
                  value={fields.name} placeholder="Juan dela Cruz"
                  onChange={e => setFormData(f => ({ ...f, name: e.target.value }))}
                />
              </div>

              {/* Email + Phone */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', marginBottom: 6 }}><Label>Email</Label></label>
                  <input
                    required type="email" className="w-full px-4 py-2 bg-gray-50 border border-gray-300 rounded-lg text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#10b981] focus:border-transparent transition-all duration-200"
                    value={fields.email} placeholder="juan@email.com"
                    onChange={e => setFormData(f => ({ ...f, email: e.target.value }))}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: 6 }}><Label>Phone</Label></label>
                  <input
                    required type="tel" className="w-full px-4 py-2 bg-gray-50 border border-gray-300 rounded-lg text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#10b981] focus:border-transparent transition-all duration-200"
                    value={fields.phone} placeholder="09XX XXX XXXX" inputMode="tel"
                    onChange={e => setFormData(f => ({ ...f, phone: e.target.value }))}
                    style={phoneInvalid ? { borderColor: '#f87171' } : undefined}
                  />
                  {phoneInvalid && (
                    <p style={{ margin: '4px 0 0', fontSize: 10.5, color: '#dc2626', fontWeight: 500 }}>{PHONE_HINT}</p>
                  )}
                  <SavePhoneToggle me={me} phone={fields.phone} checked={savePhoneOn} onChange={setSavePhone} id="studio-save-phone" />
                </div>
              </div>

              {/* Address */}
              <div>
                <label style={{ display: 'block', marginBottom: 6 }}><Label>Delivery Address</Label></label>
                <AddressPicker value={deliveryAddress} onChange={setDeliveryAddress} signedIn={!!user} mapHeight={200} />
              </div>

              {/* Divider */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Label>Payment Method</Label>
                <div style={{ flex: 1, height: 1, background: C.border }} />
              </div>

              {/* Payment cards */}
              <div style={{ display: 'flex', gap: 10 }}>
                {[
                  {
                    id: 'online',
                    icon: <CreditCard size={20} />,
                    label: 'Online Payment',
                    sub: 'QR Ph · GCash · Maya · Card',
                  },
                  {
                    id: 'cod',
                    icon: <Truck size={20} />,
                    label: 'Cash on Delivery',
                    sub: codBlocked || 'Pay upon arrival',
                    disabled: !!codBlocked,
                  },
                ].map(({ id, icon, label, sub, disabled }) => {
                  const active = payMethod === id;
                  return (
                    <div
                      key={id}
                      className="psp-pay-card"
                      onClick={() => !disabled && setPayMethod(id)}
                      aria-disabled={disabled || undefined}
                      style={{
                        opacity: disabled ? 0.55 : 1,
                        cursor: disabled ? 'not-allowed' : undefined,
                        background: active
                          ? 'linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 100%)'
                          : C.surface,
                        border: `1.5px solid ${active ? C.greenDimBdr : C.border}`,
                        boxShadow: active ? `0 0 0 1px ${C.green}18, 0 4px 16px rgba(16,185,129,0.08)` : 'none',
                      }}
                    >
                      {/* Radio dot */}
                      <div style={{
                        width: 14, height: 14, borderRadius: '50%',
                        border: active ? `4px solid ${C.green}` : `1.5px solid ${C.borderMid}`,
                        transition: 'all 0.18s',
                      }} />
                      {/* Icon */}
                      <div style={{
                        width: 38, height: 38, borderRadius: 11,
                        background: active
                          ? 'linear-gradient(135deg, #059669, #10b981)'
                          : C.surface,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        color: active ? '#fff' : C.textDim,
                        transition: 'all 0.2s',
                        boxShadow: active ? '0 3px 10px rgba(16,185,129,0.25)' : 'none',
                      }}>
                        {icon}
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <p style={{ margin: 0, fontSize: '0.75rem', fontWeight: 800, color: active ? C.text : C.textMid, lineHeight: 1.2 }}>
                          {label}
                        </p>
                        <p style={{ margin: '3px 0 0', fontSize: 9.5, color: disabled ? '#b45309' : C.textDim, fontWeight: 500 }}>
                          {sub}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Amount due box */}
              <div style={{
                padding: '14px 18px',
                background: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)',
                border: `1px solid ${C.greenDimBdr}`,
                borderRadius: 13,
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                boxShadow: '0 6px 24px rgba(16,185,129,0.06), inset 0 1px 0 rgba(255,255,255,0.8)',
              }}>
                <div>
                  <Label style={{ color: C.greenDark }}>Amount Due</Label>
                  <p style={{ margin: '3px 0 0', fontSize: 9.5, color: C.textMid, fontWeight: 500 }}>
                    {placedItems.length} items + ₱{shippingFee.toLocaleString()} delivery · {payMethod === 'cod' ? 'Pay on delivery' : 'Pay now'}
                  </p>
                </div>
                <span style={{
                  fontSize: '1.45rem', fontWeight: 900,
                  color: C.greenDark, fontFamily: C.mono,
                  letterSpacing: '-0.04em', lineHeight: 1,
                }}>
                  ₱{(totalCost + shippingFee).toLocaleString()}
                </span>
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className="psp-submit-btn"
                style={{
                  background: payMethod === 'cod'
                    ? 'linear-gradient(135deg, #059669 0%, #10b981 100%)'
                    : 'linear-gradient(135deg, #1d4ed8 0%, #3b82f6 100%)',
                  color: '#fff',
                  boxShadow: payMethod === 'cod'
                    ? '0 6px 20px rgba(16,185,129,0.2), inset 0 1px 0 rgba(255,255,255,0.12)'
                    : '0 6px 20px rgba(59,130,246,0.2), inset 0 1px 0 rgba(255,255,255,0.12)',
                }}
              >
                {loading ? (
                  <>
                    <Loader2 size={17} style={{ animation: 'psp-spin 0.8s linear infinite' }} />
                    Processing…
                  </>
                ) : payMethod === 'online' ? (
                  <><CreditCard size={16} strokeWidth={2.5} /> Pay Securely Online</>
                ) : (
                  <><Truck size={16} strokeWidth={2.5} /> Confirm — Pay on Delivery</>
                )}
              </button>
            </form>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}