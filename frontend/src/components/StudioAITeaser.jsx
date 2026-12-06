import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, Lock, X } from 'lucide-react';
import { useDesign } from '../context/DesignContext';
import { saveAiPrefill, trackFunnel } from '../services/guestSession';
import { useIsPhone } from './ui/useMediaQuery';
import { clampLot, lotOf } from '../data/lot';   // same 2–50 m range as the Studio's lot

/*
 * Floating "Let AI design this yard" card inside the 3D Studio. Carries the lot
 * size and the plants already placed over to the AI Designer. Guests are asked to
 * sign in first (the AI runs on a paid quota); signed-in users go straight there.
 */

const STYLES = [
  { name: 'Minimalist',  bg: 'linear-gradient(135deg,#E4E8DA 0%,#A8B5A0 45%,#E3D9C6 100%)' },
  { name: 'Lush',        bg: 'linear-gradient(135deg,#16301F 0%,#2A4F3A 50%,#84cc16 100%)' },
  { name: 'Tropical',    bg: 'linear-gradient(135deg,#16301F 0%,#2A4F3A 40%,#B7791F 100%)' },
];


export default function StudioAITeaser({ guest, onGate }) {
  const { state, dispatch } = useDesign();
  const navigate = useNavigate();
  const [open, setOpen] = useState(() => window.innerWidth >= 900);
  const phone = useIsPhone();

  const { width, length } = state.dimensions;
  const plantIds = [...new Set(state.placedItems
    .map(item => state.products.find(p => p.id === item.productId))
    .filter(p => p && p.category === 'plant')
    .map(p => String(p.id)))];

  const setLot = (field, value) => dispatch({ type: 'SET_DIMENSIONS', payload: { [field]: value } });

  const go = () => {
    saveAiPrefill({ lotWidth: clampLot(width), lotLength: clampLot(length, 15), plantIds, outline: lotOf(state.dimensions).outline });
    if (guest) {
      trackFunnel('ai_teaser_clicked');
      onGate('ai');
    } else {
      navigate('/ai-designer');
    }
  };

  const box = {
    position: 'absolute', left: phone ? 12 : 16, bottom: phone ? 12 : 24, zIndex: 11, fontFamily: "'Instrument Sans', 'Instrument Sans Fallback', system-ui, sans-serif",
  };

  if (!open) {
    return (
      <div style={box}>
        <button onClick={() => setOpen(true)} style={{
          display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px', borderRadius: 999, border: 'none',
          background: '#1E1A16', color: '#FBF8F2', fontWeight: 600, fontSize: 13,
          boxShadow: '0 8px 24px rgba(30,26,22,0.3)', cursor: 'pointer',
        }}>
          <Sparkles size={15} /> Let AI design it
        </button>
      </div>
    );
  }

  const input = {
    width: 56, padding: '6px 8px', border: '1px solid #E3D9C6', borderRadius: 8,
    fontSize: 13, fontWeight: 700, color: '#1E1A16', textAlign: 'center',
  };

  return (
    <div style={{ ...box, width: 'min(288px, calc(100% - 24px))', background: '#FBF8F2', borderRadius: 16, border: '1px solid #E4E8DA', boxShadow: '0 16px 40px rgba(30,26,22,0.16)', overflow: 'hidden' }}>
      <div style={{ padding: '14px 16px 12px', background: 'linear-gradient(135deg,#ECEEE4,#FBF8F2)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <p style={{ margin: 0, fontFamily: "'Fraunces', 'Fraunces Fallback', Georgia, serif", fontWeight: 450, fontSize: 18, lineHeight: 1.15, color: '#1F3D2C', display: 'flex', alignItems: 'center', gap: 6, fontVariationSettings: "'opsz' 36, 'SOFT' 30" }}>
            <Sparkles size={15} color="#1F3D2C" /> Let AI design this yard
          </p>
          <button onClick={() => setOpen(false)} aria-label="Minimize" style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#6B6155', padding: 2 }}>
            <X size={16} />
          </button>
        </div>
        <p style={{ margin: '6px 0 0', fontSize: 12, color: '#5E554A', lineHeight: 1.5 }}>
          Get three complete layouts that fit your budget, in seconds.
        </p>
      </div>

      <div style={{ padding: '12px 16px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#3A332C', fontWeight: 600, marginBottom: 10 }}>
          Yard
          <input type="number" min="2" max="100" step="0.5" value={width} aria-label="Yard width in meters"
                 onChange={e => setLot('width', e.target.value)} onBlur={e => setLot('width', clampLot(e.target.value))} style={input} />
          ×
          <input type="number" min="2" max="100" step="0.5" value={length} aria-label="Yard length in meters"
                 onChange={e => setLot('length', e.target.value)} onBlur={e => setLot('length', clampLot(e.target.value, 15))} style={input} />
          m
        </div>
        <p style={{ margin: '0 0 10px', fontSize: 11, color: '#6B6155' }}>
          {plantIds.length
            ? `Designs will use only the ${plantIds.length} plant type${plantIds.length > 1 ? 's' : ''} you placed. Remove them to let the AI choose.`
            : 'Tip: place the plants you want and the AI designs with only those, or place none and it chooses for you.'}
        </p>

        {/* Locked previews — a hint of what the AI produces */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 12 }}>
          {STYLES.map(s => (
            <div key={s.name} style={{ position: 'relative', height: 54, borderRadius: 10, background: s.bg, overflow: 'hidden' }}>
              <div style={{ position: 'absolute', inset: 0, backdropFilter: 'blur(2px)', background: 'rgba(251,248,242,0.15)',
                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                {guest && <Lock size={12} color="#FBF8F2" />}
                <span style={{ fontSize: 10, fontWeight: 700, color: '#FBF8F2', textShadow: '0 1px 3px rgba(0,0,0,0.4)' }}>{s.name}</span>
              </div>
            </div>
          ))}
        </div>

        <button onClick={go} style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
          padding: '10px 12px', borderRadius: 10, border: 'none', cursor: 'pointer',
          background: '#1E1A16', color: '#FBF8F2', fontWeight: 600, fontSize: 13,
        }}>
          {guest ? 'Sign in to generate, free' : 'Open AI Designer'}
        </button>
        {guest && (
          <p style={{ margin: '8px 0 0', fontSize: 10.5, color: '#6B6155', textAlign: 'center' }}>
            The account is free, and your 3D design comes with you when you sign in.
          </p>
        )}
      </div>
    </div>
  );
}
