import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellRing, Coffee } from 'lucide-react';
import { backend } from '../../lib/backend';
import type { PresenceHandle } from '../../lib/backend/types';
import { useAttention } from '../../lib/attention';
import { useApp } from '../../lib/hooks';
import { track } from '../../lib/tracker';
import type { Command } from '../../lib/types';
import { isMobile } from '../../lib/util';
import { Button, toast } from '../../components/ui';

const DEFAULT_ATTENTION = { enabled: false, idleMinMinutes: 5, idleMaxMinutes: 8, responseSeconds: 60, maxPings: 3, strictLogout: false };

/**
 * Everything an attendee page needs while the user is "inside" the event:
 * presence (who is where), attention pings, and organiser commands (goto / ping / kick / notice).
 */
export function useRuntime(opts: { location: string; sessionId?: string; strict?: boolean; onCommand?: (c: Command) => void }) {
  const { me, settings, logout } = useApp();
  const nav = useNavigate();
  const handle = useRef<PresenceHandle | null>(null);
  const mountedAt = useRef(new Date().toISOString());
  const cb = useRef(opts);
  cb.current = opts;
  const att = settings?.attention ?? DEFAULT_ATTENTION;
  const pingable = !!me && (me.role === 'attendee' || me.role === 'exhibitor');

  useEffect(() => {
    if (!me) return;
    const h = backend.joinPresence({
      userId: me.id,
      name: me.name,
      role: me.role,
      company: me.company,
      location: opts.location,
      sessionId: opts.sessionId,
      status: 'active',
      pingLevel: 0,
      hand: false,
      joinedAt: Date.now(),
      updatedAt: Date.now(),
      device: isMobile() ? 'mobile' : 'desktop',
      boothId: me.boothId,
    });
    handle.current = h;
    return () => {
      h.leave();
      handle.current = null;
    };
  }, [me?.id]);

  useEffect(() => {
    handle.current?.update({ location: opts.location, sessionId: opts.sessionId });
  }, [opts.location, opts.sessionId]);

  const attention = useAttention({
    enabled: !!att.enabled && pingable,
    settings: att,
    strict: opts.strict ?? att.strictLogout,
    onPing: (lvl) => {
      handle.current?.update({ status: 'idle', pingLevel: lvl });
      track('ping_sent', { meta: { level: lvl }, sceneId: cb.current.location });
    },
    onAnswered: (lvl) => {
      handle.current?.update({ status: 'active', pingLevel: 0 });
      if (lvl) track('ping_answered', { meta: { level: lvl }, sceneId: cb.current.location });
    },
    onAway: () => {
      handle.current?.update({ status: 'away', hand: false });
      track('went_away', { sceneId: cb.current.location });
    },
    onLogout: () => {
      track('auto_logout', { sceneId: cb.current.location });
      logout('You were logged out because there was no response to the attendance check.');
    },
  });
  const attRef = useRef(attention);
  attRef.current = attention;

  // organiser commands
  useEffect(() => {
    if (!me) return;
    return backend.subscribe('commands', (c) => {
      if (c.kind !== 'upsert') return;
      const cmd = c.item;
      if ((cmd.to !== me.id && cmd.to !== 'all') || cmd.createdAt < mountedAt.current) return;
      if (cmd.to === 'all' && cmd.by === me.id) return; // don't notify the organiser who sent it
      switch (cmd.type) {
        case 'ping':
          if (pingable) attRef.current.forcePing();
          break;
        case 'kick':
          logout('You have been removed from the event by the organiser.');
          break;
        case 'goto': {
          const target = cmd.payload.sessionId ? `/stage/${cmd.payload.sessionId}` : `/event/${cmd.payload.sceneId}`;
          const label = String(cmd.payload.label ?? 'the next session');
          if (cmd.payload.force) {
            toast(`Organiser moved you to ${label}`);
            nav(target);
          } else toast(`Join ${label}`, 'info', { label: 'Join now', onClick: () => nav(target) });
          break;
        }
        case 'notice':
          toast(String(cmd.payload.text ?? ''), 'info', cmd.payload.sceneId || cmd.payload.sessionId
            ? { label: 'Go', onClick: () => nav(cmd.payload.sessionId ? `/stage/${cmd.payload.sessionId}` : `/event/${cmd.payload.sceneId}`) }
            : undefined);
          break;
        default:
          cb.current.onCommand?.(cmd);
      }
    });
  }, [me?.id]);

  return { presence: handle, attention };
}

export function AttentionOverlay({ attention, max }: { attention: ReturnType<typeof useAttention>; max: number }) {
  if (attention.phase === 'active') return null;
  const away = attention.phase === 'away';
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center text-neutral-900 shadow-2xl">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-brand/10 text-brand">
          {away ? <Coffee size={28} /> : <BellRing size={28} className="animate-bounce" />}
        </div>
        {away ? (
          <>
            <h2 className="text-lg font-semibold">You were marked Away</h2>
            <p className="mt-1 text-sm text-neutral-600">We didn’t get a response, so your attendance is paused. Click below to continue.</p>
            <Button className="mt-5 w-full" size="lg" onClick={attention.answer}>
              I’m back
            </Button>
          </>
        ) : (
          <>
            <h2 className="text-lg font-semibold">Are you still listening? 👋</h2>
            <p className="mt-1 text-sm text-neutral-600">
              Attendance check {attention.level} of {max}. Please confirm within <b>{attention.secondsLeft}s</b>.
            </p>
            <Button className="mt-5 w-full" size="lg" onClick={attention.answer} autoFocus>
              Yes, I’m here
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
