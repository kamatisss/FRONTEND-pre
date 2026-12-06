import { useState } from 'react';
import { Star, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL as API_ROOT } from '../config';
import { hex } from './ui/tokens';

// Defaults review a service booking; pass `endpoint` + `payload` (and copy props)
// to reuse the same modal for other reviews, e.g. delivered shop products.
export default function ServiceRatingModal({
  bookingId,
  onClose,
  onSuccess,
  endpoint = '/reviews/',
  payload,
  title = 'How was your experience?',
  subtitle = 'Your feedback helps us improve and helps other homeowners choose confidently.',
  commentLabel = 'Service Comments',
  placeholder = 'Tell us about your experience — what went well, what could improve…',
}) {
  const { authTokens } = useAuth();
  const [rating, setRating]   = useState(0);
  const [hovered, setHovered] = useState(0);
  const [comment, setComment] = useState('');
  const [keepPrivate, setKeepPrivate] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');

  const apiBase = API_ROOT;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (rating === 0) { setError('Please select a star rating.'); return; }
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${apiBase}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authTokens.access}`,
        },
        body: JSON.stringify({ ...(payload || { booking: bookingId }), rating, comment, is_public: !keepPrivate }),
      });
      const data = await res.json();
      if (res.ok) {
        onSuccess(data);
      } else {
        const msg = data?.booking?.[0] || data?.order_item?.[0] || data?.rating?.[0] || data?.detail || 'Submission failed.';
        setError(msg);
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const active = hovered || rating;

  return (
    <>
      <style>{`
        .srm-overlay{position:fixed;inset:0;background:var(--color-overlay);z-index:9000;display:flex;align-items:center;justify-content:center;padding:16px;animation:ui-fade var(--duration-ui) ease}
        .srm-card{background:var(--color-surface);border-radius:var(--radius-panel);padding:28px 24px;width:100%;max-width:440px;box-shadow:var(--shadow-overlay);position:relative;font-family:var(--font-ui);color:var(--color-ink);animation:ui-modal-in var(--duration-overlay) var(--ease-ui)}
        .srm-close{position:absolute;top:12px;right:12px;width:40px;height:40px;background:none;border:none;cursor:pointer;color:var(--color-ink-muted);border-radius:var(--radius-control);display:flex;align-items:center;justify-content:center}
        .srm-title{font-size:var(--text-title-sm);font-weight:600;color:var(--color-ink);margin:0 0 4px;padding-right:40px}
        .srm-sub{font-size:var(--text-ui);line-height:1.5;color:var(--color-ink-muted);margin:0 0 20px}
        .srm-stars{display:flex;gap:4px;margin-bottom:20px;align-items:center}
        .srm-star{background:none;border:none;cursor:pointer;padding:4px;border-radius:var(--radius-control);transition:transform var(--duration-press) var(--ease-ui)}
        .srm-star:active{transform:scale(0.92)}
        @media (hover:hover) and (pointer:fine){.srm-close:hover{background:var(--color-sunken);color:var(--color-ink)}}
        .srm-close:focus-visible,.srm-star:focus-visible,.srm-submit:focus-visible{outline:2px solid var(--color-focus);outline-offset:2px}
        .srm-label{font-size:var(--text-ui);font-weight:600;color:var(--color-ink);display:block;margin-bottom:6px}
        .srm-textarea{width:100%;border:1px solid var(--color-line-input);border-radius:var(--radius-control);padding:10px 12px;font-size:var(--text-body);color:var(--color-ink);background:var(--color-surface);resize:vertical;min-height:90px;font-family:inherit;box-sizing:border-box;transition:border-color var(--duration-ui) ease}
        .srm-textarea:focus{outline:2px solid var(--color-focus);outline-offset:1px;border-color:var(--color-accent)}
        .srm-error{font-size:var(--text-ui-sm);color:var(--color-danger);margin:8px 0 0;font-weight:500}
        .srm-submit{margin-top:20px;width:100%;min-height:48px;background:var(--color-accent);color:var(--color-on-accent);font-size:var(--text-body);font-weight:600;font-family:inherit;border:none;border-radius:var(--radius-control);cursor:pointer;transition:background-color var(--duration-ui) ease,transform var(--duration-press) var(--ease-ui)}
        .srm-submit:active:not(:disabled){transform:scale(0.97)}
        @media (hover:hover) and (pointer:fine){.srm-submit:hover:not(:disabled){background:var(--color-accent-hover)}}
        .srm-submit:disabled{background:var(--color-sunken);color:var(--color-ink-subtle);cursor:not-allowed}
        .srm-privacy{margin-top:14px;padding:10px 12px;background:var(--color-sunken);border-radius:var(--radius-control)}
        .srm-privacy-text{font-size:var(--text-ui-sm);color:var(--color-ink-muted);line-height:1.5;margin:0 0 6px}
        .srm-privacy-check{display:flex;align-items:center;gap:8px;font-size:var(--text-ui-sm);font-weight:500;color:var(--color-ink-2);cursor:pointer}
        .srm-privacy-check input{width:18px;height:18px;accent-color:var(--color-accent)}
        .srm-rating-label{font-size:var(--text-ui);font-weight:600;color:var(--color-ink);margin-left:8px;min-width:80px}
      `}</style>

      <div className="srm-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
        <div className="srm-card">
          <button type="button" className="srm-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
          <p className="srm-title">{title}</p>
          <p className="srm-sub">{subtitle}</p>

          <form onSubmit={handleSubmit}>
            <span className="srm-label">Your Rating</span>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 20 }}>
              <div className="srm-stars">
                {[1, 2, 3, 4, 5].map(n => (
                  <button
                    key={n}
                    type="button"
                    className="srm-star"
                    aria-label={`${n} star${n === 1 ? '' : 's'}`}
                    aria-pressed={n <= rating}
                    onMouseEnter={() => setHovered(n)}
                    onMouseLeave={() => setHovered(0)}
                    onClick={() => setRating(n)}
                  >
                    <Star
                      size={32}
                      fill={n <= active ? hex.clay : 'none'}
                      color={n <= active ? hex.clay : hex.lineInput}
                      strokeWidth={1.5}
                    />
                  </button>
                ))}
              </div>
              <span className="srm-rating-label">
                {active === 1 && 'Poor'}
                {active === 2 && 'Fair'}
                {active === 3 && 'Good'}
                {active === 4 && 'Great'}
                {active === 5 && 'Excellent!'}
              </span>
            </div>

            <span className="srm-label">{commentLabel}</span>
            <textarea
              className="srm-textarea"
              placeholder={placeholder}
              value={comment}
              onChange={e => setComment(e.target.value)}
              maxLength={1000}
            />

            {/* Data Privacy Act: tell customers exactly how a review is shown, and let them opt out */}
            <div className="srm-privacy">
              <p className="srm-privacy-text">
                {keepPrivate
                  ? 'Only the Garden Studio team will see this review.'
                  : 'Reviews appear on our website with your first name and last initial (and your city for garden projects). Never your full name, address or contact details.'}
              </p>
              <label className="srm-privacy-check">
                <input type="checkbox" checked={keepPrivate} onChange={e => setKeepPrivate(e.target.checked)} />
                Keep my review private
              </label>
            </div>

            {error && <p className="srm-error">{error}</p>}

            <button className="srm-submit" type="submit" disabled={loading}>
              {loading ? 'Submitting…' : 'Submit Feedback'}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
