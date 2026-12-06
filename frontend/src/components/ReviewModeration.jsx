import React, { useCallback, useEffect, useState } from 'react';
import {
  MessageSquare, Star, Pin, EyeOff, Eye, Lock, Search, ChevronLeft, ChevronRight, Reply, ExternalLink, AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { listReviewsForModeration, moderateReview } from '../services/api';

import { ask } from './ui/dialogs';
/*
 * Office admin: every service and product review in one place. Feature reviews on
 * the landing page carousel, hide spam or abuse, and reply publicly.
 * A review the customer kept private can't be featured.
 */

const SOURCES = [['all', 'All'], ['service', 'Garden projects'], ['product', 'Products']];
const STATUSES = [
  ['', 'All'], ['needs_reply', 'Needs reply'], ['live', 'Live'], ['featured', 'Featured'], ['hidden', 'Hidden'], ['private', 'Private'],
];

function Stars({ rating }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map(n => <Star key={n} size={13} fill={n <= rating ? '#B7791F' : 'none'} color={n <= rating ? '#B7791F' : '#D8CCB6'} />)}
    </span>
  );
}

export default function ReviewModeration() {
  const { user } = useAuth();
  const [filters, setFilters] = useState({ source: 'all', status: '', rating: '', q: '', page: 1 });
  const [search,  setSearch]  = useState('');
  const [data,    setData]    = useState(null);
  const [notice,  setNotice]  = useState(null);

  const flash = useCallback((msg, type = 'success') => {
    setNotice({ msg, type });
    setTimeout(() => setNotice(n => (n?.msg === msg ? null : n)), 4000);
  }, []);

  useEffect(() => {
    const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '' && v !== 'all'));
    listReviewsForModeration(params).then(setData).catch(e => flash(e.message, 'error'));
  }, [filters, flash]);

  if (user?.staff_role === 'FIELD_CREW') {
    return <div className="p-10 text-center text-ink-muted">Customer reviews are managed by office admins.</div>;
  }

  const setFilter = (k, v) => setFilters(f => ({ ...f, [k]: v, page: 1 }));
  const replace = (row) => setData(d => ({ ...d, results: d.results.map(r => (r.source === row.source && r.id === row.id ? row : r)) }));

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 md:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-card bg-accent shadow-sm"><MessageSquare size={20} className="text-white" /></div>
            <div>
              <h1 className="ui-page-title mb-1">Customer reviews</h1>
              <p className="text-ink-muted text-xs md:text-sm m-0">Feature the best on the homepage, hide spam, and reply to customers.</p>
            </div>
          </div>
          <a href="/#reviews" target="_blank" rel="noopener noreferrer"
             className="flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-ink-muted bg-surface border border-line rounded-card no-underline hover:bg-canvas">
            <ExternalLink size={14} /> View homepage
          </a>
        </div>

        {data?.needs_reply > 0 && filters.status !== 'needs_reply' && (
          <button onClick={() => setFilter('status', 'needs_reply')}
                  className="w-full flex items-center gap-2 text-left text-sm font-semibold text-warning bg-warning-bg border border-warning-border/50 rounded-card px-4 py-3 mb-5 cursor-pointer">
            <AlertTriangle size={16} /> {data.needs_reply} review{data.needs_reply > 1 ? 's' : ''} rated 3★ or lower still {data.needs_reply > 1 ? 'have' : 'has'} no reply. A short, helpful reply shows future customers you care.
          </button>
        )}

        {/* Filters */}
        <div className="bg-surface border border-line rounded-card p-3 mb-5 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
            <div className="flex items-center gap-2 overflow-x-auto sm:contents" role="group" aria-label="Review type">
            {SOURCES.map(([k, l]) => (
              <button key={k} onClick={() => setFilter('source', k)}
                className={`shrink-0 min-h-[44px] sm:min-h-0 px-3.5 sm:px-3 py-1.5 rounded-full text-sm sm:text-xs font-bold border cursor-pointer ${filters.source === k ? 'bg-ink text-white border-ink' : 'bg-surface text-ink-muted border-line'}`}>
                {l}
              </button>
            ))}
            </div>
            <span className="hidden sm:block w-px h-5 bg-sand-deep mx-1" />
            <div className="flex items-center gap-2 overflow-x-auto sm:contents" role="group" aria-label="Review status">
            {STATUSES.map(([k, l]) => (
              <button key={k || 'all'} onClick={() => setFilter('status', k)}
                className={`shrink-0 min-h-[44px] sm:min-h-0 px-3.5 sm:px-3 py-1.5 rounded-full text-sm sm:text-xs font-bold border cursor-pointer ${filters.status === k ? 'bg-accent text-white border-accent' : 'bg-surface text-ink-muted border-line'}`}>
                {l}
              </button>
            ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Filter by rating" value={filters.rating} onChange={e => setFilter('rating', e.target.value)}
                    className="h-11 sm:h-10 px-3 text-sm border border-line rounded-control bg-surface">
              <option value="">Any rating</option>
              {[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n}★</option>)}
            </select>
            <form className="flex-1 flex gap-2 min-w-[200px]" onSubmit={e => { e.preventDefault(); setFilter('q', search.trim()); }}>
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search comment, customer, product, booking #"
                       className="w-full h-11 sm:h-10 pl-8 pr-3 text-sm border border-line rounded-control" />
              </div>
              <button className="h-11 sm:h-10 px-4 text-sm font-bold text-white bg-ink rounded-control border-none cursor-pointer">Search</button>
            </form>
          </div>
        </div>

        {!data ? (
          <p className="text-ink-subtle text-sm">Loading reviews…</p>
        ) : data.results.length === 0 ? (
          <div className="bg-surface border border-line rounded-card py-14 text-center text-ink-muted">No reviews match these filters.</div>
        ) : (
          <>
            <p className="text-xs text-ink-subtle mb-2">{data.count.toLocaleString()} review{data.count === 1 ? '' : 's'}</p>
            <div className="flex flex-col gap-3">
              {data.results.map(r => <ReviewRow key={`${r.source}-${r.id}`} review={r} onChange={replace} flash={flash} />)}
            </div>
            {data.pages > 1 && (
              <div className="flex items-center justify-center gap-3 mt-6">
                <button disabled={data.page <= 1} onClick={() => setFilters(f => ({ ...f, page: f.page - 1 }))}
                        aria-label="Previous page" className="w-11 h-11 inline-flex items-center justify-center rounded-control bg-surface border border-line cursor-pointer disabled:opacity-40"><ChevronLeft size={18} /></button>
                <span className="text-sm text-ink-muted font-semibold">Page {data.page} of {data.pages}</span>
                <button disabled={data.page >= data.pages} onClick={() => setFilters(f => ({ ...f, page: f.page + 1 }))}
                        aria-label="Next page" className="w-11 h-11 inline-flex items-center justify-center rounded-control bg-surface border border-line cursor-pointer disabled:opacity-40"><ChevronRight size={18} /></button>
              </div>
            )}
          </>
        )}
      </div>

      {notice && (
        <div className={`fixed bottom-6 right-6 z-[60] max-w-sm px-4 py-3 rounded-card shadow-lg text-sm font-semibold text-white ${notice.type === 'error' ? 'bg-danger' : 'bg-accent'}`}>
          {notice.msg}
        </div>
      )}
    </div>
  );
}

function ReviewRow({ review: r, onChange, flash }) {
  const [busy,     setBusy]     = useState(false);
  const [replying, setReplying] = useState(false);
  const [draft,    setDraft]    = useState(r.reply);

  const update = async (body, okMsg) => {
    setBusy(true);
    try {
      const row = await moderateReview(r.source, r.id, body);
      onChange(row);
      if (okMsg) flash(okMsg);
      return true;
    } catch (e) {
      flash(e.message, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveReply = async () => {
    if (await update({ reply: draft }, draft.trim() ? 'Reply posted — the customer was notified.' : 'Reply removed.')) setReplying(false);
  };

  const live = r.is_public && !r.is_hidden;
  return (
    <div className={`bg-surface border rounded-card p-4 shadow-sm ${r.is_hidden ? 'border-line opacity-70' : r.is_featured ? 'border-warning-border' : 'border-line'}`}>
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <Stars rating={r.rating} />
        <span className={`text-caption font-bold px-2 py-0.5 rounded-full ${r.source === 'service' ? 'bg-sage-wash text-accent' : 'bg-info-bg text-info'}`}>
          {r.source === 'service' ? 'Project' : 'Product'}
        </span>
        <span className="text-xs text-ink-muted font-semibold">{r.subject}</span>
        <span className="text-xs text-ink-subtle ml-auto">{new Date(r.created_at).toLocaleDateString()}</span>
      </div>

      <p className="text-sm text-ink leading-relaxed m-0 mb-2">{r.comment || <i className="text-ink-subtle">No comment</i>}</p>

      <div className="flex flex-wrap items-center gap-1.5 mb-3 text-[11px]">
        <span className="text-ink-muted">{r.customer} · shown as <b>{r.public_name}</b></span>
        {r.is_featured && <span className="inline-flex items-center gap-1 font-bold text-warning bg-warning-bg border border-warning-border/50 rounded-full px-2"><Pin size={10} /> Featured</span>}
        {!r.is_public && <span className="inline-flex items-center gap-1 font-bold text-ink-muted bg-sunken rounded-full px-2"><Lock size={10} /> Private (customer's choice)</span>}
        {r.is_hidden && <span className="inline-flex items-center gap-1 font-bold text-danger bg-danger-bg border border-danger-border/50 rounded-full px-2"><EyeOff size={10} /> Hidden</span>}
        {live && !r.showcase_quality && !r.is_featured && <span className="font-semibold text-ink-subtle">Too short for the automatic carousel</span>}
      </div>

      {r.reply && !replying && (
        <div className="bg-canvas border-l-2 border-sage rounded-r-control px-3 py-2 mb-3">
          <p className="text-[11px] font-bold text-accent m-0">Your reply · {new Date(r.replied_at).toLocaleDateString()}</p>
          <p className="text-sm text-ink-2 m-0">{r.reply}</p>
        </div>
      )}

      {replying && (
        <div className="mb-3">
          <textarea value={draft} onChange={e => setDraft(e.target.value)} maxLength={1000} rows={3} autoFocus
                    placeholder="Thank the customer, or acknowledge the problem and say what you did about it."
                    className="w-full px-3 py-2 text-sm border border-line rounded-control focus:outline-none focus:border-sage" />
          <p className="text-[11px] text-ink-subtle m-0 mb-2">
            {r.is_public ? 'Shown publicly under the review.' : 'The review is private, so only the customer will see this.'} The customer gets a notification.
          </p>
          <div className="flex gap-2">
            <button disabled={busy} onClick={saveReply} className="min-h-[44px] sm:min-h-0 px-4 sm:px-3 py-1.5 text-sm sm:text-xs font-bold text-white bg-accent rounded-control border-none cursor-pointer disabled:opacity-50">
              {busy ? 'Saving…' : 'Post reply'}
            </button>
            <button onClick={() => { setReplying(false); setDraft(r.reply); }} className="min-h-[44px] sm:min-h-0 px-4 sm:px-3 py-1.5 text-sm sm:text-xs font-semibold text-ink-muted bg-surface border border-line rounded-control cursor-pointer">
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {!replying && (
          <button onClick={() => setReplying(true)} className="flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 sm:px-3 py-1.5 text-sm sm:text-xs font-bold text-ink-2 bg-sunken hover:bg-sand-deep rounded-control border-none cursor-pointer">
            <Reply size={12} /> {r.reply ? 'Edit reply' : 'Reply'}
          </button>
        )}
        <button disabled={busy || !live} onClick={() => update({ is_featured: !r.is_featured }, r.is_featured ? 'Removed from the homepage.' : 'Featured on the homepage carousel.')}
                title={!r.is_public ? 'The customer kept this review private' : r.is_hidden ? 'Unhide it first' : ''}
                className={`flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 sm:px-3 py-1.5 text-sm sm:text-xs font-bold rounded-control border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed
                  ${r.is_featured ? 'bg-warning-border text-white border-warning-border' : 'bg-surface text-warning border-warning-border hover:bg-warning-bg'}`}>
          <Pin size={12} /> {r.is_featured ? 'Unfeature' : 'Feature'}
        </button>
        {r.is_public && (
          <button disabled={busy} onClick={async () => {
                    if (!r.is_hidden && !(await ask({ title: 'Hide this review from the website?', text: 'Use this for spam, abuse or personal details — not to remove honest criticism. It still counts in the average rating.', confirmLabel: 'Hide review' }))) return;
                    update({ is_hidden: !r.is_hidden }, r.is_hidden ? 'Review is visible again.' : 'Review hidden from the website.');
                  }}
                  className="flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 sm:px-3 py-1.5 text-sm sm:text-xs font-bold text-ink-muted bg-surface border border-line rounded-control cursor-pointer hover:bg-canvas disabled:opacity-50">
            {r.is_hidden ? <><Eye size={12} /> Unhide</> : <><EyeOff size={12} /> Hide</>}
          </button>
        )}
      </div>
    </div>
  );
}
