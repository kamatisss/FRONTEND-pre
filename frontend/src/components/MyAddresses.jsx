import React, { useEffect, useState } from 'react';
import { MapPin, Plus, Star, Pencil, Trash2, Loader2, X } from 'lucide-react';
import AddressPicker from './AddressPicker';
import { addressReady, emptyAddress, toPayload } from '../data/address';
import PinMap from './PinMap';
import { listAddresses, createAddress, updateAddress, deleteAddress, makeDefaultAddress } from '../services/api';
import { normalizePhMobile } from '../services/checkout';

import { useMe } from '../services/me';
import { ask } from './ui/dialogs';
/* The customer's address book (Quezon Province only, every address pinned). Checkout and bookings
   offer these first; the default one is picked automatically. */
const MAX = 10;

export default function MyAddresses({ embedded = false }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);   // null | { id?, label, contact_name, contact_phone, address }
  const [busy, setBusy] = useState(false);

  const load = () => listAddresses().then(setList).catch(() => setError('Could not load your addresses.'));
  useEffect(() => { load(); }, []);

  // A new address starts with the account's own name and mobile as the receiver (change it for someone else)
  const me = useMe();
  const startNew = () => setEditing({ label: list?.length ? 'Other' : 'Home',
    contact_name: me ? `${me.first_name} ${me.last_name}`.trim() : '', contact_phone: me?.phone || '', address: emptyAddress() });
  const startEdit = (a) => setEditing({
    id: a.id, label: a.label, contact_name: a.contact_name, contact_phone: a.contact_phone,
    address: { city_code: a.city_code, barangay_code: a.barangay_code, street: a.street, landmark: a.landmark, lat: a.lat, lng: a.lng, source: 'pin' },
  });

  const save = async (e) => {
    e.preventDefault();
    setError('');
    if (!addressReady(editing.address)) { setError('Choose the town and barangay, enter the street, and pin the house on the map.'); return; }
    if (editing.contact_phone && !normalizePhMobile(editing.contact_phone)) { setError('Enter a valid PH mobile number, e.g. 09171234567.'); return; }
    setBusy(true);
    const body = { ...toPayload(editing.address), label: editing.label.trim() || 'Home',
      contact_name: editing.contact_name.trim(), contact_phone: editing.contact_phone.trim() };
    try {
      if (editing.id) await updateAddress(editing.id, body); else await createAddress(body);
      setEditing(null);
      await load();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const remove = async (a) => {
    if (!(await ask({ title: `Remove "${a.label}"?`, text: 'It leaves your address book. Past orders and bookings keep their address.', confirmLabel: 'Remove address' }))) return;
    await deleteAddress(a.id).catch(() => setError('Could not remove it. Try again.'));
    load();
  };
  const makeDefault = async (a) => { await makeDefaultAddress(a.id).catch(() => {}); load(); };

  return (
    <div className={embedded ? '' : 'max-w-3xl mx-auto px-4 py-6 sm:py-8'}>
      <div className="flex items-start justify-between gap-3 mb-5 flex-wrap">
        <div>
          {/* Inside My account the tab already names it */}
          {embedded ? <h2 className="m-0 text-lg font-bold text-ink">Addresses</h2>
            : <h1 className="ui-page-title m-0">My addresses</h1>}
          <p className="m-0 mt-1 text-sm text-ink-muted">Saved addresses for deliveries and garden services in Quezon Province. Checkout picks your default.</p>
        </div>
        {!editing && list && list.length < MAX && (
          <button type="button" onClick={startNew}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-card bg-accent hover:bg-accent-hover text-white text-sm font-bold border-none cursor-pointer">
            <Plus size={16} /> Add an address
          </button>
        )}
      </div>

      {error && <p role="alert" className="m-0 mb-4 p-3 rounded-card bg-danger-bg border border-danger-border/50 text-sm text-danger">{error}</p>}

      {editing && (
        <form onSubmit={save} className="mb-6 p-4 sm:p-5 rounded-card border border-line bg-surface shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="m-0 text-base font-bold text-ink">{editing.id ? 'Edit address' : 'New address'}</h2>
            <button type="button" onClick={() => { setEditing(null); setError(''); }} aria-label="Cancel"
              className="p-2 rounded-control bg-transparent border-none cursor-pointer text-ink-subtle hover:text-ink-2"><X size={18} /></button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[['label', 'Label', 'Home, Work…', 40], ['contact_name', 'Receiver (optional)', 'Who receives it', 150],
              ['contact_phone', 'Receiver mobile (optional)', '09171234567', 20]].map(([key, text, ph, max]) => (
              <div key={key}>
                <label htmlFor={`a-${key}`} className="block text-caption font-bold text-ink-muted mb-1">{text}</label>
                <input id={`a-${key}`} value={editing[key]} maxLength={max} placeholder={ph} inputMode={key === 'contact_phone' ? 'tel' : undefined}
                  onChange={e => setEditing(v => ({ ...v, [key]: e.target.value }))}
                  className="w-full min-h-[44px] px-3 rounded-card border border-line text-sm focus:outline-none focus:ring-2 focus:ring-focus/40" />
              </div>
            ))}
          </div>
          <AddressPicker value={editing.address} onChange={(address) => setEditing(v => ({ ...v, address }))} allowSave={false} />
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => { setEditing(null); setError(''); }}
              className="min-h-[44px] px-4 rounded-card border border-line bg-surface text-sm font-bold text-ink-muted cursor-pointer">Cancel</button>
            <button type="submit" disabled={busy}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-card bg-accent hover:bg-accent-hover text-white text-sm font-bold border-none cursor-pointer disabled:opacity-60">
              {busy && <Loader2 size={16} className="animate-spin" />} Save address
            </button>
          </div>
        </form>
      )}

      {list === null && !error && <p className="text-sm text-ink-muted">Loading…</p>}
      {list && list.length === 0 && !editing && (
        <div className="p-8 rounded-card border border-dashed border-line-2 text-center">
          <MapPin className="mx-auto text-accent" size={28} />
          <p className="m-0 mt-2 font-bold text-ink-2">No saved addresses yet</p>
          <p className="m-0 mt-1 text-sm text-ink-muted">Add your home once and checkout fills it in for you.</p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {list?.map(a => (
          <div key={a.id} className={`rounded-card border bg-surface overflow-hidden ${a.is_default ? 'border-sage' : 'border-line'}`}>
            <PinMap center={{ lat: a.lat, lng: a.lng, zoom: 16 }} value={{ lat: a.lat, lng: a.lng }} readOnly height={130} ariaLabel={`Map of ${a.label}`} />
            <div className="p-4">
              <div className="flex items-center gap-2">
                <span className="font-bold text-ink">{a.label}</span>
                {a.is_default && <span className="text-caption font-bold px-2 py-0.5 rounded-full bg-sage-tint text-accent">Default</span>}
              </div>
              <p className="m-0 mt-1 text-sm text-ink-muted leading-snug">{a.text}</p>
              {(a.contact_name || a.contact_phone) && (
                <p className="m-0 mt-1 text-xs text-ink-subtle">{[a.contact_name, a.contact_phone].filter(Boolean).join(' · ')}</p>
              )}
              <div className="flex gap-1 mt-3 flex-wrap">
                {!a.is_default && (
                  <button type="button" onClick={() => makeDefault(a)} className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-control border border-line bg-surface text-xs font-bold text-ink-muted cursor-pointer"><Star size={13} /> Make default</button>
                )}
                <button type="button" onClick={() => startEdit(a)} className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-control border border-line bg-surface text-xs font-bold text-ink-muted cursor-pointer"><Pencil size={13} /> Edit</button>
                <button type="button" onClick={() => remove(a)} className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-control border border-danger-border/40 bg-surface text-xs font-bold text-danger cursor-pointer"><Trash2 size={13} /> Remove</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
