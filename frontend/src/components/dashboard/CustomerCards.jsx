import { Link } from 'react-router-dom';
import { ArrowRight, CalendarCheck, CheckCircle2, Droplets, Layers, Phone, Sprout, Truck, Wallet, Wrench, MessageCircle } from 'lucide-react';
import { useBusiness } from '../../services/business';
import { peso, fmtDate } from '../../data/customerDashboard';

/*
 * The customer home's two newer cards (rules in data/customerDashboard.js):
 *   ComingUp   next visit · balance to pay · what's in progress, in the same tinted-card style as the owner's
 *              and the office's dashboards
 *   Aftercare  care for a newly finished garden for its first weeks, then a nudge to book maintenance
 */
const TILE = 'snap-start shrink-0 w-[78%] sm:w-auto rounded-2xl border p-4 no-underline flex flex-col hover:brightness-[0.98]';

export function ComingUp({ data }) {
  const { nextVisit: v, balance, projects, orders } = data;
  if (!v && !balance.amount && !projects && !orders) return null;   // a new customer: the shortcuts say it all
  return (
    <section aria-label="Coming up" className="-mx-4 px-4 sm:mx-0 sm:px-0 flex sm:grid sm:grid-cols-3 gap-3 overflow-x-auto sm:overflow-visible snap-x snap-mandatory pb-1 sm:pb-0">
      <Link to={v ? '/my-bookings' : '/book-service'} className={`${TILE} bg-sky-50 border-sky-100`}>
        <span className="flex items-center justify-between gap-2 text-[13px] font-semibold text-slate-600">Next visit <CalendarCheck size={17} className="text-sky-700" aria-hidden="true" /></span>
        {v ? (
          <>
            <span className="mt-1.5 text-2xl font-extrabold text-slate-900 tracking-tight">{v.when}</span>
            <span className="mt-1 text-xs text-slate-600">{[v.time, v.service].filter(Boolean).join(' · ')}</span>
            {v.crew && <span className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-sky-800"><Truck size={13} aria-hidden="true" /> {v.crew}</span>}
          </>
        ) : (
          <>
            <span className="mt-1.5 text-2xl font-extrabold text-slate-900 tracking-tight">None booked</span>
            <span className="mt-1 text-xs text-slate-600">Book a visit any time</span>
          </>
        )}
      </Link>
      <Link to={balance.to} className={`${TILE} ${balance.amount ? 'bg-amber-50 border-amber-100' : 'bg-emerald-50 border-emerald-100'}`}>
        <span className="flex items-center justify-between gap-2 text-[13px] font-semibold text-slate-600">Balance to pay <Wallet size={17} className={balance.amount ? 'text-amber-700' : 'text-emerald-700'} aria-hidden="true" /></span>
        {balance.amount ? (
          <>
            <span className="mt-1.5 text-2xl font-extrabold text-slate-900 tracking-tight tabular-nums">{peso(balance.amount)}</span>
            <span className="mt-1 text-xs text-slate-600">
              On {balance.projects} project{balance.projects === 1 ? '' : 's'}
              {balance.requested && <b className="text-amber-800"> · Payment requested: pay now</b>}
            </span>
          </>
        ) : (
          <>
            <span className="mt-1.5 text-2xl font-extrabold text-slate-900 tracking-tight">All paid</span>
            <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><CheckCircle2 size={13} aria-hidden="true" /> Nothing owed</span>
          </>
        )}
      </Link>
      <a href="#projects-title" className={`${TILE} bg-violet-50 border-violet-100`}>
        <span className="flex items-center justify-between gap-2 text-[13px] font-semibold text-slate-600">In progress <Layers size={17} className="text-violet-700" aria-hidden="true" /></span>
        <span className="mt-1.5 text-2xl font-extrabold text-slate-900 tracking-tight tabular-nums">
          {projects ? `${projects} project${projects === 1 ? '' : 's'}` : orders ? `${orders} order${orders === 1 ? '' : 's'}` : 'Nothing now'}
        </span>
        <span className="mt-1 text-xs text-slate-600">
          {projects && orders ? `and ${orders} order${orders === 1 ? '' : 's'} on the way` : projects ? 'No shop orders on the way' : orders ? 'On the way to you' : 'No projects or orders open'}
        </span>
      </a>
    </section>
  );
}

function Contact() {
  const { phone, social } = useBusiness();
  if (phone) {
    return (
      <a href={`tel:${phone.replace(/\s+/g, '')}`} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3.5 text-xs font-bold text-emerald-700 no-underline hover:bg-emerald-50">
        <Phone size={14} /> Call us · {phone}
      </a>
    );
  }
  if (social?.facebook) {
    return (
      <a href={social.facebook} target="_blank" rel="noreferrer" className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3.5 text-xs font-bold text-emerald-700 no-underline hover:bg-emerald-50">
        <MessageCircle size={14} /> Message us
      </a>
    );
  }
  return null;
}

export function Aftercare({ care }) {
  if (!care) return null;
  if (care.kind === 'maintenance') {
    return (
      <section aria-labelledby="care-title" className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 border border-emerald-100"><Wrench size={22} /></span>
        <div className="flex-1 min-w-0">
          <h2 id="care-title" className="m-0 text-base font-extrabold text-slate-900">Time for maintenance?</h2>
          <p className="m-0 mt-1 text-sm leading-relaxed text-slate-600">{care.text}</p>
        </div>
        <Link to="/book-service" className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-sm font-bold text-white no-underline hover:bg-emerald-700">
          Book maintenance <ArrowRight size={14} />
        </Link>
      </section>
    );
  }
  return (
    <section aria-labelledby="care-title" className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 border border-emerald-100"><Sprout size={22} /></span>
        <div className="min-w-0 flex-1">
          <h2 id="care-title" className="m-0 text-base font-extrabold text-slate-900">Caring for your new garden</h2>
          <p className="m-0 mt-0.5 text-sm text-slate-600">
            Week {care.week} since we finished your {care.name.toLowerCase()} on {fmtDate(care.booking.finished_at, { month: 'long', day: 'numeric' })}.
            The first two months decide how well it settles in.
          </p>
        </div>
      </div>
      <ul className="m-0 mt-4 p-0 list-none grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {care.tips.map((t, i) => (
          <li key={t.title} className="flex gap-3 rounded-xl border border-emerald-100 bg-white p-3">
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${i === 0 ? 'bg-sky-50 text-sky-700' : 'bg-emerald-50 text-emerald-700'}`}>
              {i === 0 ? <Droplets size={16} /> : <Sprout size={16} />}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-extrabold text-slate-900">{t.title}</span>
              <span className="block mt-0.5 text-xs leading-relaxed text-slate-600">{t.text}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Contact />
        <Link to="/my-bookings" className="inline-flex min-h-[40px] items-center gap-1 px-2 text-xs font-bold text-emerald-700 no-underline hover:underline">
          See the project <ArrowRight size={13} />
        </Link>
      </div>
    </section>
  );
}
