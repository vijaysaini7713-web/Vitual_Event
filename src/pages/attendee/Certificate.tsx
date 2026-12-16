import { Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { backend } from '../../lib/backend';
import { useApp, useResolvedUrl } from '../../lib/hooks';
import type { Attendance, Session } from '../../lib/types';
import { Button } from '../../components/ui';

export function sessionLengthSeconds(s: Session) {
  if (!s.startsAt || s.status === 'scheduled') return 0;
  const end = s.endsAt ? new Date(s.endsAt).getTime() : Date.now();
  return Math.max(0, (end - new Date(s.startsAt).getTime()) / 1000);
}
export function attendancePercent(a: Attendance | null | undefined, s: Session) {
  if (!a) return 0;
  const len = sessionLengthSeconds(s) || a.activeSeconds + a.awaySeconds;
  return len ? Math.min(100, Math.round((a.activeSeconds / len) * 100)) : 0;
}

export default function Certificate() {
  const { me, settings } = useApp();
  const { sessionId } = useParams();
  const nav = useNavigate();
  const [session, setSession] = useState<Session | null>(null);
  const [att, setAtt] = useState<Attendance | null>(null);
  const [loaded, setLoaded] = useState(false);
  const logo = useResolvedUrl(settings?.logoUrl);

  useEffect(() => {
    if (!sessionId || !me) return;
    Promise.all([backend.get('sessions', sessionId), backend.get('attendance', `${sessionId}_${me.id}`)]).then(([s, a]) => {
      setSession(s);
      setAtt(a);
      setLoaded(true);
    });
  }, [sessionId, me?.id]);

  if (!loaded || !session || !settings || !me) return <div className="p-10 text-center text-neutral-500">{loaded ? 'Session not found.' : 'Loading…'}</div>;
  const pct = attendancePercent(att, session);
  const cert = settings.certificate;
  const ok = cert.enabled && pct >= cert.minPercent;
  const body = cert.body
    .replace('{name}', me.name)
    .replace('{session}', session.title)
    .replace('{event}', settings.name)
    .replace('{minutes}', String(Math.round((att?.activeSeconds ?? 0) / 60)));

  return (
    <div className="min-h-full bg-neutral-100 p-6">
      <div className="no-print mx-auto mb-4 flex max-w-4xl justify-between">
        <Button variant="outline" onClick={() => nav('/event')}>← Back to event</Button>
        {ok && <Button onClick={() => window.print()}><Printer size={16} /> Print / Save as PDF</Button>}
      </div>
      {!ok ? (
        <div className="mx-auto max-w-lg rounded-2xl bg-white p-8 text-center shadow">
          <h1 className="text-xl font-semibold">Certificate not available</h1>
          <p className="mt-2 text-sm text-neutral-600">
            {cert.enabled
              ? `You attended ${pct}% of "${session.title}" (active time). A minimum of ${cert.minPercent}% is required.`
              : 'Certificates are not enabled for this event.'}
          </p>
        </div>
      ) : (
        <div className="mx-auto aspect-[1.414] max-w-4xl border-[14px] border-double border-brand bg-white p-12 text-center shadow-xl">
          {logo && <img src={logo} alt="" className="mx-auto mb-4 h-14" />}
          <div className="text-sm uppercase tracking-[0.4em] text-neutral-500">{settings.name}</div>
          <h1 className="mt-6 font-serif text-5xl text-brand">{cert.title}</h1>
          <div className="mt-10 text-sm uppercase tracking-widest text-neutral-500">presented to</div>
          <div className="mt-2 font-serif text-4xl">{me.name}</div>
          <p className="mx-auto mt-8 max-w-2xl text-lg text-neutral-700">{body}</p>
          <div className="mt-12 text-xs text-neutral-400">
            Active attendance {pct}% · Issued {new Date().toLocaleDateString()} · ID {sessionId}-{me.id.slice(-6)}
          </div>
        </div>
      )}
    </div>
  );
}
