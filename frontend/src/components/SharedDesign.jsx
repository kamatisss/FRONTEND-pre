import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Download, Eye, Leaf, Move3d, ReceiptText, Sparkles, Images } from 'lucide-react';
import { useToast } from './ui/Toast';
import { saveBlob, glbFileName, fileSize } from './ui/download';
import { PublicHeader, PageEnd } from './ProjectHub';
import GrowthStagePicker from './GrowthStagePicker';
import { DEFAULT_GROWTH_STAGE } from '../data/modelSizing';
import { peso } from '../data/projectHub';
import { useIsPhone } from './ui/useMediaQuery';
import { getSharedDesign } from '../services/api';

const ThreeGardenCanvas = lazy(() => import('./ThreeGardenCanvas'));

const fmtDay = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const CATEGORY_LABEL = { plant: 'Plants', hardscape: 'Garden features', furniture: 'Seating' };

// Share links are private: keep this page out of search results while it's open
function useNoIndex(title) {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
  useEffect(() => {
    if (!title) return undefined;
    const before = document.title;
    document.title = `${title} · Garden design`;
    return () => { document.title = before; };
  }, [title]);
}

/*
 * /d/:token — a design someone shared from the AI Designer. Anyone with the link can turn it in 3D
 * and see the plant list and the estimate; nothing here can change it. The server leaves out the
 * yard photo and anything about who made it (share.py).
 */
export default function SharedDesign() {
  const { token } = useParams();
  const phone = useIsPhone();
  const [loaded, setLoaded] = useState({ token: null });
  const [growthStage, setGrowthStage] = useState(DEFAULT_GROWTH_STAGE);
  const canvasRef = useRef(null);
  const [glbBusy, setGlbBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    getSharedDesign(token)
      .then(design => setLoaded({ token, design }))
      .catch(e => setLoaded({ token, error: e.message }));
  }, [token]);

  // Ignore the previous link's result while the next one loads
  const design = loaded.token === token ? loaded.design : null;
  const error = loaded.token === token ? loaded.error : null;
  useNoIndex(design?.name);

  // The owner only: their design as a .glb file (people with just the link view it here)
  const downloadGlb = async () => {
    if (!canvasRef.current || glbBusy) return;
    setGlbBusy(true);
    try {
      const blob = await canvasRef.current.exportGlb({ title: design.name });
      const name = glbFileName(design.name);
      saveBlob(blob, name);
      toast({ id: 'glb', type: 'success', title: '3D file downloaded', message: `${name} · ${fileSize(blob.size)}` });
    } catch (e) {
      toast({ id: 'glb', type: 'error', title: "Couldn't make the 3D file", message: e.message || 'Please try again.' });
    } finally {
      setGlbBusy(false);
    }
  };

  if (error || !design) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col" style={{ fontFamily: 'var(--font-ui)' }}>
        <PublicHeader />
        <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-16 text-center">
          {error ? (
            <>
              <p className="text-xl font-bold text-ink m-0 mb-2">This design isn't available.</p>
              <p className="text-ink-muted m-0 mb-6">The person who shared it may have stopped sharing, or the link is incomplete.</p>
              <Link to="/ai-designer" className="text-accent font-semibold">Design your own garden</Link>
            </>
          ) : <p className="text-ink-subtle m-0">Loading the design…</p>}
        </main>
        {error && <PageEnd title="Want a garden like this?" text="Upload a photo of your yard and get three ready-to-build layouts in about a minute." />}
      </div>
    );
  }

  const rows = design.plant_breakdown || [];
  const groups = Object.entries(rows.reduce((acc, r) => {
    const key = CATEGORY_LABEL[r.category || 'plant'] ? (r.category || 'plant') : 'plant';
    (acc[key] = acc[key] || []).push(r);
    return acc;
  }, {}));
  const lines = (design.estimate_lines || []).filter(l => l.amount > 0);
  const total = Number(design.total_cost) || 0;
  const items = rows.reduce((n, r) => n + (Number(r.quantity) || 0), 0);
  const height = phone ? 360 : 500;

  return (
    <div className="min-h-screen bg-canvas" style={{ fontFamily: 'var(--font-ui)' }}>
      <PublicHeader />

      {design.is_owner && (
        <div className="bg-sage-wash border-b border-sage-soft text-forest-deep text-sm font-semibold text-center px-4 py-2.5 flex items-center justify-center gap-2">
          <Eye size={15} className="shrink-0" /> This is your share link. Anyone you send it to sees this page. Your yard photo isn't included.
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 md:px-6 py-6 md:py-10">
        <div className="mb-5">
          <h1 className="ui-page-title" style={{ fontSize: 'clamp(30px, 4.4vw, 44px)' }}>{design.name}</h1>
          <p className="ui-page-sub">
            A garden design for a {design.lot.width} × {design.lot.length} m yard{items > 0 && `, with ${items} item${items === 1 ? '' : 's'}`}. Made with Garden Studio's AI designer.
          </p>
        </div>

        <section aria-label="3D view of the design" className="relative rounded-panel overflow-hidden border border-line bg-surface mb-2" style={{ height }}>
          <Suspense fallback={<div className="h-full flex items-center justify-center text-ink-subtle">Loading 3D view…</div>}>
            <ThreeGardenCanvas
              ref={canvasRef}
              height={height}
              plants={design.plants}
              gardenPlan={design.garden_plan}
              lotWidth={Number(design.lot.width)}
              lotLength={Number(design.lot.length)}
              survey={design.site}
              groundcover={design.groundcover}
              growthStage={growthStage}
            />
          </Suspense>
          <GrowthStagePicker value={growthStage} onChange={setGrowthStage} short={phone}
            style={{ position: 'absolute', top: 10, left: 10, zIndex: 5 }} />
        </section>
        {design.is_owner && (
          <div className="flex justify-end mb-2">
            <button type="button" onClick={downloadGlb} disabled={glbBusy} aria-busy={glbBusy}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-card border border-line bg-surface hover:border-sage text-accent font-bold text-sm cursor-pointer disabled:opacity-60 disabled:cursor-wait">
              <Download size={16} /> {glbBusy ? 'Preparing 3D file…' : 'Download 3D file (.glb)'}
            </button>
          </div>
        )}
        <p className="text-xs text-ink-subtle m-0 mb-8 flex items-center gap-1.5">
          <Move3d size={13} /> {phone ? 'Drag to turn, pinch to zoom.' : 'Drag to turn, scroll to zoom.'} Switch between planting day and fully grown at the top left.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
          <section className="lg:col-span-2 bg-surface border border-line rounded-panel p-5 md:p-6">
            <h2 className="text-lg font-bold text-ink m-0 mb-4 flex items-center gap-2"><Leaf size={18} className="text-accent" /> What's in this garden</h2>
            {groups.length === 0 && <p className="text-ink-muted m-0">No item list was saved with this design.</p>}
            {groups.map(([key, list]) => (
              <div key={key} className="mb-4 last:mb-0">
                {groups.length > 1 && <p className="text-caption font-bold text-ink-subtle m-0 mb-2">{CATEGORY_LABEL[key]}</p>}
                <ul className="list-none m-0 p-0 divide-y divide-line">
                  {list.map((r, i) => (
                    <li key={`${r.plant_id}-${i}`} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="font-semibold text-ink">{r.name}</span>
                      <span className="text-sm text-ink-muted shrink-0">× {r.quantity}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>

          <aside className="bg-surface border border-line rounded-panel p-5 md:p-6 h-fit">
            <h2 className="text-lg font-bold text-ink m-0 mb-4 flex items-center gap-2"><ReceiptText size={18} className="text-accent" /> Price estimate</h2>
            {lines.length > 0 && (
              <ul className="list-none m-0 p-0 mb-3 flex flex-col gap-2">
                {lines.map((l, i) => (
                  <li key={i} className="flex justify-between gap-3 text-sm">
                    <span className="text-ink-muted">{l.label}</span>
                    <span className="font-semibold text-ink shrink-0">{peso(l.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex justify-between items-baseline gap-3 border-t border-line pt-3">
              <span className="font-bold text-ink">Estimated total</span>
              <span className="text-2xl font-bold text-accent">{peso(total)}</span>
            </div>
            <p className="text-xs text-ink-subtle m-0 mt-3 leading-relaxed">
              Prices as of {fmtDay(design.priced_at)}. Prices and stock can change; the final price is confirmed after a site visit.
            </p>
          </aside>
        </div>
      </main>

      <PageEnd title="Want a garden like this?" text="Upload a photo of your yard and our AI designer makes three ready-to-build layouts in about a minute. Our own crew can build it.">
        <Link to="/ai-designer" className="ui-btn ui-btn-primary ui-btn-lg">
          <Sparkles size={17} /> Design my garden
        </Link>
        <Link to="/projects" className="ui-btn ui-btn-secondary ui-btn-lg">
          <Images size={17} /> See finished gardens
        </Link>
      </PageEnd>
    </div>
  );
}
