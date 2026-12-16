import { Check, Download, Route, Upload, UserPlus, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { backend } from '../../lib/backend';
import { useApp, useCollection, usePresence } from '../../lib/hooks';
import type { ActivityEvent, Profile, Role } from '../../lib/types';
import { downloadCsv, fmtDuration, fmtTime, nowIso, parseCsv } from '../../lib/util';
import { Avatar, Badge, Button, cx, Drawer, Empty, Field, inputCls, Modal, toast } from '../../components/ui';
import { PageHeader } from './AdminApp';

const ROLES: Role[] = ['attendee', 'speaker', 'exhibitor', 'moderator', 'superadmin'];

export const describe = (e: ActivityEvent, names: Map<string, string>) => {
  const n = (id?: string) => (id ? names.get(id) ?? id : '');
  switch (e.type) {
    case 'scene_enter': return `Entered ${n(e.sceneId)}`;
    case 'scene_leave': return `Left ${n(e.sceneId)} after ${fmtDuration(Number(e.meta?.seconds ?? 0))}`;
    case 'open_booth': return `Visited booth ${n(e.targetId)}`;
    case 'open_media': return `Opened ${n(e.targetId)}`;
    case 'lead_submit': return `Sent enquiry to ${n(e.targetId)}`;
    case 'stage_join': return `Joined session ${n(e.targetId)}`;
    case 'stage_leave': return `Left session ${n(e.targetId)}`;
    case 'ping_sent': return `Attendance ping #${e.meta?.level}`;
    case 'ping_answered': return `Answered ping ✓`;
    case 'went_away': return 'No response → marked Away';
    case 'auto_logout': return 'No response → logged out';
    case 'quiz_submit': return `Completed a quiz (score ${e.meta?.score ?? 0})`;
    case 'feedback_submit': return 'Gave feedback';
    case 'poster_vote': return `Voted for e-poster ${n(e.targetId)}`;
    case 'connect': return 'Exchanged a business card';
    case 'meeting_request': return `Requested a meeting with ${n(e.targetId)}`;
    case 'table_join': return `Sat at networking table ${e.targetId}`;
    case 'hand_raise': return 'Raised hand in a session';
    case 'question': return 'Asked a question';
    case 'poll_vote': return 'Voted in a poll';
    case 'login': return 'Logged in';
    case 'logout': return 'Logged out';
    default: return e.type.replace('_', ' ');
  }
};

export function Journey({ user, onClose }: { user: Profile; onClose: () => void }) {
  const [events] = useCollection('events');
  const [att] = useCollection('attendance');
  const [scenes] = useCollection('scenes');
  const [booths] = useCollection('booths');
  const [sessions] = useCollection('sessions');
  const [media] = useCollection('media');
  const names = useMemo(() => new Map<string, string>([...scenes.map((s) => [s.id, s.name] as const), ...booths.map((b) => [b.id, b.name] as const), ...sessions.map((s) => [s.id, s.title] as const), ...media.map((m) => [m.id, m.name] as const)]), [scenes, booths, sessions, media]);
  const mine = events.filter((e) => e.userId === user.id).sort((a, b) => b.at.localeCompare(a.at));
  const dwell = new Map<string, number>();
  mine.filter((e) => e.type === 'scene_leave').forEach((e) => dwell.set(e.sceneId!, (dwell.get(e.sceneId!) ?? 0) + Number(e.meta?.seconds ?? 0)));
  return (
    <Drawer open onClose={onClose} title={`Journey – ${user.name}`}>
      <div className="space-y-4 p-4">
        <div className="text-sm text-neutral-500">{user.email} · {user.company} · {user.city}</div>
        {!!dwell.size && (
          <div>
            <div className="mb-1 text-xs font-semibold uppercase text-neutral-400">Time per zone</div>
            {[...dwell.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => (
              <div key={k} className="flex justify-between text-sm"><span>{names.get(k) ?? k}</span><span className="font-medium">{fmtDuration(v)}</span></div>
            ))}
          </div>
        )}
        {att.filter((a) => a.userId === user.id).map((a) => (
          <div key={a.id} className="rounded-lg bg-neutral-50 p-3 text-sm">
            <div className="font-medium">{names.get(a.sessionId)}</div>
            <div className="text-xs text-neutral-500">Active {fmtDuration(a.activeSeconds)} · Away {fmtDuration(a.awaySeconds)} · Pings answered {a.pingsAnswered}/{a.pingsSent}</div>
          </div>
        ))}
        <div>
          <div className="mb-1 text-xs font-semibold uppercase text-neutral-400">Timeline</div>
          {!mine.length && <Empty>No activity yet.</Empty>}
          <ol className="space-y-2 border-l-2 border-neutral-200 pl-4">
            {mine.slice(0, 300).map((e) => (
              <li key={e.id} className="relative text-sm">
                <span className={cx('absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full', e.type.startsWith('ping') || e.type === 'went_away' || e.type === 'auto_logout' ? 'bg-amber-400' : 'bg-brand')} />
                {describe(e, names)}
                <div className="text-xs text-neutral-400">{fmtTime(e.at)}</div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Drawer>
  );
}

export default function UsersPage() {
  const { me } = useApp();
  const [profiles] = useCollection('profiles');
  const [booths] = useCollection('booths');
  const [invites] = useCollection('invites', me?.role === 'superadmin');
  const presence = usePresence();
  const [scenes] = useCollection('scenes');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'' | Profile['status']>('');
  const [journey, setJourney] = useState<Profile | null>(null);
  const [invite, setInvite] = useState(false);
  const [inv, setInv] = useState({ name: '', email: '', role: 'attendee' as Role, boothId: '' });
  const fileRef = useRef<HTMLInputElement>(null);
  const admin = me?.role === 'superadmin';
  const online = new Map(presence.map((p) => [p.userId, p]));
  const sceneName = (loc: string) => (loc.startsWith('stage:') ? 'Live session' : scenes.find((s) => s.id === loc)?.name ?? loc);

  const list = profiles
    .filter((p) => (!status || p.status === status) && `${p.name} ${p.email} ${p.company ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || a.name.localeCompare(b.name));

  const access = async (p: Profile, patch: Parameters<typeof backend.setUserAccess>[1]) => {
    try {
      await backend.setUserAccess(p.id, patch);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  const importCsv = async (file: File) => {
    const rows = parseCsv(await file.text());
    let n = 0;
    for (const r of rows) {
      const email = (r.email ?? '').toLowerCase();
      if (!email.includes('@')) continue;
      const role = (ROLES.includes(r.role as Role) ? r.role : 'attendee') as Role;
      const booth = booths.find((b) => b.id === r.booth || b.name.toLowerCase() === (r.booth ?? '').toLowerCase());
      await backend.put('invites', { id: email, name: r.name, role, boothId: booth?.id, createdAt: nowIso() });
      const existing = profiles.find((p) => p.email.toLowerCase() === email);
      if (existing) await access(existing, { status: 'approved', role, ...(booth ? { boothId: booth.id } : {}) });
      n++;
    }
    toast(`${n} guests added. They can now enter with their email.`, 'success');
  };

  return (
    <div>
      <PageHeader title="Users & access" sub="Only emails on this guest list can enter the event. Block, change roles and track people here.">
        {admin && (
          <>
            <Button variant="outline" onClick={() => setInvite(true)}><UserPlus size={15} /> Add guest</Button>
            <Button variant="outline" onClick={() => fileRef.current?.click()}><Upload size={15} /> Import CSV</Button>
            <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files?.[0] && importCsv(e.target.files[0])} />
          </>
        )}
        <Button variant="outline" onClick={() => downloadCsv('users.csv', profiles.map(({ id, ...p }) => ({ ...p, online: online.has(id) ? 'yes' : 'no' })))}><Download size={15} /> Export</Button>
      </PageHeader>
      <div className="space-y-3 p-6">
        <div className="flex flex-wrap gap-2">
          <input className={cx(inputCls, 'max-w-xs')} placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
          {(['', 'pending', 'approved', 'blocked'] as const).map((s) => (
            <Button key={s} size="sm" variant={status === s ? 'primary' : 'outline'} onClick={() => setStatus(s)}>
              {s || 'All'} ({s ? profiles.filter((p) => p.status === s).length : profiles.length})
            </Button>
          ))}
          {profiles.some((p) => p.status === 'pending') && (
            <Button size="sm" variant="success" onClick={() => profiles.filter((p) => p.status === 'pending').forEach((p) => access(p, { status: 'approved' }))}>
              Approve all pending
            </Button>
          )}
        </div>
        <div className="overflow-x-auto rounded-2xl border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-left text-xs uppercase text-neutral-500">
              <tr>
                <th className="px-4 py-2">Person</th>
                <th className="px-4 py-2">Now</th>
                <th className="px-4 py-2">Role</th>
                <th className="px-4 py-2">Access</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {list.map((p) => {
                const o = online.get(p.id);
                return (
                  <tr key={p.id} className={cx(p.status === 'blocked' && 'bg-red-50/50')}>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <Avatar name={p.name} id={p.id} size={30} />
                        <div className="min-w-0">
                          <div className="font-medium">{p.name}</div>
                          <div className="truncate text-xs text-neutral-400">{p.email} {p.company && `· ${p.company}`}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2 text-xs">
                      {o ? (
                        <span className="flex items-center gap-1.5">
                          <i className={cx('h-2 w-2 rounded-full', o.status === 'active' ? 'bg-emerald-500' : o.status === 'idle' ? 'bg-amber-400' : 'bg-neutral-400')} />
                          {sceneName(o.location)}
                        </span>
                      ) : (
                        <span className="text-neutral-300">offline</span>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      {admin && p.id !== me?.id ? (
                        <div className="flex gap-1">
                          <select className="rounded border px-1.5 py-1 text-xs" value={p.role} onChange={(e) => access(p, { role: e.target.value as Role })}>
                            {ROLES.map((r) => <option key={r}>{r}</option>)}
                          </select>
                          {p.role === 'exhibitor' && (
                            <select className="max-w-[140px] rounded border px-1.5 py-1 text-xs" value={p.boothId ?? ''} onChange={(e) => access(p, { boothId: e.target.value || null })}>
                              <option value="">— booth —</option>
                              {booths.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                            </select>
                          )}
                        </div>
                      ) : (
                        <Badge color="purple">{p.role}</Badge>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-1">
                        <Badge color={p.status === 'approved' ? 'green' : p.status === 'pending' ? 'yellow' : 'red'}>{p.status}</Badge>
                        {p.id !== me?.id && p.status !== 'approved' && (
                          <button title="Approve / unblock" className="rounded p-1 text-emerald-600 hover:bg-emerald-50" onClick={() => access(p, { status: 'approved' })}><Check size={16} /></button>
                        )}
                        {p.id !== me?.id && p.status !== 'blocked' && (
                          <button title="Block" className="rounded p-1 text-red-600 hover:bg-red-50" onClick={() => confirm(`Block ${p.name}? They will be removed immediately.`) && access(p, { status: 'blocked' })}><X size={16} /></button>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2 text-right">
                      <Button size="sm" variant="ghost" onClick={() => setJourney(p)}><Route size={14} /> Journey</Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!list.length && <Empty>No users found.</Empty>}
        </div>
        {admin && invites.length > 0 && (
          <div className="text-xs text-neutral-500">
            On the guest list, not entered yet: {invites.filter((i) => !profiles.some((p) => p.email.toLowerCase() === i.id)).map((i) => `${i.id} (${i.role})`).join(', ') || 'none'}
          </div>
        )}
      </div>
      {journey && <Journey user={journey} onClose={() => setJourney(null)} />}
      <Modal open={invite} onClose={() => setInvite(false)} title="Add to guest list">
        <div className="space-y-3 p-5">
          <p className="text-xs text-neutral-500">This email can now enter the event with the role below. Attendees go straight in; team roles confirm a code sent to their email. CSV import columns: <code>name,email,role,booth</code>.</p>
          <Field label="Name"><input className={inputCls} value={inv.name} onChange={(e) => setInv({ ...inv, name: e.target.value })} /></Field>
          <Field label="Email"><input className={inputCls} value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} /></Field>
          <Field label="Role">
            <select className={inputCls} value={inv.role} onChange={(e) => setInv({ ...inv, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
          </Field>
          {inv.role === 'exhibitor' && (
            <Field label="Booth">
              <select className={inputCls} value={inv.boothId} onChange={(e) => setInv({ ...inv, boothId: e.target.value })}>
                <option value="">—</option>
                {booths.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
          )}
          <Button
            className="w-full"
            onClick={async () => {
              const email = inv.email.trim().toLowerCase();
              if (!email.includes('@')) return toast('Enter a valid email', 'error');
              await backend.put('invites', { id: email, name: inv.name, role: inv.role, boothId: inv.boothId || undefined, createdAt: nowIso() });
              toast('Added to the guest list', 'success');
              setInv({ name: '', email: '', role: 'attendee', boothId: '' });
              setInvite(false);
            }}
          >
            Save
          </Button>
        </div>
      </Modal>
    </div>
  );
}
