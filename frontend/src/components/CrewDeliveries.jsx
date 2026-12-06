import React, { useState } from 'react';
import { Truck, Phone, Navigation, Banknote, CheckCircle2, AlertTriangle, RefreshCw, Package, Wallet, Crosshair } from 'lucide-react';
import ProblemSheet from './ui/ProblemSheet';
import { sendAction } from '../crew/outbox';
import StopsMap from './StopsMap';
import { navLink } from '../data/navApps';

import { ask as askUser } from './ui/dialogs';
/* Field crew delivery run (our own crew deliver shop orders).
   Shipped → "Start delivery" (Out for Delivery) → "Delivered". Marking a Cash on Delivery
   order delivered records that this crew member collected the cash; the day's total is
   shown so it can be handed in. Problems are reported to the office, who decide what's next. */

const peso = (v) => `₱${Number(v || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const isCod = (o) => o.payment_method === 'cod';
const itemsText = (o) => (o.items || []).map(i => `${i.quantity}× ${i.item_name || 'Item'}`).join(', ') || 'No items';
// Navigate to the customer's map pin (older orders: the typed address), in Google Maps or Waze
const directions = (o) => navLink({ lat: o.delivery_lat ?? NaN, lng: o.delivery_lng ?? NaN, address: o.customer_address });

const STAGE = {
  Pending:            { label: 'Being packed', cls: 'bg-sunken text-ink-muted border-line' },
  Paid:               { label: 'Being packed', cls: 'bg-sunken text-ink-muted border-line' },
  Shipped:            { label: 'Ready to go',  cls: 'bg-info-bg text-info border-info-border/50' },
  'Out for Delivery': { label: 'On the way',   cls: 'bg-info-bg text-info border-info-border/50' },   // as in the office order queue
};

const PROBLEMS = ['Customer not home', 'Wrong or unclear address', 'Customer refused the order', 'Item damaged', 'Other'];

export default function CrewDeliveries({ api, authHeaders, toast, run, loading, reload, base = null, onFindIt = null }) {
  const [busy, setBusy] = useState(null);       // order id being updated
  const [problemFor, setProblemFor] = useState(null);

  const setStatus = async (order, status) => {
    if (status === 'Delivered') {
      const ask = isCod(order)
        ? `Did you hand over order #${order.id} and collect ${peso(order.total_price)} cash from ${order.customer_name}?`
        : `Did you hand over order #${order.id} to ${order.customer_name}?`;
      if (!(await askUser({ title: 'Mark as delivered?', text: ask, confirmLabel: 'Mark delivered', tone: 'primary' }))) return;
    }
    setBusy(order.id);
    try {
      const res = await sendAction({
        label: status === 'Delivered' ? `Delivered order #${order.id}` : `On the way with order #${order.id}`,
        path: `/orders/${order.id}/update_status/`, method: 'PATCH', body: { status }, kind: 'order_status', ref: { orderId: order.id },
      });
      if (res.queued) {
        toast(`No signal: saved with the time you tapped. It will be sent when you have signal.`);
      } else {
        toast(status === 'Delivered'
          ? (isCod(order) ? `Order #${order.id} delivered. ${peso(order.total_price)} added to your cash for today.` : `Order #${order.id} delivered.`)
          : `On the way to ${order.customer_name}.`);
        reload();
      }
    } catch (e) {
      toast(e.message || 'Could not update the delivery.', 'error');
    }
    setBusy(null);
  };

  const active = run?.active || [];
  const done = run?.delivered_today || [];
  const toGo = active.filter(o => ['Shipped', 'Out for Delivery'].includes(o.status));
  const packing = active.filter(o => !['Shipped', 'Out for Delivery'].includes(o.status));

  return (
    <div className="space-y-5 max-w-2xl">
      {/* Today's run */}
      <div className="bg-gradient-to-br from-accent-hover to-accent rounded-card p-5 text-white shadow-md">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sage-wash text-xs font-bold ">Today's deliveries</p>
            <p className="text-3xl font-bold leading-tight mt-1">{toGo.length} <span className="text-base font-semibold text-sage-wash">to deliver</span></p>
            <p className="text-sage-wash text-sm mt-0.5">{done.length} delivered today{packing.length ? ` · ${packing.length} being packed` : ''}</p>
          </div>
          <button onClick={reload} aria-label="Refresh deliveries" className="p-2.5 rounded-card bg-surface/15 hover:bg-surface/25 text-white border-none cursor-pointer">
            <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
        <div className="mt-4 flex items-center gap-3 bg-surface/15 rounded-card px-4 py-3">
          <Wallet size={20} className="shrink-0" />
          <div className="flex-1">
            <p className="text-xs text-sage-wash font-semibold">Cash to hand in to the office</p>
            <p className="text-xl font-bold">{peso(run?.cash_to_hand_in ?? run?.cash_today)}</p>
            {Number(run?.cash_to_hand_in) > Number(run?.cash_today) && (
              <p className="text-xs text-sage-wash font-semibold">Includes cash from earlier days. Hand it in today.</p>
            )}
          </div>
        </div>
      </div>

      {!run ? (
        <div className="space-y-3">{[0, 1].map(i => <div key={i} className="h-44 bg-surface border border-line rounded-card animate-pulse" />)}</div>
      ) : toGo.length === 0 ? (
        <div className="bg-surface border border-line rounded-card py-12 px-6 text-center">
          <Truck size={34} strokeWidth={1.5} className="mx-auto text-line-2 mb-3" />
          <p className="font-bold text-ink-2">No deliveries waiting</p>
          <p className="text-sm text-ink-subtle mt-1">When the office ships an order to you, it shows up here.</p>
        </div>
      ) : (
        <section>
          {/* The run on one map: tap a pin to jump to that delivery */}
          {toGo.length > 1 && (
            <div className="mb-4">
              <StopsMap title="Delivery run" plan base={base} online={navigator.onLine !== false} stops={toGo.map(o => ({
                key: `order-${o.id}`, kind: 'delivery', lat: o.delivery_lat ?? NaN, lng: o.delivery_lng ?? NaN,
                title: `#${o.id} ${o.customer_name || ''}`.trim(),
                onOpen: () => document.getElementById(`delivery-${o.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
              }))} />
            </div>
          )}
          <h3 className="text-xs font-bold text-ink-muted mb-3">To deliver ({toGo.length})</h3>
          <ul className="space-y-3">
            {toGo.map(o => (
              <li key={o.id} id={`delivery-${o.id}`} className="bg-surface border border-line rounded-card shadow-sm overflow-hidden scroll-mt-20">
                {/* Money first: the thing that must not go wrong at the door */}
                <div className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold ${isCod(o) ? 'bg-warning-bg text-warning' : 'bg-sage-wash text-accent'}`}>
                  {isCod(o) ? <Banknote size={18} /> : <CheckCircle2 size={18} />}
                  {isCod(o) ? `Collect ${peso(o.total_price)} cash` : 'Paid online. Collect nothing.'}
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-ink">{o.customer_name} <span className="text-ink-subtle font-semibold">#{o.id}</span></p>
                      <p className="text-sm text-ink-muted mt-0.5">{o.customer_address || 'No address on file'}</p>
                    </div>
                    <span className={`shrink-0 inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold border ${STAGE[o.status]?.cls}`}>{STAGE[o.status]?.label}</span>
                  </div>
                  <p className="text-xs text-ink-muted mt-2 flex items-start gap-1.5"><Package size={13} className="shrink-0 mt-px" />{itemsText(o)}</p>

                  <div className={`grid gap-2 mt-3 ${onFindIt ? 'grid-cols-3' : 'grid-cols-2'}`}>
                    <a href={directions(o)} target="_blank" rel="noreferrer"
                      className="h-11 rounded-card border border-line bg-surface text-ink-2 text-sm font-bold inline-flex items-center justify-center gap-2 no-underline">
                      <Navigation size={16} /> Navigate
                    </a>
                    {onFindIt && (
                      <button type="button" onClick={() => onFindIt(o)}
                        className="h-11 rounded-card border border-line bg-surface text-ink-2 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer">
                        <Crosshair size={16} /> Find it
                      </button>
                    )}
                    {o.customer_phone ? (
                      <a href={`tel:${o.customer_phone}`}
                        className="h-11 rounded-card border border-line bg-surface text-ink-2 text-sm font-bold inline-flex items-center justify-center gap-2 no-underline">
                        <Phone size={16} /> Call
                      </a>
                    ) : <span className="h-11 rounded-card border border-dashed border-line text-ink-subtle text-xs font-semibold inline-flex items-center justify-center">No phone</span>}
                  </div>

                  <div className="flex gap-2 mt-2">
                    {o.status === 'Shipped' && (
                      <button onClick={() => setStatus(o, 'Out for Delivery')} disabled={busy === o.id}
                        className="flex-1 h-12 rounded-card bg-ink hover:bg-ink-2 text-white text-sm font-bold border-none cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2">
                        <Truck size={16} /> Start delivery
                      </button>
                    )}
                    <button onClick={() => setStatus(o, 'Delivered')} disabled={busy === o.id}
                      className="flex-1 h-12 rounded-card bg-accent hover:bg-accent-hover text-white text-sm font-bold border-none cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2">
                      <CheckCircle2 size={16} /> {isCod(o) ? 'Delivered & paid' : 'Delivered'}
                    </button>
                  </div>
                  <button onClick={() => setProblemFor(o)}
                    className="mt-2 w-full h-9 text-xs font-bold text-danger bg-transparent border-none cursor-pointer inline-flex items-center justify-center gap-1.5">
                    <AlertTriangle size={13} /> Can't deliver? Report a problem
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {packing.length > 0 && (
        <section>
          <h3 className="text-xs font-bold text-ink-muted mb-3">Coming up ({packing.length})</h3>
          <ul className="bg-surface border border-line rounded-card divide-y divide-line">
            {packing.map(o => (
              <li key={o.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink truncate">#{o.id} · {o.customer_name}</p>
                  <p className="text-xs text-ink-subtle truncate">{o.customer_address}</p>
                </div>
                <span className="text-xs text-ink-muted shrink-0">Office is packing it</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {done.length > 0 && (
        <section>
          <h3 className="text-xs font-bold text-ink-muted mb-3">Delivered today ({done.length})</h3>
          <ul className="bg-surface border border-line rounded-card divide-y divide-line">
            {done.map(o => (
              <li key={o.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink truncate">#{o.id} · {o.customer_name}</p>
                  <p className="text-xs text-ink-subtle">{o.delivered_at && new Date(o.delivered_at).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })}{o.pending && <span className="text-warning font-semibold"> · waiting for signal to send</span>}</p>
                </div>
                <span className={`text-sm font-bold shrink-0 ${isCod(o) ? 'text-warning' : 'text-accent'}`}>{isCod(o) ? `${peso(o.total_price)} cash` : 'Paid online'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {problemFor && (
        <ProblemSheet subtitle={`Order #${problemFor.id} · ${problemFor.customer_name}`} reasons={PROBLEMS}
          url={`${api}/orders/${problemFor.id}/report_problem/`} authHeaders={authHeaders} toast={toast}
          successMessage="The office has been told. Keep the order with you until they reply." onClose={() => setProblemFor(null)} />
      )}
    </div>
  );
}
