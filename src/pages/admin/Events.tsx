import { Archive, CalendarDays, Copy, ExternalLink, LayoutDashboard, Pencil, Plus, Radio, Trash2, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { backend } from '../../lib/backend';
import { useApp } from '../../lib/hooks';
import { EVENT_ID, eventLink, slugify, switchEvent } from '../../lib/eventScope';
import type { PlatformEvent } from '../../lib/types';
import { nowIso } from '../../lib/util';
import { Badge, Button, cx, Field, inputCls, Modal, toast } from '../../components/ui';
import { Card, PageHeader } from './AdminApp';

const STATUS: Record<PlatformEvent['status'], { label: string; color: 'green' | 'yellow' | 'blue' | 'red' }> = {
  live: { label: 'Live', color: 'green' },
  draft: { label: 'Draft', color: 'yellow' },
  ended: { label: 'Ended', color: 'blue' },
  archived: { label: 'Archived', color: 'red' },
};

const toLocal = (iso?: string) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : undefined);
const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');

/** Is an event running right now (by status or by its dates)? */
const isLive = (e: PlatformEvent) => {
  if (e.status === 'live') return true;
  if (e.status !== 'draft' || !e.startsAt) return false;
  const now = Date.now();
  return new Date(e.startsAt).getTime() <= now && (!e.endsAt || new Date(e.endsAt).getTime() >= now);
};

export function useEvents() {
  const [events, setEvents] = useState<PlatformEvent[]>([]);
  const reload = () => backend.listEvents().then(setEvents).catch((e) => toast((e as Error).message, 'error'));
  useEffect(() => {
    reload();
  }, []);
  return [events, reload] as const;
}

export async function openEvent(id: string, path = '/admin') {
  try {
    await backend.enterEvent(id);
    switchEvent(id, path);
  } catch (e) {
    toast((e as Error).message, 'error');
  }
}

export default function EventsPage() {
  const { me } = useApp();
  const [events, reload] = useEvents();
  const [online, setOnline] = useState<Record<string, number>>({});
  const [edit, setEdit] = useState<PlatformEvent | null>(null);
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState<'all' | 'live' | 'upcoming' | 'past'>('all');
  useEffect(() => backend.onPlatformPresence(setOnline), []);

  const totalOnline = Object.values(online).reduce((a, b) => a + b, 0);
  const liveCount = events.filter(isLive).length;
  const shown = useMemo(() => {
    const now = Date.now();
    return events.filter((e) => {
      if (filter === 'live') return isLive(e);
      if (filter === 'upcoming') return !isLive(e) && e.status !== 'archived' && e.startsAt && new Date(e.startsAt).getTime() > now;
      if (filter === 'past') return e.status === 'ended' || e.status === 'archived';
      return true;
    });
  }, [events, filter]);

  if (me?.role !== 'superadmin') return <div className="p-8 text-neutral-500">Only the super admin can manage events.</div>;

  const save = async (e: PlatformEvent) => {
    await backend.saveEvent(e);
    toast('Event updated', 'success');
    reload();
  };

  return (
    <div>
      <PageHeader title="All events" sub="Run many events side by side. Each event has its own venue, booths, agenda, guest list and reports, and its own entry link.">
        <Button onClick={() => setCreating(true)}><Plus size={16} /> New event</Button>
      </PageHeader>
      <div className="space-y-4 p-6">
        <div className="grid gap-3 sm:grid-cols-3">
          <Card className="flex items-center gap-3 p-4">
            <CalendarDays className="text-brand" />
            <div><div className="text-2xl font-semibold">{events.length}</div><div className="text-xs text-neutral-500">events on the platform</div></div>
          </Card>
          <Card className="flex items-center gap-3 p-4">
            <Radio className="text-emerald-600" />
            <div><div className="text-2xl font-semibold">{liveCount}</div><div className="text-xs text-neutral-500">running now</div></div>
          </Card>
          <Card className="flex items-center gap-3 p-4">
            <Users className="text-sky-600" />
            <div><div className="text-2xl font-semibold">{totalOnline}</div><div className="text-xs text-neutral-500">people online across all events</div></div>
          </Card>
        </div>

        <div className="flex flex-wrap gap-1">
          {(['all', 'live', 'upcoming', 'past'] as const).map((f) => (
            <button key={f} className={cx('rounded-full px-3 py-1 text-sm capitalize', filter === f ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-600 hover:bg-neutral-50')} onClick={() => setFilter(f)}>
              {f}
            </button>
          ))}
        </div>

        <div className="grid gap-3 xl:grid-cols-2">
          {shown.map((e) => {
            const here = e.id === EVENT_ID;
            const st = isLive(e) ? STATUS.live : STATUS[e.status];
            return (
              <Card key={e.id} className={cx('p-4', here && 'ring-2 ring-brand')}>
                <div className="flex items-start gap-3">
                  <span className="mt-1 h-10 w-10 shrink-0 rounded-xl" style={{ background: e.brandColor ?? '#be185d' }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-semibold">{e.name}</span>
                      <Badge color={st.color}>{st.label}</Badge>
                      {here && <Badge color="brand">You are here</Badge>}
                    </div>
                    <div className="truncate text-sm text-neutral-500">{e.tagline}</div>
                    <div className="mt-1 text-xs text-neutral-500">{fmt(e.startsAt)} → {fmt(e.endsAt)}</div>
                    <button
                      className="mt-1 flex items-center gap-1 truncate text-xs text-sky-700 hover:underline"
                      onClick={() => navigator.clipboard?.writeText(eventLink(e.id)).then(() => toast('Entry link copied', 'success'))}
                    >
                      <Copy size={12} /> {eventLink(e.id)}
                    </button>
                  </div>
                  <div className="text-right">
                    <div className="flex items-center justify-end gap-1 text-lg font-semibold">
                      {(online[e.id] ?? 0) > 0 && <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />}
                      {online[e.id] ?? 0}
                    </div>
                    <div className="text-[11px] text-neutral-500">online now</div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {!here && <Button size="sm" onClick={() => openEvent(e.id)}><LayoutDashboard size={14} /> Manage</Button>}
                  <Button size="sm" variant="outline" onClick={() => window.open(eventLink(e.id), '_blank')}><ExternalLink size={14} /> Open entry page</Button>
                  <Button size="sm" variant="outline" onClick={() => setEdit(e)}><Pencil size={14} /> Edit</Button>
                  {e.status !== 'archived' && e.id !== 'main' && (
                    <Button size="sm" variant="outline" onClick={() => save({ ...e, status: 'archived' })}><Archive size={14} /> Archive</Button>
                  )}
                  {e.id !== 'main' && !here && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        if (!confirm(`Delete “${e.name}” with all its booths, people and reports? This cannot be undone.`)) return;
                        try {
                          await backend.deleteEvent(e.id);
                          toast('Event deleted', 'success');
                          reload();
                        } catch (err) {
                          toast((err as Error).message, 'error');
                        }
                      }}
                    >
                      <Trash2 size={14} /> Delete
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
          {!shown.length && <div className="rounded-xl border border-dashed p-8 text-center text-sm text-neutral-500">No events here.</div>}
        </div>
        <p className="text-xs leading-5 text-neutral-500">
          Tip: give each event's organiser their own login – add them as superadmin or moderator in that event's Users & access. They only see their event; only platform admins see this page.
        </p>
      </div>
      {edit && <EditEvent ev={edit} onClose={() => setEdit(null)} onSave={async (e) => { await save(e); setEdit(null); }} />}
      {creating && <CreateEvent events={events} onClose={() => setCreating(false)} onDone={() => { setCreating(false); reload(); }} />}
    </div>
  );
}

function EventFields({ ev, set, idEditable }: { ev: PlatformEvent; set: (e: PlatformEvent) => void; idEditable?: boolean }) {
  return (
    <>
      <Field label="Event name">
        <input className={inputCls} value={ev.name} onChange={(e) => set({ ...ev, name: e.target.value, ...(idEditable ? { id: slugify(e.target.value) } : {}) })} />
      </Field>
      {idEditable && (
        <Field label="Entry link" hint={eventLink(ev.id || '…')}>
          <input className={inputCls} value={ev.id} onChange={(e) => set({ ...ev, id: slugify(e.target.value) })} />
        </Field>
      )}
      <Field label="Tagline"><input className={inputCls} value={ev.tagline ?? ''} onChange={(e) => set({ ...ev, tagline: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Starts"><input type="datetime-local" className={inputCls} value={toLocal(ev.startsAt)} onChange={(e) => set({ ...ev, startsAt: fromLocal(e.target.value) })} /></Field>
        <Field label="Ends"><input type="datetime-local" className={inputCls} value={toLocal(ev.endsAt)} onChange={(e) => set({ ...ev, endsAt: fromLocal(e.target.value) })} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Status">
          <select className={inputCls} value={ev.status} onChange={(e) => set({ ...ev, status: e.target.value as PlatformEvent['status'] })}>
            <option value="draft">Draft / scheduled</option>
            <option value="live">Live now</option>
            <option value="ended">Ended</option>
            <option value="archived">Archived</option>
          </select>
        </Field>
        <Field label="Brand colour"><input type="color" className="h-10 w-full rounded-lg border" value={ev.brandColor ?? '#be185d'} onChange={(e) => set({ ...ev, brandColor: e.target.value })} /></Field>
      </div>
    </>
  );
}

function EditEvent({ ev, onClose, onSave }: { ev: PlatformEvent; onClose: () => void; onSave: (e: PlatformEvent) => void }) {
  const [e, setE] = useState(ev);
  return (
    <Modal open onClose={onClose} title={`Edit ${ev.name}`}>
      <div className="space-y-3 p-5">
        <EventFields ev={e} set={setE} />
        <Button className="w-full" onClick={() => onSave(e)}>Save</Button>
      </div>
    </Modal>
  );
}

function CreateEvent({ events, onClose, onDone }: { events: PlatformEvent[]; onClose: () => void; onDone: () => void }) {
  const [ev, setEv] = useState<PlatformEvent>({ id: '', name: '', status: 'draft', createdAt: nowIso(), brandColor: '#be185d' });
  const [from, setFrom] = useState<string>(EVENT_ID);
  const [booths, setBooths] = useState(false);
  const [sessions, setSessions] = useState(false);
  const [busy, setBusy] = useState(false);
  const create = async () => {
    if (!ev.name.trim() || !ev.id) return toast('Give the event a name', 'error');
    setBusy(true);
    try {
      await backend.createEvent({ ...ev, name: ev.name.trim(), createdAt: nowIso() }, { copyFrom: from || undefined, booths, sessions });
      toast(`${ev.name} created. Add its guest list in Users & access.`, 'success');
      onDone();
      if (confirm(`Open “${ev.name}” now to set it up?`)) openEvent(ev.id);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="New event">
      <div className="space-y-3 p-5">
        <EventFields ev={ev} set={setEv} idEditable />
        <Field label="Start from">
          <select className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)}>
            {events.map((e) => <option key={e.id} value={e.id}>Copy venue & branding of “{e.name}”</option>)}
            <option value="">Fresh template venue (lobby, auditorium, hall…)</option>
          </select>
        </Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={booths} onChange={(e) => setBooths(e.target.checked)} /> Also copy booths & products</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sessions} onChange={(e) => setSessions(e.target.checked)} /> Also copy the agenda (sessions)</label>
        <p className="rounded-lg bg-neutral-50 p-3 text-xs leading-5 text-neutral-600">The new event starts with an empty guest list, chats, leads and reports. Your super admin account is added to it.</p>
        <Button className="w-full" disabled={busy} onClick={create}>{busy ? 'Creating…' : 'Create event'}</Button>
      </div>
    </Modal>
  );
}
