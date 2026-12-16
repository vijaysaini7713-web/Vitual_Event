import { BellRing, Megaphone, Monitor, Smartphone, UserX } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp, useCollection, usePresence } from '../../lib/hooks';
import type { PresenceState } from '../../lib/types';
import { fmtDuration } from '../../lib/util';
import { Avatar, Badge, Button, cx, Empty, Field, inputCls, toast } from '../../components/ui';
import { Card, PageHeader } from './AdminApp';
import { describe } from './Users';
import type { ActivityEvent, Profile } from '../../lib/types';
import { fmtTime } from '../../lib/util';
import { announce, sendCommand } from './actions';

const statusBadge = (s: PresenceState) =>
  s.status === 'active' ? <Badge color="green">active</Badge> : s.status === 'idle' ? <Badge color="yellow">ping {s.pingLevel}</Badge> : <Badge>away</Badge>;

export function PersonRow({ p, onPing, onKick, extra }: { p: PresenceState; onPing?: () => void; onKick?: () => void; extra?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2 hover:bg-neutral-50">
      <Avatar name={p.name} id={p.userId} size={30} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 truncate text-sm font-medium">
          {p.name} {p.hand && '✋'} {p.mic && '🎤'}
          {p.role !== 'attendee' && <Badge color="purple">{p.role}</Badge>}
        </div>
        <div className="truncate text-xs text-neutral-400">
          {p.company} · here {fmtDuration((Date.now() - p.joinedAt) / 1000)}
        </div>
      </div>
      {p.device === 'mobile' ? <Smartphone size={14} className="text-neutral-400" /> : <Monitor size={14} className="text-neutral-400" />}
      {statusBadge(p)}
      {extra}
      {onPing && (
        <button title="Send 'Are you listening?' ping" onClick={onPing} className="rounded p-1.5 text-amber-600 hover:bg-amber-50">
          <BellRing size={15} />
        </button>
      )}
      {onKick && (
        <button title="Remove from event" onClick={onKick} className="rounded p-1.5 text-red-600 hover:bg-red-50">
          <UserX size={15} />
        </button>
      )}
    </div>
  );
}

export default function Overview() {
  const { me } = useApp();
  const presence = usePresence();
  const [scenes] = useCollection('scenes');
  const [sessions] = useCollection('sessions');
  const [profiles] = useCollection('profiles');
  const [leads] = useCollection('leads');
  const [booths] = useCollection('booths');
  const [events] = useCollection('events');
  const [media] = useCollection('media');
  const [zone, setZone] = useState<string | null>(null);
  const [msg, setMsg] = useState({ text: '', target: '', force: false });

  const zones = useMemo(() => {
    const list = [
      ...scenes.sort((a, b) => a.navOrder - b.navOrder).map((s) => ({ key: s.id, name: s.name })),
      ...sessions.map((s) => ({ key: `stage:${s.id}`, name: `🎤 ${s.title}` })),
      ...booths.map((b) => ({ key: `booth:${b.id}`, name: `🏪 ${b.name}` })),
      ...Array.from({ length: 12 }, (_, i) => ({ key: `table:${i + 1}`, name: `☕ Table ${i + 1}` })),
    ];
    return list.map((z) => ({ ...z, people: presence.filter((p) => p.location === z.key) })).filter((z) => !z.key.startsWith('table:') && !z.key.startsWith('booth:') || z.people.length > 0);
  }, [scenes, sessions, booths, presence]);

  const attendees = presence.filter((p) => p.role === 'attendee' || p.role === 'exhibitor');
  const stats = [
    { label: 'Online now', value: presence.length, color: 'text-neutral-900' },
    { label: 'Active', value: attendees.filter((p) => p.status === 'active').length, color: 'text-emerald-600' },
    { label: 'Pinged (no reply yet)', value: attendees.filter((p) => p.status === 'idle').length, color: 'text-amber-600' },
    { label: 'Away', value: attendees.filter((p) => p.status === 'away').length, color: 'text-neutral-500' },
    { label: 'Registered', value: profiles.length, color: 'text-neutral-900' },
    { label: 'Pending approval', value: profiles.filter((p) => p.status === 'pending').length, color: 'text-red-600' },
    { label: 'Leads', value: leads.length, color: 'text-brand' },
  ];

  const ping = (p: PresenceState) => {
    sendCommand(me!.id, p.userId, 'ping');
    toast(`Ping sent to ${p.name}`);
  };
  const kick = (p: PresenceState) => {
    if (confirm(`Remove ${p.name} from the event now?`)) sendCommand(me!.id, p.userId, 'kick');
  };
  const pingIdle = () => {
    const targets = attendees.filter((p) => p.status !== 'active' || Date.now() - p.updatedAt > 60000);
    targets.forEach((p) => sendCommand(me!.id, p.userId, 'ping'));
    toast(`Ping sent to ${targets.length} people`);
  };

  const sendAnnouncement = async () => {
    if (!msg.text.trim()) return;
    const [kind, id] = msg.target.split(':::');
    const label = kind === 'scene' ? scenes.find((s) => s.id === id)?.name : sessions.find((s) => s.id === id)?.title;
    await announce(me!.id, msg.text.trim(), msg.target ? { [kind === 'scene' ? 'sceneId' : 'sessionId']: id, label, force: msg.force } : undefined);
    toast('Announcement sent', 'success');
    setMsg({ text: '', target: '', force: false });
  };

  const sel = zones.find((z) => z.key === zone);

  return (
    <div>
      <PageHeader title="Live overview" sub="Where everyone is right now – updates in real time.">
        <Button variant="outline" onClick={pingIdle}>
          <BellRing size={15} /> Ping all idle
        </Button>
      </PageHeader>
      <div className="space-y-6 p-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
          {stats.map((s) => (
            <Card key={s.label} className="p-4">
              <div className={cx('text-2xl font-bold', s.color)}>{s.value}</div>
              <div className="text-xs text-neutral-500">{s.label}</div>
            </Card>
          ))}
        </div>

        <div className="grid gap-6 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <div className="border-b px-4 py-3 font-semibold">Venue map – people per zone</div>
            <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
              {zones.map((z) => {
                const active = z.people.filter((p) => p.status === 'active').length;
                return (
                  <button
                    key={z.key}
                    onClick={() => setZone(z.key === zone ? null : z.key)}
                    className={cx('rounded-xl border p-4 text-left transition hover:shadow', zone === z.key ? 'border-brand ring-2 ring-brand/30' : 'border-neutral-200')}
                  >
                    <div className="truncate text-sm font-medium">{z.name}</div>
                    <div className="mt-2 flex items-end justify-between">
                      <span className="text-3xl font-bold">{z.people.length}</span>
                      <span className="text-xs text-neutral-500">
                        <span className="text-emerald-600">{active} active</span> · {z.people.length - active} idle/away
                      </span>
                    </div>
                    <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-neutral-100">
                      <div className="bg-emerald-500" style={{ width: `${z.people.length ? (active / z.people.length) * 100 : 0}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="border-t">
              <div className="px-4 py-2 text-xs font-semibold uppercase text-neutral-400">{sel ? `In ${sel.name}` : 'Everyone online'}</div>
              <div className="max-h-[420px] divide-y overflow-auto">
                {(sel ? sel.people : presence).length === 0 && <Empty>Nobody here right now.</Empty>}
                {(sel ? sel.people : presence).map((p) => (
                  <PersonRow
                    key={p.userId}
                    p={p}
                    onPing={p.role === 'attendee' || p.role === 'exhibitor' ? () => ping(p) : undefined}
                    onKick={p.userId !== me?.id ? () => kick(p) : undefined}
                    extra={!sel ? <span className="hidden max-w-[140px] truncate text-xs text-neutral-400 sm:inline">{zones.find((z) => z.key === p.location)?.name}</span> : null}
                  />
                ))}
              </div>
            </div>
          </Card>

          <div className="space-y-6">
          <ActivityFeed events={events} profiles={profiles} names={new Map<string, string>([...scenes.map((s) => [s.id, s.name] as const), ...booths.map((b) => [b.id, b.name] as const), ...sessions.map((s) => [s.id, s.title] as const), ...media.map((m) => [m.id, m.name] as const)])} />
          <Card className="h-max">
            <div className="flex items-center gap-2 border-b px-4 py-3 font-semibold">
              <Megaphone size={17} /> Announcement / move people
            </div>
            <div className="space-y-3 p-4">
              <Field label="Message">
                <textarea className={inputCls} rows={3} value={msg.text} onChange={(e) => setMsg({ ...msg, text: e.target.value })} placeholder="Keynote starts in 2 minutes – please join the auditorium" />
              </Field>
              <Field label="Bring people to (optional)">
                <select className={inputCls} value={msg.target} onChange={(e) => setMsg({ ...msg, target: e.target.value })}>
                  <option value="">— just show the message —</option>
                  <optgroup label="Zones">
                    {scenes.map((s) => <option key={s.id} value={`scene:::${s.id}`}>{s.name}</option>)}
                  </optgroup>
                  <optgroup label="Live sessions">
                    {sessions.map((s) => <option key={s.id} value={`session:::${s.id}`}>{s.title}</option>)}
                  </optgroup>
                </select>
              </Field>
              {msg.target && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={msg.force} onChange={(e) => setMsg({ ...msg, force: e.target.checked })} />
                  Move everyone automatically (otherwise they get a “Join now” button)
                </label>
              )}
              <Button className="w-full" onClick={sendAnnouncement} disabled={!msg.text.trim()}>
                Send to everyone
              </Button>
            </div>
          </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

function ActivityFeed({ events, profiles, names }: { events: ActivityEvent[]; profiles: Profile[]; names: Map<string, string> }) {
  const who = new Map(profiles.map((p) => [p.id, p.name]));
  const list = [...events].filter((e) => e.type !== 'scene_leave' && e.type !== 'chat').sort((a, b) => b.at.localeCompare(a.at)).slice(0, 14);
  return (
    <Card>
      <div className="flex items-center gap-2 border-b px-4 py-3 font-semibold">
        <span className="relative flex h-2.5 w-2.5"><span className="absolute h-full w-full animate-ping rounded-full bg-emerald-400" /><span className="relative h-2.5 w-2.5 rounded-full bg-emerald-500" /></span>
        Live activity
      </div>
      {!list.length ? <Empty>Activity appears here as people move around.</Empty> : (
        <ul className="max-h-80 divide-y overflow-auto">
          {list.map((e) => (
            <li key={e.id} className="flex items-start gap-2 px-4 py-2 text-sm">
              <Avatar name={who.get(e.userId) ?? '?'} id={e.userId} size={24} />
              <div className="min-w-0 flex-1">
                <b className="font-medium">{who.get(e.userId) ?? 'Someone'}</b> <span className="text-neutral-600">{describe(e, names).replace(/^./, (c) => c.toLowerCase())}</span>
                <div className="text-[11px] text-neutral-400">{fmtTime(e.at)}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
