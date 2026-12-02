import { Package } from 'lucide-react';
import { productImage } from '../../data/productImage';

/*
 * The shop's best sellers in the chosen range (analytics.py `top_products`: name, revenue, units), with the
 * product's photo from the catalog. Names are matched to the catalog; a product since renamed or deleted
 * simply shows without a photo.
 */
const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH', { maximumFractionDigits: 0 })}`;

export default function BestSellers({ products, catalog, loading }) {
  const byName = new Map((catalog || []).map((p) => [String(p.name).toLowerCase(), p]));
  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 md:p-5 h-full" aria-labelledby="best-title">
      <h2 id="best-title" className="m-0 text-base font-bold text-slate-900">Best sellers</h2>
      <p className="m-0 mt-0.5 text-xs text-slate-500">Shop products by money earned</p>
      {loading && !products ? (
        <div className="mt-3 flex flex-col gap-3">{[0, 1, 2].map((i) => <div key={i} className="h-12 rounded-xl bg-slate-50 animate-pulse" />)}</div>
      ) : !products?.length ? (
        <p className="m-0 mt-4 text-sm text-slate-500">No shop sales in this period yet.</p>
      ) : (
        <ol className="m-0 mt-3 p-0 list-none flex flex-col gap-2.5">
          {products.map((p) => {
            const item = byName.get(String(p.label).toLowerCase());
            const img = item && productImage(item);
            return (
              <li key={p.label} className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-xl bg-slate-50 border border-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                  {img ? <img src={img} alt="" className="w-full h-full object-cover" loading="lazy" /> : <Package size={18} className="text-slate-400" aria-hidden="true" />}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold text-slate-900 truncate">{p.label}</span>
                  <span className="block text-xs text-slate-500 tabular-nums">{peso(p.value)}</span>
                </span>
                <span className="shrink-0 h-7 px-2.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 inline-flex items-center tabular-nums">
                  {(p.count ?? 0).toLocaleString('en-PH')} sold
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
