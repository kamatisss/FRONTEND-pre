import { Link } from 'react-router-dom';
import { Package } from 'lucide-react';

/*
 * The five newest shop orders (GET /api/orders/?page=1&page_size=5: newest first), each opening that order in the
 * Orders screen. Status pills read their status in words (colour is only a second cue).
 */
const STATUS = {
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  Paid: 'bg-sky-50 text-sky-800 border-sky-200',
  Shipped: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  'Out for Delivery': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  Delivered: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Cancelled: 'bg-rose-50 text-rose-800 border-rose-200',
};
const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH', { maximumFractionDigits: 0 })}`;
const when = (iso) => new Date(iso).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
const openLink = (id) => `/staff-dashboard?tab=orders&queue=history&q=${id}&open=${id}`;

function What({ order }) {
  const first = order.items?.[0];
  const more = (order.items?.length || 0) - 1;
  return (
    <span className="flex items-center gap-2.5 min-w-0">
      <span className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
        {first?.item_image ? <img src={first.item_image} alt="" className="w-full h-full object-cover" loading="lazy" /> : <Package size={15} className="text-slate-400" aria-hidden="true" />}
      </span>
      <span className="min-w-0">
        <span className="block font-semibold text-slate-900 truncate">{first ? `${first.quantity}× ${first.item_name || 'Item'}` : 'Order'}</span>
        {more > 0 && <span className="block text-xs text-slate-500">+{more} more</span>}
      </span>
    </span>
  );
}

export default function RecentOrders({ orders, loading }) {
  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 md:p-5 h-full" aria-labelledby="recent-title">
      <div className="flex items-center gap-3">
        <h2 id="recent-title" className="m-0 text-base font-bold text-slate-900 flex-1">Recent orders</h2>
        <Link to="/staff-dashboard?tab=orders&queue=history" className="h-8 px-3 rounded-lg border border-slate-200 text-xs font-bold text-emerald-700 no-underline inline-flex items-center hover:border-emerald-300">
          View all
        </Link>
      </div>
      {loading && !orders ? (
        <div className="mt-3 flex flex-col gap-2">{[0, 1, 2].map((i) => <div key={i} className="h-11 rounded-xl bg-slate-50 animate-pulse" />)}</div>
      ) : !orders?.length ? (
        <p className="m-0 mt-4 text-sm text-slate-500">No orders yet.</p>
      ) : (
        <>
          <div className="hidden md:block mt-2 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-100">
                  <th className="py-2.5 pr-3 font-bold">Items</th>
                  <th className="py-2.5 pr-3 font-bold">Customer</th>
                  <th className="py-2.5 pr-3 font-bold">Order</th>
                  <th className="py-2.5 pr-3 font-bold">Date</th>
                  <th className="py-2.5 pr-3 font-bold text-right">Total</th>
                  <th className="py-2.5 font-bold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 pr-3 max-w-[220px]"><What order={o} /></td>
                    <td className="py-2.5 pr-3 text-slate-700 truncate max-w-[160px]">{o.customer_name}</td>
                    <td className="py-2.5 pr-3"><Link to={openLink(o.id)} className="font-semibold text-emerald-700 no-underline hover:underline">#{o.id}</Link></td>
                    <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{when(o.created_at)}</td>
                    <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">{peso(o.total_price)}</td>
                    <td className="py-2.5"><span className={`inline-flex h-6 px-2 rounded-full border text-[11px] font-bold items-center whitespace-nowrap ${STATUS[o.status] || 'bg-slate-50 text-slate-700 border-slate-200'}`}>{o.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="md:hidden m-0 mt-2 p-0 list-none divide-y divide-slate-100">
            {orders.map((o) => (
              <li key={o.id}>
                <Link to={openLink(o.id)} className="flex items-center gap-3 py-2.5 no-underline text-slate-800">
                  <span className="flex-1 min-w-0"><What order={o} /></span>
                  <span className="text-right shrink-0">
                    <span className="block text-sm font-bold tabular-nums">{peso(o.total_price)}</span>
                    <span className={`inline-flex h-5 px-1.5 rounded-full border text-[10.5px] font-bold items-center ${STATUS[o.status] || 'bg-slate-50 text-slate-700 border-slate-200'}`}>{o.status}</span>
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
