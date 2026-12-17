import { CalendarDays, Copy, ExternalLink, Globe, LayoutDashboard, Lock, LogOut, Plus, Shield, Trash2, Wand2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { eventLink, slugify, switchEvent } from '../../lib/eventScope';
import { platform, type Account as Acc } from '../../lib/platform';
import type { PlatformEvent } from '../../lib/types';
import { Badge, Button, cx, Field, inputCls, Modal, toast } from '../../components/ui';
import { PLATFORM_NAME } from './PlatformApp';

const STATUS: Record<string, { label: string; color: 'green' | 'yellow' | 'blue' | 'red' }> = {
  live: { label: 'Published', color: 'green' },
  draft: { label: 'Draft', color: 'yellow' },
  ended: { label: 'Ended', color: 'blue' },
  archived: { label: 'Archived', color: 'red' },
};
const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Date not set');
const toIso = (v: string) => (v ? new Date(v).toISOString() : undefined);

export function PlatformHeader({ acc, owner }: { acc: Acc | null; owner?: boolean }) {
  const nav = useNavigate();
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between border-b bg-white/90 px-5 py-3 backdrop-blur sm:px-8">
      <Link to="/" className="flex items-center gap-2 font-semibold">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-fuchsia-600 to-amber-400 text-white">✦</span>
        {PLATFORM_NAME}
      </Link>
      <div className="flex items-center gap-2 text-sm">
        <Link to="/account" className="rounded-lg px-3 py-1.5 hover:bg-neutral-100">My events</Link>
        {owner && <Link to="/owner" className="flex items-center gap-1 rounded-lg px-3 py-1.5 hover:bg-neutral-100"><Shield size={14} /> Owner</Link>}
        <span className="hidden text-neutral-500 sm:inline">{acc?.email}</span>
        <Button size="sm" variant="outline" onClick={async () => { await platform.signOut(); nav('/'); }}><LogOut size={14} /> Log out</Button>
      </div>
    </header>
  );
}

function SetPassword() {
  const [pw, setPw] = useState('');
  const [, setParams] = useSearchParams();
  return (
    <Modal open onClose={() => setParams({})} title="Set a new password">
      <form className="space-y-3 p-5" onSubmit={async (e) => {
        e.preventDefault();
        try { await platform.setPassword(pw); toast('Password changed', 'success'); setParams({}); } catch (err) { toast((err as Error).message, 'error'); }
      }}>
        <Field label="New password"><input type="password" minLength={8} required className={inputCls} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
        <Button className="w-full"><Lock size={15} /> Save password</Button>
      </form>
    </Modal>
  );
}

function CreateEvent({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const [f, setF] = useState({ name: '', id: '', tagline: '', starts: '', ends: '', color: '#be185d', entry: 'list' as 'list' | 'open', sample: true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const create = async () => {
    setError('');
    if (!f.name.trim() || f.id.length < 3) return setError('Please give your event a name (and a link of at least 3 characters).');
    setBusy(true);
    try {
      if (!(await platform.idFree(f.id))) throw new Error('This link is already taken – please change it.');
      await platform.createEvent({ id: f.id, name: f.name.trim(), tagline: f.tagline.trim() || 'Welcome', startsAt: toIso(f.starts), endsAt: toIso(f.ends), brandColor: f.color, entry: f.entry, sample: f.sample });
      onDone(f.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Create a new event">
      <div className="space-y-3 p-5">
        <Field label="Event name"><input className={inputCls} autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value, id: slugify(e.target.value) })} placeholder="e.g. Jaipur Design Week 2027" /></Field>
        <Field label="Event link" hint={eventLink(f.id || 'your-event')}>
          <input className={inputCls} value={f.id} onChange={(e) => setF({ ...f, id: slugify(e.target.value) })} />
        </Field>
        <Field label="Tagline"><input className={inputCls} value={f.tagline} onChange={(e) => setF({ ...f, tagline: e.target.value })} placeholder="One line about your event" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Starts"><input type="datetime-local" className={inputCls} value={f.starts} onChange={(e) => setF({ ...f, starts: e.target.value })} /></Field>
          <Field label="Ends"><input type="datetime-local" className={inputCls} value={f.ends} onChange={(e) => setF({ ...f, ends: e.target.value })} /></Field>
        </div>
        <div className="grid grid-cols-[1fr_auto] items-end gap-3">
          <Field label="Who can enter?">
            <select className={inputCls} value={f.entry} onChange={(e) => setF({ ...f, entry: e.target.value as 'list' | 'open' })}>
              <option value="list">Only my guest list (I add emails)</option>
              <option value="open">Anyone with the link (name + email)</option>
            </select>
          </Field>
          <Field label="Brand colour"><input type="color" className="h-10 w-16 rounded-lg border" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.sample} onChange={(e) => setF({ ...f, sample: e.target.checked })} /> Add 4 sample booths and a sample session (easy to edit or delete)</label>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <Button className="w-full" size="lg" disabled={busy} onClick={create}>{busy ? 'Creating your venue…' : 'Create event'}</Button>
        <p className="text-xs text-neutral-500">Next, the AI studio asks what your event needs and designs the venue. Your event stays a draft until you publish it.</p>
      </div>
    </Modal>
  );
}

export default function Account() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [acc, setAcc] = useState<Acc | null>(null);
  const [owner, setOwner] = useState(false);
  const [events, setEvents] = useState<(PlatformEvent & { suspended?: boolean })[] | null>(null);
  const [creating, setCreating] = useState(false);
  const load = () => platform.myEvents().then(setEvents).catch((e) => toast((e as Error).message, 'error'));
  useEffect(() => {
    platform.account().then(setAcc);
    platform.isPlatformAdmin().then(setOwner);
    load();
  }, []);

  const manage = (id: string, path = '/admin') => switchEvent(id, path);
  const togglePublish = async (e: PlatformEvent) => {
    const next = e.status === 'live' ? 'draft' : 'live';
    if (next === 'live' && !confirm(`Publish “${e.name}”? Guests can then enter at ${eventLink(e.id)}`)) return;
    await platform.setStatus(e.id, next);
    toast(next === 'live' ? 'Published – share your link!' : 'Back to draft – guests cannot enter', 'success');
    load();
  };

  return (
    <div className="min-h-full bg-neutral-50">
      <PlatformHeader acc={acc} owner={owner} />
      <main className="mx-auto max-w-6xl space-y-6 px-5 py-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl">Hi {acc?.name?.split(' ')[0] || 'there'} 👋</h1>
            <p className="text-neutral-500">Your events. Create one, design it with the AI studio, then publish and share the link.</p>
          </div>
          <Button size="lg" onClick={() => setCreating(true)}><Plus size={18} /> Create event</Button>
        </div>

        {events && !events.length && (
          <div className="rounded-3xl border border-dashed bg-white p-10 text-center">
            <Wand2 className="mx-auto text-brand" size={36} />
            <h2 className="mt-3 text-xl font-semibold">Create your first virtual event</h2>
            <p className="mx-auto mt-1 max-w-md text-neutral-500">It takes a minute. You get a 3D venue with lobby, stage, exhibition hall and lounge – ready to brand with AI.</p>
            <Button className="mt-5" size="lg" onClick={() => setCreating(true)}><Plus size={18} /> Create event</Button>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {(events ?? []).map((e) => {
            const st = STATUS[e.status] ?? STATUS.draft;
            return (
              <div key={e.id} className="rounded-2xl border bg-white p-5 shadow-sm">
                <div className="flex items-start gap-3">
                  <span className="mt-1 h-11 w-11 shrink-0 rounded-xl" style={{ background: e.brandColor ?? '#be185d' }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-lg font-semibold">{e.name}</span>
                      <Badge color={st.color}>{st.label}</Badge>
                      {e.suspended && <Badge color="red">Suspended by platform</Badge>}
                    </div>
                    <div className="truncate text-sm text-neutral-500">{e.tagline}</div>
                    <div className="mt-1 flex items-center gap-1 text-xs text-neutral-500"><CalendarDays size={12} /> {fmt(e.startsAt)}</div>
                    <button className="mt-1 flex items-center gap-1 truncate text-xs text-sky-700 hover:underline" onClick={() => navigator.clipboard?.writeText(eventLink(e.id)).then(() => toast('Link copied', 'success'))}>
                      <Copy size={12} /> {eventLink(e.id)}
                    </button>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => manage(e.id)}><LayoutDashboard size={14} /> Manage</Button>
                  <Button size="sm" variant="outline" onClick={() => manage(e.id, '/admin/ai')}><Wand2 size={14} /> AI studio</Button>
                  <Button size="sm" variant={e.status === 'live' ? 'outline' : 'success'} onClick={() => togglePublish(e)}>
                    <Globe size={14} /> {e.status === 'live' ? 'Unpublish' : 'Publish'}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => window.open(eventLink(e.id), '_blank')}><ExternalLink size={14} /> Open</Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className={cx('ml-auto text-red-600')}
                    onClick={async () => {
                      if (!confirm(`Delete “${e.name}” with its venue, guests and reports? This cannot be undone.`)) return;
                      try { await platform.deleteEvent(e.id); toast('Event deleted', 'success'); load(); } catch (err) { toast((err as Error).message, 'error'); }
                    }}
                    aria-label={`Delete ${e.name}`}
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </main>
      {creating && <CreateEvent onClose={() => setCreating(false)} onDone={(id) => { setCreating(false); toast('Event created! Opening the AI studio…', 'success'); manage(id, '/admin/ai?setup=1'); }} />}
      {params.get('reset') && <SetPassword />}
      {void nav}
    </div>
  );
}
