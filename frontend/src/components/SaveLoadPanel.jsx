import { useState, useEffect, useEffectEvent } from 'react';
import { createPortal } from 'react-dom';
import { useDesign } from '../context/DesignContext';
import { saveDesign, listDesigns, deleteDesign, submitDesign } from '../services/api';
import {
  Save, FolderOpen, Sparkles, X, Loader, HardDrive, Send, Trash2, Lock
} from 'lucide-react';
import { DEFAULT_TIME_OF_DAY } from '../data/studioLight';
import { useToast } from './ui/Toast';

import { loadDesignForStudio } from '../data/studioDesign';
import { previewScene, queuePreview } from '../data/designPreview';
import { ask } from './ui/dialogs';
/* ═══════════════════════════════════════════════════════════════
   INLINE STYLES
   ═══════════════════════════════════════════════════════════════ */
const T = {
  row: { display: 'flex', alignItems: 'center', gap: 8 },
  iconBtn: {
    width: 40, height: 40, borderRadius: 8, border: '1px solid #E3D9C6',
    background: '#FBF8F2', cursor: 'pointer', display: 'flex',
    alignItems: 'center', justifyContent: 'center',
    color: '#6B6155', transition: 'all 0.15s',
  },
  submitBtn: {
    marginLeft: 8, padding: '8px 14px', background: '#1E1A16', color: '#FBF8F2',
    borderRadius: 8, fontSize: '0.75rem', fontWeight: 700, border: 'none',
    cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8,
    transition: 'background 0.15s',
  },
  dirtyDot: {
    width: 8, height: 8, borderRadius: '50%', background: '#B7791F',
    marginLeft: 4, flexShrink: 0,
  },
  /* Modal */
  overlay: {
    position: 'fixed', inset: 0, zIndex: 40,
    background: 'rgba(30,26,22,0.4)', backdropFilter: 'blur(4px)',
    display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '80px 16px 16px 16px',
  },
  modal: {
    background: '#FBF8F2', borderRadius: 20, width: '100%', maxWidth: 440,
    boxShadow: '0 20px 60px rgba(0,0,0,0.15)', border: '1px solid #E3D9C6', overflow: 'hidden',
    marginTop: '8px',
  },
  modalHeader: {
    padding: '20px 32px', borderBottom: '1px solid #E3D9C6',
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
  },
  modalTitle: {
    fontSize: '1.15rem', fontWeight: 700, color: '#1E1A16',
    display: 'flex', alignItems: 'center', gap: 12, margin: 0,
  },
  modalTitleIcon: {
    width: 40, height: 40, background: '#F7ECD2', borderRadius: 12,
    display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#7A4E00',
  },
  modalCloseBtn: {
    width: 36, height: 36, background: '#EFE8DA', border: 'none', borderRadius: '50%',
    cursor: 'pointer', color: '#6B6155', display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  modalBody: { padding: 24, maxHeight: 400, overflowY: 'auto' },
  loadingText: { textAlign: 'center', padding: '32px 0', color: '#6B6155', fontWeight: 500 },
  emptyText: { textAlign: 'center', padding: '64px 24px', color: '#6B6155', fontStyle: 'italic', lineHeight: 1.5 },
  designRow: {
    padding: 16, borderRadius: 12, background: '#F5EFE3', marginBottom: 12,
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    transition: 'background 0.15s',
  },
  designName: { fontWeight: 700, color: '#1E1A16', fontSize: '0.9rem', marginBottom: 4 },
  designMeta: { fontSize: 12, fontWeight: 700, color: '#6B6155', letterSpacing: 0 },
  openBtn: {
    padding: '8px 16px', background: '#FBF8F2', color: '#1F3D2C', fontSize: 12, fontWeight: 700,
    borderRadius: 10, border: '1px solid #E3D9C6', cursor: 'pointer', transition: 'all 0.15s',
  },
  deleteBtn: {
    padding: 8, background: 'none', border: 'none', cursor: 'pointer',
    color: '#D8CCB6', transition: 'color 0.15s',
  },
  /* Card variant */
  card: {
    background: '#FBF8F2', borderRadius: 16, border: '1px solid #E3D9C6',
    boxShadow: '0 1px 3px rgba(0,0,0,0.04)', overflow: 'hidden',
  },
  cardHeader: {
    padding: '14px 20px', borderBottom: '1px solid #EFE8DA',
    display: 'flex', alignItems: 'center', gap: 12,
  },
  cardTitle: { color: '#1E1A16', fontWeight: 700, fontSize: '0.85rem', margin: 0 },
  cardBody: { padding: 20 },
  nameInput: {
    width: '100%', padding: '10px 14px', background: '#F5EFE3',
    border: '1px solid #E3D9C6', borderRadius: 10, fontSize: '0.85rem',
    fontWeight: 500, outline: 'none', color: '#1E1A16', boxSizing: 'border-box',
    marginBottom: 16, transition: 'border-color 0.2s',
  },
  cardBtnRow: { display: 'flex', gap: 8, marginBottom: 12 },
  saveBtn: {
    flex: 1, padding: '10px 0', background: '#1F3D2C', color: '#FBF8F2',
    border: 'none', borderRadius: 10, fontSize: 12, fontWeight: 700,
    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
    transition: 'background 0.15s',
  },
  loadBtn: {
    flex: 1, padding: '10px 0', background: '#FBF8F2', color: '#3A332C',
    border: '1px solid #E3D9C6', borderRadius: 10, fontSize: 12, fontWeight: 700,
    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
    transition: 'background 0.15s',
  },
  cardSubmitBtn: {
    width: '100%', padding: '10px 0', background: '#1E1A16', color: '#FBF8F2',
    border: 'none', borderRadius: 10, fontSize: 12, fontWeight: 700,
    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
    transition: 'background 0.15s', marginBottom: 8,
  },
  msgSuccess: { fontSize: 11, fontWeight: 700, textAlign: 'center', color: '#1F3D2C', marginTop: 8 },
  msgError: { fontSize: 11, fontWeight: 700, textAlign: 'center', color: '#C0442E', marginTop: 8 },
  dirtyLabel: { fontSize: 12, fontWeight: 700, textAlign: 'center', color: '#B7791F', letterSpacing: 0, marginTop: 8 },
  bookedChip: {
    display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 999,
    background: '#ECEEE4', color: '#1F3D2C', fontSize: 10, fontWeight: 700, marginLeft: 8, verticalAlign: 'middle',
  },
};

export default function SaveLoadPanel({ toolbarVariant }) {
  const { state, dispatch, totalCost, ground } = useDesign();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!showModal) return;
    
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowModal(false);
      }
    };

    const handleOutsideClick = (e) => {
      const modalEl = document.getElementById('saved-designs-modal');
      if (modalEl && !modalEl.contains(e.target)) {
        setShowModal(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const timeoutId = setTimeout(() => {
      document.addEventListener('click', handleOutsideClick);
    }, 0);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('click', handleOutsideClick);
      clearTimeout(timeoutId);
    };
  }, [showModal]);

  const handleSubmitForReview = async () => {
    if (!state.designId) {
      setMessage('Please save the design first.');
      setTimeout(() => setMessage(''), 3000);
      return;
    }
    setSubmitting(true);
    try {
      await submitDesign(state.designId);
      setMessage('Design submitted for review!');
      setTimeout(() => setMessage(''), 3000);
    } catch (err) {
      setMessage('Submission failed: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const loadDesigns = useEffectEvent(() => fetchDesigns());
  useEffect(() => {
    if (showModal) loadDesigns();
  }, [showModal]);

  const fetchDesigns = async () => {
    setLoadingList(true);
    try {
      const designs = await listDesigns();
      dispatch({ type: 'SET_SAVED_DESIGNS', payload: designs });
    } catch (err) {
      console.error('Failed to load designs:', err);
    } finally {
      setLoadingList(false);
    }
  };

  const designPayload = () => ({
        id: state.designId || undefined,
        name: state.designName,
        original_image_url: state.originalImageUrl || '',
        depth_data: state.depthData || {},
        placed_items: [...state.placedItems.map(item => ({
          product_id: item.productId,
          name: item.name,
          model_type: item.modelType || item.model_type || null,
          price: item.price,
          position: item.position,
          rotation: item.rotation,
          scale: item.scale,
        })), ...(state.carriedItems || [])],
        // the groundcover over the beds (m² per product) goes with it: staff, crew and share links draw it the same way
        dimensions: { ...state.dimensions, groundcover: ground?.entries || [] },
        total_cost: totalCost,
        terrain_height: state.terrainHeight,
        time_of_day: state.timeOfDay,
  });

  // A booked design can't be changed (the crew builds from it): keep the booked one as it is and
  // carry on in a new design. The Studio then works on the new one.
  const saveAsNew = async () => {
    setSaving(true);
    try {
      const base = (state.designName || 'My design').replace(/ \(new version\)$/, '');
      const result = await saveDesign({ ...designPayload(), id: undefined, name: `${base} (new version)`.slice(0, 100) });
      queuePreview(result.id, previewScene(result), result.revision);   // its card picture, in the background
      dispatch({ type: 'SET_DESIGN_META', payload: { designId: result.id, designName: result.name, designLocked: false } });
      dispatch({ type: 'MARK_CLEAN' });
      toast({ id: 'design-save', type: 'success', title: 'Saved as a new design',
        message: `"${result.name}". Your booked design hasn't changed.` });
    } catch (err) {
      toast({ id: 'design-save', type: 'error', title: "Couldn't save the design", message: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage('');
    try {
      const result = await saveDesign(designPayload());
      queuePreview(result.id, previewScene(result), result.revision);   // its card picture, in the background
      dispatch({ type: 'SET_DESIGN_META', payload: { designId: result.id, designLocked: !!result.locked } });
      dispatch({ type: 'MARK_CLEAN' });
      setMessage('Design saved successfully!');
      setTimeout(() => setMessage(''), 3000);
      toast({ id: 'design-save', type: 'success', title: 'Design saved' });
    } catch (err) {
      if (err.locked) {
        dispatch({ type: 'SET_DESIGN_META', payload: { designLocked: true } });
        toast({ id: 'design-save', type: 'info', title: 'This design is booked', message: err.message, duration: 0,
          action: { label: 'Save as a new design', onClick: saveAsNew } });
      } else {
        setMessage('Save failed: ' + err.message);
        toast({ id: 'design-save', type: 'error', title: "Couldn't save the design", message: err.message });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleLoad = async (id) => {
    try {
      // Both design formats (AI Designer and Studio), extra items kept (data/studioDesign.js)
      const { payload, products } = await loadDesignForStudio(id, state.products);
      if (products) dispatch({ type: 'SET_PRODUCTS', payload: products });
      dispatch({ type: 'LOAD_DESIGN', payload });
      setShowModal(false);
      setMessage('Design loaded!');
      setTimeout(() => setMessage(''), 3000);
    } catch (err) {
      setMessage('Load failed: ' + err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!(await ask({ title: 'Delete this design?', text: 'It is removed from your saved designs.', confirmLabel: 'Delete design' }))) return;
    try {
      await deleteDesign(id);
      fetchDesigns();
    } catch (err) {
      setMessage('Delete failed');
      toast({ id: 'design-delete', type: 'error', title: "Couldn't delete the design", message: err.message });
    }
  };

  const handleNew = async () => {
    if (state.isDirty && !(await ask({ title: 'Start a new design?', text: 'Your unsaved changes will be lost.', confirmLabel: 'Discard changes', cancelLabel: 'Keep editing' }))) return;
    dispatch({ type: 'RESET' });
    setMessage('');
  };

  /* ── Load Modal (shared between variants) ── */
  const loadModal = showModal ? createPortal(
    <div style={T.overlay} onClick={() => setShowModal(false)}>
      <div id="saved-designs-modal" style={T.modal} onClick={e => e.stopPropagation()}>
        <div style={{ padding: '24px', display: 'flex', flexDirection: 'column' }}>
          <div className="flex justify-between items-center border-b pb-2 mb-2">
            <span className="text-sm font-semibold text-ink-2">Saved Designs</span>
            <button 
              onClick={() => setShowModal(false)} 
              className="p-1 rounded hover:bg-sunken text-ink-muted hover:text-ink-2 transition-colors"
              style={{
                border: 'none',
                background: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={18} />
            </button>
          </div>
          <div style={{ ...T.modalBody, padding: 0 }}>
            {loadingList && <p style={T.loadingText}>Loading designs...</p>}
            {!loadingList && state.savedDesigns.length === 0 && (
              <p style={T.emptyText}>No saved designs found.</p>
            )}
            {state.savedDesigns.map(d => (
              <div key={d.id} style={T.designRow}
                onMouseEnter={e => e.currentTarget.style.background = '#F2F3EC'}
                onMouseLeave={e => e.currentTarget.style.background = '#F5EFE3'}>
                <div>
                  <p style={T.designName}>
                    {d.name || 'Untitled'}
                    {d.locked && <span style={T.bookedChip} title="A booking uses this design. Our crew builds from it, so it can't be changed or deleted."><Lock size={10} /> Booked</span>}
                  </p>
                  <p style={T.designMeta}>₱{Number(d.total_cost).toLocaleString()} · {new Date(d.updated_at).toLocaleDateString()}</p>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => handleLoad(d.id)} style={T.openBtn}
                    onMouseEnter={e => { e.currentTarget.style.borderColor = '#2A4F3A'; e.currentTarget.style.background = '#F2F3EC'; }}
                    onMouseLeave={e => { e.currentTarget.style.borderColor = '#E3D9C6'; e.currentTarget.style.background = '#FBF8F2'; }}>
                    Open
                  </button>
                  {!d.locked && (
                    <button
                      onClick={() => handleDelete(d.id)}
                      style={T.deleteBtn}
                      title="Delete Design"
                      aria-label={`Delete ${d.name || 'design'}`}
                      onMouseEnter={e => e.currentTarget.style.color = '#C0442E'}
                      onMouseLeave={e => e.currentTarget.style.color = '#D8CCB6'}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>,
    document.body
  ) : null;

  /* ══════════════════════════════════════════════════════════════
     TOOLBAR VARIANT — horizontal icon row in the top toolbar
     ══════════════════════════════════════════════════════════════ */
  if (toolbarVariant) {
    return (
      <div style={T.row}>
        {/* New */}
        <button onClick={handleNew} style={T.iconBtn} title="New Design"
          onMouseEnter={e => { e.currentTarget.style.background = '#F2F3EC'; e.currentTarget.style.color = '#1F3D2C'; e.currentTarget.style.borderColor = '#C9D0BE'; }}
          onMouseLeave={e => { e.currentTarget.style.background = '#FBF8F2'; e.currentTarget.style.color = '#6B6155'; e.currentTarget.style.borderColor = '#E3D9C6'; }}>
          <Sparkles size={22} />
        </button>

        {/* Save */}
        <button onClick={handleSave} disabled={saving} style={T.iconBtn} title="Save Design"
          onMouseEnter={e => { e.currentTarget.style.background = '#F2F3EC'; e.currentTarget.style.color = '#1F3D2C'; e.currentTarget.style.borderColor = '#C9D0BE'; }}
          onMouseLeave={e => { e.currentTarget.style.background = '#FBF8F2'; e.currentTarget.style.color = '#6B6155'; e.currentTarget.style.borderColor = '#E3D9C6'; }}>
          {saving ? <Loader size={22} style={{ animation: 'spin 1s linear infinite' }} /> : <Save size={22} />}
        </button>

        {/* Load */}
        <button onClick={() => setShowModal(true)} style={T.iconBtn} title="Open Design"
          onMouseEnter={e => { e.currentTarget.style.background = '#F2F3EC'; e.currentTarget.style.color = '#1F3D2C'; e.currentTarget.style.borderColor = '#C9D0BE'; }}
          onMouseLeave={e => { e.currentTarget.style.background = '#FBF8F2'; e.currentTarget.style.color = '#6B6155'; e.currentTarget.style.borderColor = '#E3D9C6'; }}>
          <FolderOpen size={22} />
        </button>

        {/* Unsaved indicator */}
        {state.isDirty && <div style={T.dirtyDot} title="Unsaved changes" />}

        {/* A booking uses this design: saving offers a new design instead */}
        {state.designId && state.designLocked && (
          <span style={{ ...T.bookedChip, marginLeft: 0 }}
            title="A booking uses this design. Our crew builds from it, so your changes save as a new design.">
            <Lock size={10} /> Booked
          </span>
        )}

        {/* Submit for Review */}
        {state.designId && !state.designLocked && (
          <button onClick={handleSubmitForReview} disabled={submitting || state.isDirty}
            style={{ ...T.submitBtn, opacity: (submitting || state.isDirty) ? 0.5 : 1 }}
            onMouseEnter={e => { if (!submitting) e.currentTarget.style.background = '#000'; }}
            onMouseLeave={e => { if (!submitting) e.currentTarget.style.background = '#1E1A16'; }}>
            <Send size={14} />
            {submitting ? 'Submitting...' : 'Submit Review'}
          </button>
        )}

        {loadModal}
      </div>
    );
  }

  /* ══════════════════════════════════════════════════════════════
     CARD VARIANT — full panel (fallback)
     ══════════════════════════════════════════════════════════════ */
  return (
    <div style={T.card}>
      <div style={T.cardHeader}>
        <HardDrive size={18} style={{ color: '#2A4F3A' }} />
        <h3 style={T.cardTitle}>Design Settings</h3>
      </div>
      <div style={T.cardBody}>
        <input type="text" value={state.designName}
          onChange={e => dispatch({ type: 'SET_DESIGN_META', payload: { designName: e.target.value } })}
          placeholder="Untitled Design" style={T.nameInput}
          onFocus={e => { e.target.style.borderColor = '#2A4F3A'; e.target.style.boxShadow = '0 0 0 3px rgba(31,61,44,0.15)'; }}
          onBlur={e => { e.target.style.borderColor = '#E3D9C6'; e.target.style.boxShadow = 'none'; }}
        />
        <div style={T.cardBtnRow}>
          <button onClick={handleSave} disabled={saving} style={T.saveBtn}>
            {saving ? <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Save size={14} />} Save
          </button>
          <button onClick={() => setShowModal(true)} style={T.loadBtn}>
            <FolderOpen size={14} /> Load
          </button>
        </div>
        {state.designId && (
          <button onClick={handleSubmitForReview} disabled={submitting || state.isDirty}
            style={{ ...T.cardSubmitBtn, opacity: (submitting || state.isDirty) ? 0.5 : 1 }}>
            <Send size={14} /> Submit for Review
          </button>
        )}
        {message && <p style={message.includes('fail') ? T.msgError : T.msgSuccess}>{message}</p>}
        {state.isDirty && <p style={T.dirtyLabel}>● Unsaved changes</p>}
      </div>
      {loadModal}
    </div>
  );
}
