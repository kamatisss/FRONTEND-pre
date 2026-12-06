import { useEffect } from 'react';
import { useDesign } from '../context/DesignContext';
import { Check, X, Move, MousePointerClick, CornerDownLeft } from 'lucide-react';

/**
 * PlacementControls — floating overlay with Confirm / Cancel buttons.
 * Positioned at bottom-center of the canvas container.
 */
export default function PlacementControls() {
  const { state, dispatch } = useDesign();
  const { placementMode, previewObject, previewValid } = state;

  const isEditing = placementMode === 'editing';
  const assetName = previewObject?.name || 'Object';
  const assetPrice = previewObject?.price || 0;

  // ── Keyboard shortcuts ─────────────────────────────────────
  useEffect(() => {
    const handleKey = (e) => {
      if (document.querySelector('[aria-modal="true"]')) return;   // a dialog is open over the Studio
      if (e.key === 'Enter' && previewValid) {
        e.preventDefault();
        dispatch({ type: 'CONFIRM_PLACEMENT' });
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        dispatch({ type: 'CANCEL_PLACEMENT' });
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [dispatch, previewValid]);

  if (placementMode === 'idle' || !previewObject) return null;

  return (
    <div className="placement-controls" id="placement-controls">
      {/* Header */}
      <div className="placement-header">
        <Move size={16} className="placement-icon" />
        <span className="placement-mode-label">
          {isEditing ? 'Editing Position' : 'Placement Mode'}
        </span>
      </div>

      {/* Asset info */}
      <div className="placement-info">
        <span className="placement-asset-name">{assetName}</span>
        {assetPrice > 0 && (
          <span className="placement-asset-price">₱{assetPrice.toLocaleString()}</span>
        )}
      </div>

      {/* "Plant a group": odd-numbered drifts look natural (plants only) */}
          {state.previewObject?.productId != null && state.products.find(p => p.id === state.previewObject.productId)?.category === 'plant' && !isEditing && (
            <div role="radiogroup" aria-label="How many to plant" style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'nowrap', flexShrink: 0 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: '#D8CCB6', marginRight: 2 }}>Plant</span>
              {[1, 3, 5, 7].map(n => (
                <button key={n} type="button" role="radio" aria-checked={(state.groupSize || 1) === n}
                  onClick={() => dispatch({ type: 'SET_GROUP_SIZE', payload: n })}
                  title={n === 1 ? 'One plant' : `A natural group of ${n}, spaced to grow`}
                  style={{ minWidth: 34, minHeight: 32, padding: '0 8px', borderRadius: 8, flexShrink: 0, cursor: 'pointer', fontWeight: 700, fontSize: 12.5,
                    border: `1.5px solid ${(state.groupSize || 1) === n ? '#1F3D2C' : '#D8CCB6'}`,
                    background: (state.groupSize || 1) === n ? '#ECEEE4' : '#FBF8F2', color: (state.groupSize || 1) === n ? '#16301F' : '#3A332C' }}>
                  {n === 1 ? '1' : `×${n}`}
                </button>
              ))}
            </div>
          )}

      {/* Action buttons */}
      <div className="placement-actions">
        <button
          className="placement-confirm-btn"
          onClick={() => dispatch({ type: 'CONFIRM_PLACEMENT' })}
          disabled={!previewValid}
          title="Confirm placement (Enter)"
        >
          <Check size={16} />
          <span>Confirm</span>
        </button>

        <button
          className="placement-cancel-btn"
          onClick={() => dispatch({ type: 'CANCEL_PLACEMENT' })}
          title="Cancel placement (Esc)"
        >
          <X size={16} />
          <span>Cancel</span>
        </button>
      </div>

      {/* Hint */}
      <div className="placement-hint">
        <MousePointerClick size={12} />
        <span>Move mouse to position</span>
        <span className="placement-hint-separator">·</span>
        <CornerDownLeft size={12} />
        <span>Enter to confirm</span>
      </div>
    </div>
  );
}
