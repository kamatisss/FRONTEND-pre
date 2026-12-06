import { useEffect, useState } from 'react';
import { Cpu } from 'lucide-react';
import { getAIDesignerHealth } from '../services/api';

/* Admin analytics: how often the AI Designer used Gemini vs the smart layout engine. */

const COLORS = { ok: '#2A4F3A', cached: '#6B6155' };

export default function AIDesignerHealthCard() {
  const [data,  setData]  = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getAIDesignerHealth(30).then(setData).catch(e => setError(e.message));
  }, []);

  return (
    <div style={{ marginTop: 24, background: '#fff', border: '1px solid #E3D9C6', borderRadius: 16, padding: 24 }}>
      <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#1E1A16', display: 'flex', alignItems: 'center', gap: 8 }}>
        <Cpu size={18} color="#2A4F3A" /> AI Designer health · last 30 days
      </h3>
      <p style={{ margin: '4px 0 16px', fontSize: 13, color: '#5E554A' }}>
        Every request returns three designs. When Gemini can't help, the smart layout engine covers for it.
      </p>
      {error ? <p style={{ color: '#9C3424', margin: 0 }}>{error}</p> : !data ? <p style={{ color: '#6B6155', margin: 0 }}>Loading…</p> : (
        <>
          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginBottom: 16 }}>
            {[
              ['Design requests', data.total.toLocaleString()],
              ['Included an AI design', data.ai_share === null ? '—' : `${data.ai_share}%`],
              ['Average response', data.avg_ms ? `${(data.avg_ms / 1000).toFixed(1)} s` : '—'],
              ['Mode', data.mode === 'engine_only' ? 'Engine only' : 'AI + engine'],
            ].map(([label, value]) => (
              <div key={label}>
                <div style={{ fontSize: 22, fontWeight: 700, color: '#1E1A16' }}>{value}</div>
                <div style={{ fontSize: 12, color: '#5E554A' }}>{label}</div>
              </div>
            ))}
          </div>
          {data.paused && (
            <p style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 600, color: '#7A4E00', background: '#F7ECD2', border: '1px solid #EBD3A0', borderRadius: 10, padding: '8px 12px' }}>
              Gemini is paused right now ({data.paused === 'quota' ? 'daily limit reached; resumes after the quota resets' : 'recent failures; retrying in a few minutes'}). Customers are getting smart layouts.
            </p>
          )}
          {data.statuses.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13, color: '#6B6155' }}>No AI Designer requests yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {data.statuses.map(s => (
                <div key={s.status} style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 320px) 1fr 50px', alignItems: 'center', gap: 12 }}>
                  <span style={{ fontSize: 13, color: '#3A332C', fontWeight: 600 }}>{s.label}</span>
                  <div style={{ height: 10, background: '#EFE8DA', borderRadius: 99, overflow: 'hidden' }}>
                    <div style={{ width: `${(s.count / data.total) * 100}%`, height: '100%', borderRadius: 99, background: COLORS[s.status] || '#B7791F' }} />
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#1E1A16', textAlign: 'right' }}>{s.count}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
