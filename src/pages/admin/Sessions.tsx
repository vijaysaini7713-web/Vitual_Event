import { BellRing, ExternalLink, Mic, MicOff, Plus, Radio, Save, Square, Trash2, UserX } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { backend } from '../../lib/backend';
import { useApp, useCollection, usePresence } from '../../lib/hooks';
import type { PresenceState, Session } from '../../lib/types';
import { fmtTime, LANGS, nowIso, uid } from '../../lib/util';
import { SeatMap } from '../../components/SeatMap';
import { Badge, Button, Field, inputCls, Modal, Tabs, toast } from '../../components/ui';
import { grantMic, HandQueue, PollsPanel, QAPanel, seatLabel } from '../../stage/parts';
import { Card, PageHeader } from './AdminApp';
import { announce, sendCommand } from './actions';

const blank = (): Session => ({ id: uid('sess_'), title: 'New session', status: 'scheduled', streamMode: 'livekit', speakerIds: [], seatRows: 8, seatCols: 14, sourceLanguage: 'en' });

export default function SessionsPage() {
  const { me } = useApp();
  const nav = useNavigate();
  const [sessions] = useCollection('sessions');
  const [profiles] = useCollection('profiles');
  const presence = usePresence();
  const [edit, setEdit] = useState<Session | null>(null);

  const setStatus = async (s: Session, status: Session['status']) => {
    await backend.put('sessions', { ...s, status, ...(status === 'live' ? { startsAt: nowIso(), endsAt: undefined } : status === 'ended' ? { endsAt: nowIso() } : {}) });
    if (status === 'live') await announce(me!.id, `🔴 "${s.title}" is live now`, { sessionId: s.id, label: s.title });
  };

  return (
    <div>
      <PageHeader title="Sessions & live stage" sub="Built-in live stage (LiveKit) – no Zoom link needed. Or paste a YouTube/stream URL as a fallback.">
        <Button onClick={() => setEdit(blank())}><Plus size={16} /> New session</Button>
      </PageHeader>
      <div className="space-y-3 p-6">
        {sessions.map((s) => {
          const inRoom = presence.filter((p) => p.location === `stage:${s.id}`).length;
          return (
            <Card key={s.id} className="flex flex-wrap items-center gap-4 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-semibold">
                  {s.title}
                  {s.status === 'live' ? <Badge color="red">● LIVE</Badge> : s.status === 'ended' ? <Badge>ended</Badge> : <Badge color="blue">scheduled</Badge>}
                </div>
                <div className="text-sm text-neutral-500">
                  {s.speakerIds.map((id) => profiles.find((p) => p.id === id)?.name).filter(Boolean).join(', ') || 'No speaker assigned'} · {s.streamMode === 'livekit' ? 'Built-in stage' : 'Embedded stream'} · {s.seatRows * s.seatCols} seats ·{' '}
                  {inRoom} in room {s.startsAt && `· ${fmtTime(s.startsAt)}`}
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={() => setEdit(s)}>Edit</Button>
              <Button variant="outline" size="sm" onClick={() => nav(`/admin/live/${s.id}`)}>Live control</Button>
              <Button variant="outline" size="sm" onClick={() => window.open(`/stage/${s.id}`, '_blank')}><ExternalLink size={14} /> Stage</Button>
              {s.status !== 'live' ? (
                <Button size="sm" variant="danger" onClick={() => setStatus(s, 'live')}><Radio size={14} /> Go live</Button>
              ) : (
                <Button size="sm" variant="dark" onClick={() => setStatus(s, 'ended')}><Square size={14} /> End</Button>
              )}
            </Card>
          );
        })}
      </div>
      {edit && <SessionEditor session={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function SessionEditor({ session, onClose }: { session: Session; onClose: () => void }) {
  const [s, setS] = useState(session);
  const [profiles] = useCollection('profiles');
  const { settings } = useApp();
  const candidates = profiles.filter((p) => p.status === 'approved' && p.role !== 'attendee');
  return (
    <Modal open onClose={onClose} title="Session" wide>
      <div className="grid gap-3 p-5 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Title"><input className={inputCls} value={s.title} onChange={(e) => setS({ ...s, title: e.target.value })} /></Field></div>
        <div className="sm:col-span-2"><Field label="Description"><textarea className={inputCls} rows={2} value={s.description ?? ''} onChange={(e) => setS({ ...s, description: e.target.value })} /></Field></div>
        <Field label="Planned start"><input type="datetime-local" className={inputCls} value={s.startsAt?.slice(0, 16) ?? ''} onChange={(e) => setS({ ...s, startsAt: e.target.value ? new Date(e.target.value).toISOString() : undefined })} /></Field>
        <Field label="Speaker language (captions source)">
          <select className={inputCls} value={s.sourceLanguage} onChange={(e) => setS({ ...s, sourceLanguage: e.target.value })}>
            {Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Streaming">
          <select className={inputCls} value={s.streamMode} onChange={(e) => setS({ ...s, streamMode: e.target.value as Session['streamMode'] })}>
            <option value="livekit">Built-in live stage (speak, raise hand, give mic)</option>
            <option value="embed">Embed a stream URL (YouTube Live, Vimeo, HLS…)</option>
          </select>
        </Field>
        <Field label="Stream / recording URL" hint="Used for embed mode, and shown as the recording after the session ends.">
          <input className={inputCls} value={s.embedUrl ?? ''} onChange={(e) => setS({ ...s, embedUrl: e.target.value || undefined })} placeholder="https://youtube.com/live/…" />
        </Field>
        <Field label="Seat rows"><input type="number" min={1} max={60} className={inputCls} value={s.seatRows} onChange={(e) => setS({ ...s, seatRows: Math.max(1, +e.target.value) })} /></Field>
        <Field label="Seats per row"><input type="number" min={1} max={60} className={inputCls} value={s.seatCols} onChange={(e) => setS({ ...s, seatCols: Math.max(1, +e.target.value) })} /></Field>
        <div className="sm:col-span-2">
          <Field label="Speakers (they can go live, speak, give the mic to audience)">
            <div className="flex flex-wrap gap-2">
              {candidates.map((p) => {
                const on = s.speakerIds.includes(p.id);
                return (
                  <button key={p.id} onClick={() => setS({ ...s, speakerIds: on ? s.speakerIds.filter((x) => x !== p.id) : [...s.speakerIds, p.id] })} className={`rounded-full border px-3 py-1 text-sm ${on ? 'border-brand bg-brand text-white' : 'border-neutral-300'}`}>
                    {p.name} <span className="opacity-60">({p.role})</span>
                  </button>
                );
              })}
            </div>
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={!!s.strictAttendance} onChange={(e) => setS({ ...s, strictAttendance: e.target.checked })} />
          Strict attendance – log people out after {settings?.attention.maxPings ?? 3} unanswered pings (for certificate / CPD sessions)
        </label>
        <div className="flex justify-between gap-2 sm:col-span-2">
          <Button variant="danger" onClick={async () => { if (confirm('Delete session?')) { await backend.remove('sessions', s.id); onClose(); } }}><Trash2 size={15} /></Button>
          <Button onClick={async () => { await backend.put('sessions', s); toast('Session saved', 'success'); onClose(); }}><Save size={15} /> Save</Button>
        </div>
      </div>
    </Modal>
  );
}

/** Moderator console: big seat map, raised hands, give/revoke mic, ping, remove, Q&A, polls. */
export function LiveControl() {
  const { id } = useParams();
  const { me } = useApp();
  const [sessions] = useCollection('sessions');
  const presence = usePresence();
  const session = sessions.find((s) => s.id === id);
  const [tab, setTab] = useState<'hands' | 'qa' | 'polls'>('hands');
  const [selected, setSelected] = useState<PresenceState | null>(null);
  const audience = useMemo(
    () => presence.filter((p) => p.location === `stage:${id}` && !session?.speakerIds.includes(p.userId) && p.role !== 'superadmin' && p.role !== 'moderator'),
    [presence, id, session?.speakerIds],
  );
  if (!session) return <div className="p-8">Session not found.</div>;
  const sel = selected ? audience.find((a) => a.userId === selected.userId) ?? selected : null;

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={`Live control – ${session.title}`} sub={`${audience.length} in the room · click a seat for actions`}>
        <Button variant="outline" onClick={() => window.open(`/stage/${session.id}`, '_blank')}><ExternalLink size={15} /> Open stage</Button>
        <Button variant="outline" onClick={() => { audience.forEach((a) => sendCommand(me!.id, a.userId, 'ping')); toast(`Pinged ${audience.length} people`); }}>
          <BellRing size={15} /> Ping everyone in room
        </Button>
      </PageHeader>
      <div className="flex min-h-0 flex-1 flex-col xl:flex-row">
        <div className="flex-1 overflow-auto bg-neutral-900 p-6">
          <SeatMap big session={session} states={audience} onSeatClick={setSelected} />
        </div>
        <div className="flex w-full flex-col border-l bg-white xl:w-[400px]">
          <div className="p-2"><Tabs value={tab} onChange={setTab} tabs={[{ id: 'hands', label: `Hands (${audience.filter((a) => a.hand).length})` }, { id: 'qa', label: 'Q&A' }, { id: 'polls', label: 'Polls' }]} /></div>
          <div className="min-h-0 flex-1 overflow-auto">
            {tab === 'hands' && <HandQueue session={session} states={audience} />}
            {tab === 'qa' && <QAPanel session={session} />}
            {tab === 'polls' && <PollsPanel session={session} />}
          </div>
        </div>
      </div>
      <Modal open={!!sel} onClose={() => setSelected(null)} title={sel?.name}>
        {sel && (
          <div className="space-y-3 p-5">
            <div className="text-sm text-neutral-600">
              {sel.company} · Seat {seatLabel(session, sel.seat)} · status <b>{sel.status}</b> {sel.hand && '· ✋ hand raised'} · {sel.device}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {sel.mic ? (
                <Button variant="danger" onClick={() => grantMic(session, sel.userId, false, me!.id)}><MicOff size={15} /> Take mic back</Button>
              ) : (
                <Button variant="success" onClick={() => { grantMic(session, sel.userId, true, me!.id); setSelected(null); }}><Mic size={15} /> Give mic</Button>
              )}
              <Button variant="outline" onClick={() => { sendCommand(me!.id, sel.userId, 'ping'); toast('Ping sent'); }}><BellRing size={15} /> Ping</Button>
              <Button variant="danger" className="sm:col-span-2" onClick={() => { if (confirm(`Remove ${sel.name}?`)) { sendCommand(me!.id, sel.userId, 'kick'); setSelected(null); } }}>
                <UserX size={15} /> Remove from event
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
