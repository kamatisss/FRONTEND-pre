import { Link } from 'react-router-dom';
import { Package } from 'lucide-react';

/*
 * The five newest shop orders (GET /api/orders/?page=1&page_size=5: newest first), each opening that order in the
 * Orders screen. Status pills read their status in words (colour is only a second cue).
 */
const STATUS = {
  Pending: 'bg-warning-bg text-warning border-warning-border/50',
  Paid: 'bg-info-bg text-info border-info-border/50',
  Shipped: 'bg-info-bg text-info border-info-border/50',
  'Out for Delivery': 'bg-info-bg text-info border-info-border/50',
  Delivered: 'bg-sage-wash text-accent border-sage-soft',
  Cancelled: 'bg-danger-bg text-danger border-danger-border/50',
};
const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH', { maximumFractionDigits: 0 })}`;
const when = (iso) => new Date(iso).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
const openLink = (id) => `/staff-dashboard?tab=orders&queue=history&q=${id}&open=${id}`;

function What({ order }) {
  const first = order.items?.[0];
  const more = (order.items?.length || 0) - 1;
  return (
    <span className="flex items-center gap-2.5 min-w-0">
      <span className="w-9 h-9 rounded-control bg-canvas border border-line overflow-hidden shrink-0 flex items-center justify-center">
        {first?.item_image ? <img src={first.item_image} alt="" className="w-full h-full object-cover" loading="lazy" /> : <Package size={15} className="text-ink-subtle" aria-hidden="true" />}
      </span>
      <span className="min-w-0">
        <span className="block font-semibold text-ink truncate">{first ? `${first.quantity}× ${first.item_name || 'Item'}` : 'Order'}</span>
        {more > 0 && <span className="block text-xs text-ink-muted">+{more} more</span>}
      </span>
    </span>
  );
}

export default function RecentOrders({ orders, loading }) {
  return (
    <section className="bg-surface border border-line rounded-card p-4 md:p-5 h-full" aria-labelledby="recent-title">
      <div className="flex items-center gap-3">
        <h2 id="recent-title" className="m-0 text-base font-bold text-ink flex-1">Recent orders</h2>
        <Link to="/staff-dashboard?tab=orders&queue=history" className="h-8 px-3 rounded-control border border-line text-xs font-bold text-accent no-underline inline-flex items-center hover:border-sage">
          View all
        </Link>
      </div>
      {loading && !orders ? (
        <div className="mt-3 flex flex-col gap-2">{[0, 1, 2].map((i) => <div key={i} className="h-11 rounded-card bg-canvas animate-pulse" />)}</div>
      ) : !orders?.length ? (
        <p className="m-0 mt-4 text-sm text-ink-muted">No orders yet.</p>
      ) : (
        <>
          <div className="hidden md:block mt-2 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-caption text-ink-muted border-b border-line">
                  <th className="py-2.5 pr-3 font-bold">Items</th>
                  <th className="py-2.5 pr-3 font-bold">Customer</th>
                  <th className="py-2.5 pr-3 font-bold">Order</th>
                  <th className="py-2.5 pr-3 font-bold">Date</th>
                  <th className="py-2.5 pr-3 font-bold text-right">Total</th>
                  <th className="py-2.5 font-bold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 pr-3 max-w-[220px]"><What order={o} /></td>
                    <td className="py-2.5 pr-3 text-ink-2 truncate max-w-[160px]">{o.customer_name}</td>
                    <td className="py-2.5 pr-3"><Link to={openLink(o.id)} className="font-semibold text-accent no-underline hover:underline">#{o.id}</Link></td>
                    <td className="py-2.5 pr-3 text-ink-muted whitespace-nowrap">{when(o.created_at)}</td>
                    <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">{peso(o.total_price)}</td>
                    <td className="py-2.5"><span className={`inline-flex h-6 px-2 rounded-full border text-[11px] font-bold items-center whitespace-nowrap ${STATUS[o.status] || 'bg-canvas text-ink-2 border-line'}`}>{o.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="md:hidden m-0 mt-2 p-0 list-none divide-y divide-line">
            {orders.map((o) => (
              <li key={o.id}>
                <Link to={openLink(o.id)} className="flex items-center gap-3 py-2.5 no-underline text-ink">
                  <span className="flex-1 min-w-0"><What order={o} /></span>
                  <span className="text-right shrink-0">
                    <span className="block text-sm font-bold tabular-nums">{peso(o.total_price)}</span>
                    <span className={`inline-flex h-5 px-1.5 rounded-full border text-[10.5px] font-bold items-center ${STATUS[o.status] || 'bg-canvas text-ink-2 border-line'}`}>{o.status}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
