import { Link } from 'react-router-dom';

/*
 * Who paid the most in the chosen range (analytics.py top_customers: the Reports "Money in" rows, after
 * refunds). No photos are kept of customers, so each gets their initials. "View" opens their bookings (or, for
 * shop-only customers, their orders) found by name in the staff screens.
 */
const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH', { maximumFractionDigits: 0 })}`;
const initials = (name) => String(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export default function TopCustomers({ customers, loading }) {
  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 md:p-5 h-full" aria-labelledby="top-cust-title">
      <h2 id="top-cust-title" className="m-0 text-base font-bold text-slate-900">Top customers</h2>
      <p className="m-0 mt-0.5 text-xs text-slate-500">By money paid in this period</p>
      {loading && !customers ? (
        <div className="mt-3 flex flex-col gap-3">{[0, 1, 2].map((i) => <div key={i} className="h-11 rounded-xl bg-slate-50 animate-pulse" />)}</div>
      ) : !customers?.length ? (
        <p className="m-0 mt-4 text-sm text-slate-500">No payments in this period yet.</p>
      ) : (
        <ol className="m-0 mt-3 p-0 list-none flex flex-col gap-2.5">
          {customers.map((c) => {
            const q = encodeURIComponent(c.name);
            const to = c.projects ? `/staff-dashboard?tab=bookings&queue=all&q=${q}` : `/staff-dashboard?tab=orders&queue=history&q=${q}`;
            const what = [c.projects && plural(c.projects, 'project'), c.orders && plural(c.orders, 'order')].filter(Boolean).join(' · ');
            return (
              <li key={c.name} className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-800 text-sm font-bold flex items-center justify-center shrink-0" aria-hidden="true">
                  {initials(c.name)}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold text-slate-900 truncate">{c.name}</span>
                  <span className="block text-xs text-slate-500"><b className="text-slate-700 tabular-nums">{peso(c.amount)}</b>{what ? ` · ${what}` : ''}</span>
                </span>
                <Link to={to} className="shrink-0 h-8 px-3 rounded-lg border border-slate-200 text-xs font-bold text-emerald-700 no-underline inline-flex items-center hover:border-emerald-300"
                  aria-label={`View ${c.name}`}>View</Link>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
