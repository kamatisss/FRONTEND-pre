import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, ChevronDown, ChevronUp, BarChart3 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useIsPhone } from './ui/useMediaQuery';
import api from '../services/api';
import TodayAttention from './TodayAttention';
import CrewSyncPanel from './CrewSyncPanel';
import IncomeAnalytics from './IncomeAnalytics';
import StudioFunnelCard from './StudioFunnelCard';
import AIDesignerHealthCard from './AIDesignerHealthCard';
import KpiCards from './dashboard/KpiCards';
import MoneyTrendChart from './dashboard/MoneyTrendChart';
import BestSellers from './dashboard/BestSellers';
import RecentOrders from './dashboard/RecentOrders';
import TopCustomers from './dashboard/TopCustomers';

/*
 * Business overview (the owner's home), laid out like a modern store dashboard:
 *   Greeting + the period (30 days · 90 days · 12 months · All time)
 *   Key numbers  money collected, landscape earned, shop sales, new booking requests (each vs the previous
 *                period), and what's owed on finished jobs — GET /api/analytics/income/ (analytics.py)
 *   Today + Needs attention  what came in today and every queue waiting for someone (TodayAttention, shared with
 *                the office's Overview: a service business is run from these queues, so they stay near the top)
 *   Money collected per week / month (landscape and shop) beside the shop's best sellers
 *   Recent orders beside the top customers
 * Then the longer view: the detailed income analytics (folded), Studio visitors, the AI Designer's health and the
 * crew phones. On phones the longer view is folded away (and not loaded) until opened.
 */
const RANGES = [['30d', '30 days'], ['90d', '90 days'], ['12m', '12 months'], ['all', 'All time']];

export default function AdminDashboard() {
  const { user } = useAuth();
  const phone = useIsPhone();
  const [reloadKey, setReloadKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [range, setRange] = useState('30d');
  // The numbers come back tagged with the period they're for: until they match the period picked, it's loading
  const [income, setIncome] = useState({ key: '', data: null, error: '' });
  const [orders, setOrders] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const want = `${range}|${reloadKey}`;
  const loading = income.key !== want;
  const error = income.key === want ? income.error : '';

  useEffect(() => {
    let live = true;
    const key = `${range}|${reloadKey}`;
    api.get('/analytics/income/', { params: { range } })
      .then((r) => { if (live) setIncome({ key, data: r.data, error: '' }); })
      .catch(() => { if (live) setIncome({ key, data: null, error: 'Could not load the business numbers. Check the connection and press refresh.' }); });
    return () => { live = false; };
  }, [range, reloadKey]);

  useEffect(() => {
    let live = true;
    api.get('/orders/', { params: { page: 1, page_size: 5 } })   // newest first
      .then((r) => { if (live) setOrders(r.data?.results || []); })
      .catch(() => { if (live) setOrders([]); });
    api.get('/inventory/')   // product photos for the best sellers
      .then((r) => { if (live) setCatalog(Array.isArray(r.data) ? r.data : r.data?.results || []); })
      .catch(() => { if (live) setCatalog([]); });
    return () => { live = false; };
  }, [reloadKey]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const refresh = () => {
    setRefreshing(true);
    setReloadKey((k) => k + 1);
    setTimeout(() => setRefreshing(false), 600);
  };
  const rangeLabel = (RANGES.find(([k]) => k === range) || RANGES[0])[1].toLowerCase();
  const longerView = !phone || showMore;
  const shown = loading ? null : income.data;

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8 flex flex-col gap-5 md:gap-6" style={{ fontFamily: "'Inter', system-ui, sans-serif" }}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="m-0 text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">{greeting}{user?.first_name ? `, ${user.first_name}` : ''}</h1>
          <p className="m-0 mt-0.5 text-sm text-slate-500">
            {new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · here's how the business is doing
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div role="radiogroup" aria-label="Period" className="inline-flex p-1 bg-white border border-slate-200 rounded-xl">
            {RANGES.map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={range === k} onClick={() => setRange(k)}
                className={`h-8 px-2.5 md:px-3 rounded-lg text-xs md:text-[13px] font-semibold border-none cursor-pointer ${range === k ? 'bg-slate-900 text-white' : 'bg-transparent text-slate-600 hover:bg-slate-50'}`}>
                {label}
              </button>
            ))}
          </div>
          <button type="button" onClick={refresh} aria-label="Refresh"
            className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-600 flex items-center justify-center cursor-pointer shrink-0">
            <RefreshCw size={17} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {error && <p role="alert" className="m-0 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800">{error}</p>}

      <KpiCards data={shown} rangeLabel={rangeLabel} />

      <TodayAttention reloadKey={reloadKey} compact />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 md:gap-6">
        <div className="lg:col-span-2 min-w-0"><MoneyTrendChart trend={shown?.trend} granularity={income.data?.granularity} loading={loading} /></div>
        <BestSellers products={shown?.top_products} catalog={catalog} loading={loading} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 md:gap-6">
        <div className="lg:col-span-2 min-w-0"><RecentOrders orders={orders} loading={orders === null} /></div>
        <TopCustomers customers={shown?.top_customers} loading={loading} />
      </div>

      {/* The longer view */}
      {phone && (
        <button type="button" onClick={() => setShowMore((v) => !v)} aria-expanded={showMore} aria-controls="ov-growth"
          className="w-full min-h-[52px] px-4 rounded-2xl bg-white border border-slate-200 text-slate-800 text-sm font-bold cursor-pointer flex items-center gap-2">
          <BarChart3 size={17} className="text-emerald-600" />
          <span className="flex-1 text-left">Detailed income, Studio visitors, AI Designer and crew phones</span>
          {showMore ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
      )}
      {longerView && (
        <section id="ov-growth" aria-label="More about the business" className="flex flex-col gap-5 md:gap-6">
          <div className="bg-white border border-slate-200 rounded-2xl">
            <button type="button" onClick={() => setShowDetail((v) => !v)} aria-expanded={showDetail}
              className="w-full min-h-[52px] px-4 md:px-5 bg-transparent border-none text-left cursor-pointer flex items-center gap-2 text-sm font-bold text-slate-800">
              <BarChart3 size={17} className="text-emerald-600" />
              <span className="flex-1">Detailed income analytics <span className="font-normal text-slate-500">· by service, product category, payment method and customer ratings</span></span>
              {showDetail ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>
            {showDetail && <div className="px-2 md:px-4 pb-4"><IncomeAnalytics /></div>}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 md:gap-6">
            <StudioFunnelCard />
            <AIDesignerHealthCard />
          </div>
          <CrewSyncPanel key={reloadKey} />
        </section>
      )}
      {phone && !showMore && (
        <p className="m-0 -mt-3 text-xs text-slate-500">Money in, balances and crew output are in <Link to="/admin-reports" className="text-emerald-700 font-semibold">Reports</Link>.</p>
      )}
    </div>
  );
}
