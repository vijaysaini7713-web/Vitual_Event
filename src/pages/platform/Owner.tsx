import { Ban, CalendarDays, CheckCircle2, ExternalLink, Trash2, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { eventLink } from '../../lib/eventScope';
import { platform, type Account as Acc, type OwnerRow } from '../../lib/platform';
import { Badge, Button, cx, toast } from '../../components/ui';
import { PlatformHeader } from './Account';

/** Platform owner console: every organiser and every event on the platform. */
export default function Owner() {
  const [acc, setAcc] = useState<Acc | null>(null);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [rows, setRows] = useState<OwnerRow[]>([]);
  const [accounts, setAccounts] = useState<Acc[]>([]);
  const [tab, setTab] = useState<'events' | 'organisers'>('events');
  const [q, setQ] = useState('');
  const load = () => {
    platform.ownerStats().then(setRows).catch((e) => toast((e as Error).message, 'error'));
    platform.accounts().then(setAccounts).catch(() => undefined);
  };
  useEffect(() => {
    platform.account().then(setAcc);
    platform.isPlatformAdmin().then((ok) => {
      setAllowed(ok);
      if (ok) load();
    });
  }, []);
  const shown = useMemo(() => rows.filter((r) => `${r.name} ${r.event_id} ${r.owner_email}`.toLowerCase().includes(q.toLowerCase())), [rows, q]);
  const live = rows.filter((r) => r.status === 'live' && !r.suspended).length;
  const people = rows.reduce((a, r) => a + r.people, 0);

  if (allowed === false) return <div className="p-10 text-center text-neutral-500">Only the platform owner can open this page.</div>;

  return (
    <div className="min-h-full bg-neutral-50">
      <PlatformHeader acc={acc} owner />
      <main className="mx-auto max-w-7xl space-y-5 px-5 py-8 sm:px-8">
        <h1 className="font-display text-3xl">Platform owner</h1>
        <div className="grid gap-3 sm:grid-cols-4">
          {[
            ['Organisers', accounts.length, Users],
            ['Events', rows.length, CalendarDays],
            ['Published now', live, CheckCircle2],
            ['People in events', people, Users],
          ].map(([label, n, Icon]) => {
            const I = Icon as typeof Users;
            return (
              <div key={label as string} className="flex items-center gap-3 rounded-2xl border bg-white p-4">
                <I className="text-brand" />
                <div><div className="text-2xl font-semibold">{n as number}</div><div className="text-xs text-neutral-500">{label as string}</div></div>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['events', 'organisers'] as const).map((t) => (
            <button key={t} className={cx('rounded-full px-4 py-1.5 text-sm capitalize', tab === t ? 'bg-neutral-900 text-white' : 'bg-white')} onClick={() => setTab(t)}>{t}</button>
          ))}
          <input className="ml-auto w-64 rounded-lg border px-3 py-1.5 text-sm" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {tab === 'events' ? (
          <div className="overflow-x-auto rounded-2xl border bg-white">
            <table className="w-full text-sm">
              <thead className="bg-neutral-50 text-left text-xs uppercase text-neutral-500">
                <tr><th className="p-3">Event</th><th className="p-3">Organiser</th><th className="p-3">Status</th><th className="p-3">People</th><th className="p-3">Booths</th><th className="p-3">Sessions</th><th className="p-3">Created</th><th className="p-3" /></tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.event_id} className="border-t">
                    <td className="p-3"><div className="font-medium">{r.name}</div><div className="text-xs text-neutral-500">/e/{r.event_id}</div></td>
                    <td className="p-3">{r.owner_email ?? '—'}</td>
                    <td className="p-3">{r.suspended ? <Badge color="red">Suspended</Badge> : <Badge color={r.status === 'live' ? 'green' : 'yellow'}>{r.status === 'live' ? 'Published' : r.status}</Badge>}</td>
                    <td className="p-3">{r.people}</td>
                    <td className="p-3">{r.booths}</td>
                    <td className="p-3">{r.sessions}</td>
                    <td className="p-3 text-xs text-neutral-500">{new Date(r.created_at).toLocaleDateString()}</td>
                    <td className="p-3">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="outline" onClick={() => window.open(eventLink(r.event_id), '_blank')} aria-label="Open"><ExternalLink size={13} /></Button>
                        <Button size="sm" variant="outline" onClick={async () => { await platform.setSuspended(r.event_id, !r.suspended); toast(r.suspended ? 'Event restored' : 'Event suspended', 'success'); load(); }}>
                          <Ban size={13} /> {r.suspended ? 'Restore' : 'Suspend'}
                        </Button>
                        <Button size="sm" variant="outline" className="text-red-600" aria-label="Delete" onClick={async () => {
                          if (!confirm(`Delete “${r.name}” and everything in it? This cannot be undone.`)) return;
                          await platform.deleteEvent(r.event_id); toast('Deleted', 'success'); load();
                        }}><Trash2 size={13} /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!shown.length && <tr><td colSpan={8} className="p-8 text-center text-neutral-500">No events yet.</td></tr>}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border bg-white">
            <table className="w-full text-sm">
              <thead className="bg-neutral-50 text-left text-xs uppercase text-neutral-500"><tr><th className="p-3">Name</th><th className="p-3">Email</th><th className="p-3">Company</th><th className="p-3">Phone</th><th className="p-3">Plan</th><th className="p-3">Events</th><th className="p-3">Joined</th></tr></thead>
              <tbody>
                {accounts.filter((a) => `${a.name} ${a.email} ${a.company}`.toLowerCase().includes(q.toLowerCase())).map((a) => (
                  <tr key={a.id} className="border-t">
                    <td className="p-3 font-medium">{a.name ?? '—'}</td><td className="p-3">{a.email}</td><td className="p-3">{a.company ?? '—'}</td><td className="p-3">{a.phone ?? '—'}</td>
                    <td className="p-3"><Badge color="blue">{a.plan}</Badge></td>
                    <td className="p-3">{rows.filter((r) => r.owner_email === a.email).length}</td>
                    <td className="p-3 text-xs text-neutral-500">{new Date(a.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
