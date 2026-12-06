import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Camera, Trash2, ChevronDown, ChevronUp, Upload, CloudUpload } from 'lucide-react';
import { listProgressPhotos, deleteProgressPhoto } from '../services/api';
import { sendPhoto, pendingPhotos } from '../crew/outbox';
import { PHOTO_ACCEPT, photoProblem } from '../services/fileCheck';
import { useOutbox, useKeptPhoto } from '../crew/useOutbox';

import { ask } from './ui/dialogs';
const PHASES = [
  { key: 'BEFORE', label: 'Before', hint: 'Site as you found it' },
  { key: 'DURING', label: 'During', hint: 'Work in progress' },
  { key: 'AFTER',  label: 'After',  hint: 'Finished garden' },
];

/**
 * Before / during / after site photos for one booking (field crew).
 * These feed the Project Hub portfolio once the job is signed off.
 * Photos are re-encoded on the server, which strips the phone's GPS metadata.
 * With no signal a photo is kept on the phone and sent later (crew/outbox.js); it shows here as "Waiting".
 */
export default function ProgressPhotos({ booking, user, toast, canUpload = true, onUploaded }) {
  const [open,     setOpen]     = useState(false);
  const [photos,   setPhotos]   = useState(null);
  const [phase,    setPhase]    = useState(booking.status === 'Installing' ? 'DURING' : 'BEFORE');
  const [file,     setFile]     = useState(null);
  const [note,     setNote]     = useState('');
  const [busy,     setBusy]     = useState(false);
  const [error,    setError]    = useState(null);
  const [inputKey, setInputKey] = useState(0);
  const kept = pendingPhotos(useOutbox(), booking.id);

  const load = () => listProgressPhotos(booking.id).then(list => { setPhotos(list); setError(null); }).catch(e => {
    setPhotos(prev => prev || []);
    setError(navigator.onLine === false ? "No signal: photos already sent can't be shown right now." : e.message);
  });
  const loadPhotos = useEffectEvent(() => load());
  useEffect(() => {
    if (!open || photos !== null) return;
    loadPhotos();
  }, [open, photos]); // once loaded (or failed) photos isn't null, so this doesn't repeat

  // A kept photo was sent: show the server's copy instead
  const keptBefore = useRef(kept.length);
  useEffect(() => {
    if (kept.length < keptBefore.current && open) load();
    keptBefore.current = kept.length;
  }, [kept.length]); // eslint-disable-line react-hooks/exhaustive-deps -- only when the count drops

  const handleUpload = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const label = PHASES.find(p => p.key === phase).label;
      const res = await sendPhoto({ label: `${label} photo (booking #${booking.id})`, bookingId: booking.id, file, phase, description: note.trim() });
      setFile(null);
      setNote('');
      setInputKey(k => k + 1);
      if (res.data) {
        setPhotos(prev => [res.data.photo, ...(prev || [])]);
        toast && toast(`${label} photo saved.`);
        onUploaded && onUploaded();
      } else {
        toast && toast(`No signal: the ${label.toLowerCase()} photo is kept on this phone and sends by itself later.`);
      }
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  };

  const handleDelete = async (photo) => {
    if (!(await ask({ title: 'Delete this photo?', confirmLabel: 'Delete photo' }))) return;
    try {
      await deleteProgressPhoto(booking.id, photo.id);
      setPhotos(prev => prev.filter(p => p.id !== photo.id));
      onUploaded && onUploaded();
    } catch (e) {
      toast ? toast(e.message, 'error') : setError(e.message);
    }
  };

  const counts = Object.fromEntries(PHASES.map(p => [p.key,
    (photos || []).filter(x => x.construction_phase === p.key).length + kept.filter(e => e.body.phase === p.key).length]));
  const total = (photos?.length || 0) + kept.length;

  return (
    <div className="border border-line rounded-card overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full min-h-[48px] flex items-center justify-between px-3 py-2.5 bg-surface hover:bg-canvas cursor-pointer border-none text-left"
      >
        <span className="flex items-center gap-2 text-sm font-bold text-ink-2">
          <Camera size={15} className="text-accent" /> Site photos
          {total > 0 && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-sage-tint text-accent">{total}</span>
          )}
          {kept.length > 0 && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-warning-bg text-warning">{kept.length} waiting</span>
          )}
        </span>
        {open ? <ChevronUp size={14} className="text-ink-subtle" /> : <ChevronDown size={14} className="text-ink-subtle" />}
      </button>

      {open && (
        <div className="p-3 bg-canvas border-t border-line flex flex-col gap-3">
          {canUpload && (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-3 gap-1.5">
                {PHASES.map(p => (
                  <button
                    key={p.key}
                    onClick={() => setPhase(p.key)}
                    title={p.hint}
                    className={`min-h-[44px] rounded-control text-sm font-bold border cursor-pointer transition-colors
                      ${phase === p.key ? 'bg-accent text-white border-accent' : 'bg-surface text-ink-muted border-line hover:border-sage'}`}
                  >
                    {p.label}{photos || kept.length ? ` · ${counts[p.key]}` : ''}
                  </button>
                ))}
              </div>
              <input
                key={inputKey}
                type="file"
                accept={PHOTO_ACCEPT}
                capture="environment"
                disabled={busy}
                onChange={async (e) => {
                  // Refused here, before the slow upload on mobile data, rather than by the server after it
                  const picked = e.target.files?.[0] || null;
                  const problem = picked ? await photoProblem(picked) : null;
                  setError(problem);
                  setFile(problem ? null : picked);
                  if (problem) setInputKey(k => k + 1);
                }}
                className="w-full text-sm text-ink-muted px-2 py-2.5 border border-line rounded-control bg-surface cursor-pointer"
              />
              <input
                type="text"
                value={note}
                maxLength={500}
                onChange={e => setNote(e.target.value)}
                placeholder="Short note (optional), e.g. 'Front lawn after sod laying'"
                className="w-full text-sm px-3 py-2.5 border border-line rounded-control bg-surface"
              />
              <button
                onClick={handleUpload}
                disabled={busy || !file}
                className="flex items-center justify-center gap-2 w-full min-h-[48px] bg-ink hover:bg-ink-2 text-white text-sm font-bold rounded-control border-none cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Upload size={13} /> {busy ? 'Uploading…' : `Upload ${PHASES.find(p => p.key === phase).label} Photo`}
              </button>
              <p className="text-xs text-ink-muted m-0 leading-relaxed">
                Shoot the garden, not people or plate numbers. Location data is removed from the photo automatically.
              </p>
            </div>
          )}

          {error && <p className="text-sm text-danger font-semibold m-0" role="alert">{error}</p>}

          {photos === null && !kept.length ? (
            <p className="text-xs text-ink-subtle m-0">Loading photos…</p>
          ) : total === 0 ? (
            <p className="text-xs text-ink-subtle m-0">No photos yet.</p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {kept.map(e => <KeptPhoto key={e.id} entry={e} />)}
              {(photos || []).map(p => (
                <div key={p.id} className="relative rounded-control overflow-hidden border border-line bg-surface">
                  <a href={p.file_url} target="_blank" rel="noopener noreferrer">
                    <img src={p.file_url} alt={p.description || p.phase_display} className="w-full h-20 object-cover block" loading="lazy" />
                  </a>
                  <span className="absolute top-1 left-1 text-caption font-bold bg-black/60 text-white px-1.5 py-0.5 rounded">
                    {p.phase_display}
                  </span>
                  {canUpload && String(p.uploader) === String(user?.user_id) && (
                    <button
                      onClick={() => handleDelete(p)}
                      title="Delete photo"
                      className="absolute top-1 right-1 p-1 bg-surface/90 hover:bg-danger-bg text-danger rounded border-none cursor-pointer"
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* A photo still on this phone: waiting for signal, or refused by the server (reason in the outbox bar) */
function KeptPhoto({ entry }) {
  const url = useKeptPhoto(entry.id);
  const failed = entry.state === 'failed';
  const phase = PHASES.find(p => p.key === entry.body.phase)?.label || '';
  return (
    <div className={`relative rounded-control overflow-hidden border bg-surface ${failed ? 'border-danger-border' : 'border-warning-border'}`}
      title={failed ? entry.error : 'Sends by itself when you have signal'}>
      {url ? <img src={url} alt={entry.body.description || phase} className="w-full h-20 object-cover block opacity-80" />
        : <div className="w-full h-20 bg-sunken" />}
      <span className="absolute top-1 left-1 text-caption font-bold bg-black/60 text-white px-1.5 py-0.5 rounded">
        {phase}
      </span>
      <span className={`absolute bottom-1 left-1 right-1 text-[10px] font-bold px-1.5 py-0.5 rounded inline-flex items-center gap-1 justify-center
        ${failed ? 'bg-danger text-white' : 'bg-warning-bg text-warning'}`}>
        <CloudUpload size={10} /> {failed ? 'Not sent' : 'Waiting'}
      </span>
    </div>
  );
}
