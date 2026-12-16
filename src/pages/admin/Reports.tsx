import { Download } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { backend } from '../../lib/backend';
import type { LeaderRow } from '../../lib/backend/types';
import { useApp, useCollection } from '../../lib/hooks';
import { downloadCsv, fmtDuration, fmtTime } from '../../lib/util';
import { Badge, Button, Empty, inputCls } from '../../components/ui';
import { attendancePercent, sessionLengthSeconds } from '../attendee/Certificate';
import { Card, PageHeader } from './AdminApp';

function Bar({ label, value, max, right }: { label: string; value: number; max: number; right: string }) {
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span className="truncate">{label}</span>
        <span className="text-neutral-500">{right}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-neutral-100">
        <div className="h-full rounded-full bg-brand" style={{ width: `${max ? (value / max) * 100 : 0}%` }} />
      </div>
    </div>
  );
}

export default function ReportsPage() {
  const { settings } = useApp();
  const [events] = useCollection('events');
  const [attendance] = useCollection('attendance');
  const [sessions] = useCollection('sessions');
  const [scenes] = useCollection('scenes');
  const [booths] = useCollection('booths');
  const [leads] = useCollection('leads');
  const [sid, setSid] = useState('');
  const [board, setBoard] = useState<LeaderRow[]>([]);
  useEffect(() => {
    backend.leaderboard().then(setBoard).catch(() => {});
  }, [events.length]);

  const session = sessions.find((s) => s.id === (sid || sessions[0]?.id));
  const rows = useMemo(() => {
    if (!session) return [];
    return attendance
      .filter((a) => a.sessionId === session.id)
      .map((a) => ({ ...a, pct: attendancePercent(a, session) }))
      .sort((a, b) => b.activeSeconds - a.activeSeconds);
  }, [attendance, session]);

  const zones = useMemo(() => {
    return scenes.map((s) => {
      const enters = events.filter((e) => e.type === 'scene_enter' && e.sceneId === s.id);
      const leaves = events.filter((e) => e.type === 'scene_leave' && e.sceneId === s.id);
      const total = leaves.reduce((a, e) => a + Number(e.meta?.seconds ?? 0), 0);
      const visitors = new Set(enters.map((e) => e.userId)).size;
      return { name: s.name, visitors, visits: enters.length, total, avg: leaves.length ? total / leaves.length : 0 };
    }).sort((a, b) => b.visitors - a.visitors);
  }, [scenes, events]);

  const boothStats = useMemo(
    () =>
      booths.map((b) => {
        const v = events.filter((e) => e.type === 'open_booth' && e.targetId === b.id);
        const ids = new Set([...b.brochureIds, ...b.videoIds]);
        return {
          name: b.name,
          visitors: new Set(v.map((e) => e.userId)).size,
          visits: v.length,
          downloads: events.filter((e) => e.type === 'open_media' && e.targetId && ids.has(e.targetId)).length,
          leads: leads.filter((l) => l.boothId === b.id).length,
        };
      }).sort((a, b) => b.visitors - a.visitors),
    [booths, events, leads],
  );

  const pings = events.filter((e) => e.type === 'ping_sent').length;
  const answered = events.filter((e) => e.type === 'ping_answered').length;
  const away = events.filter((e) => e.type === 'went_away').length;
  const outs = events.filter((e) => e.type === 'auto_logout').length;
  const maxZone = Math.max(1, ...zones.map((z) => z.visitors));
  const maxBooth = Math.max(1, ...boothStats.map((b) => b.visitors));

  return (
    <div>
      <PageHeader title="Reports & tracking" sub="Attendance, zone dwell time, booth performance and engagement.">
        <Button variant="outline" onClick={() => downloadCsv('activity-log.csv', events.map((e) => ({ ...e, meta: e.meta ? JSON.stringify(e.meta) : '' })))}>
          <Download size={15} /> Full activity log
        </Button>
      </PageHeader>
      <div className="grid gap-6 p-6 xl:grid-cols-2">
        <Card className="xl:col-span-2">
          <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
            <div className="flex-1 font-semibold">Session attendance</div>
            <select className={inputCls + ' w-72'} value={session?.id ?? ''} onChange={(e) => setSid(e.target.value)}>
              {sessions.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                downloadCsv(`attendance-${session?.title ?? ''}.csv`, rows.map((r) => ({
                  name: r.name, joined: r.firstJoin, lastSeen: r.lastSeen, activeMinutes: Math.round(r.activeSeconds / 60), awayMinutes: Math.round(r.awaySeconds / 60),
                  attendancePercent: r.pct, pingsSent: r.pingsSent, pingsAnswered: r.pingsAnswered, certificate: r.pct >= (settings?.certificate.minPercent ?? 0) ? 'yes' : 'no',
                })))
              }
            >
              <Download size={14} /> CSV
            </Button>
          </div>
          {session && (
            <div className="px-4 pt-3 text-xs text-neutral-500">
              Session length {fmtDuration(sessionLengthSeconds(session))} {session.startsAt && `· started ${fmtTime(session.startsAt)}`} · certificate at ≥ {settings?.certificate.minPercent}% active time
            </div>
          )}
          <div className="overflow-x-auto p-2">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-neutral-500">
                <tr>{['Name', 'Active', 'Away', 'Attendance', 'Pings answered', 'Certificate'].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2 font-medium">{r.name}</td>
                    <td className="px-3 py-2">{fmtDuration(r.activeSeconds)}</td>
                    <td className="px-3 py-2">{fmtDuration(r.awaySeconds)}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-neutral-100"><div className="h-full bg-emerald-500" style={{ width: `${r.pct}%` }} /></div>
                        {r.pct}%
                      </div>
                    </td>
                    <td className="px-3 py-2">{r.pingsAnswered}/{r.pingsSent}</td>
                    <td className="px-3 py-2">{r.pct >= (settings?.certificate.minPercent ?? 0) ? <Badge color="green">eligible</Badge> : <Badge>no</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <Empty>No attendance recorded for this session yet.</Empty>}
          </div>
        </Card>

        <Card className="p-4">
          <div className="mb-3 font-semibold">Zones – unique visitors & avg time</div>
          <div className="space-y-3">
            {zones.map((z) => <Bar key={z.name} label={z.name} value={z.visitors} max={maxZone} right={`${z.visitors} people · avg ${fmtDuration(z.avg)}`} />)}
          </div>
        </Card>

        <Card className="p-4">
          <div className="mb-3 font-semibold">Booths – visitors, downloads, leads</div>
          <div className="space-y-3">
            {boothStats.map((b) => <Bar key={b.name} label={b.name} value={b.visitors} max={maxBooth} right={`${b.visitors} visitors · ${b.downloads} opens · ${b.leads} leads`} />)}
          </div>
        </Card>

        <Card className="p-4">
          <div className="mb-3 font-semibold">Attention checks</div>
          <div className="grid grid-cols-2 gap-3 text-center">
            {[
              ['Pings sent', pings],
              ['Answered', `${answered} (${pings ? Math.round((answered / pings) * 100) : 0}%)`],
              ['Marked away', away],
              ['Auto logouts', outs],
            ].map(([l, v]) => (
              <div key={l as string} className="rounded-xl bg-neutral-50 p-3">
                <div className="text-xl font-bold">{v}</div>
                <div className="text-xs text-neutral-500">{l}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-4">
          <div className="mb-3 font-semibold">Most engaged attendees (leaderboard)</div>
          {!board.length ? <Empty>No points yet.</Empty> : (
            <ol className="space-y-1 text-sm">
              {board.slice(0, 10).map((r, i) => (
                <li key={r.userId} className="flex justify-between"><span>{i + 1}. {r.name} <span className="text-neutral-400">{r.company}</span></span><b>{r.points}</b></li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}
