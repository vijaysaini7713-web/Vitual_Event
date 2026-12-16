import { useCallback, useEffect, useRef, useState } from 'react';
import type { AttentionSettings } from './types';
import { beep } from './speech';

export type AttentionPhase = 'active' | 'ping' | 'away';

/**
 * "Are you still with us?" checks.
 * idle (no mouse/keyboard/touch for a random 4–7 min) → ping 1 → ping 2 → … → Away (or logout in strict mode).
 */
export function useAttention(opts: {
  enabled: boolean;
  settings: AttentionSettings;
  strict: boolean;
  onPing?: (level: number) => void;
  onAnswered?: (level: number) => void;
  onAway?: () => void;
  onLogout?: () => void;
}) {
  const { enabled, settings } = opts;
  const [phase, setPhase] = useState<AttentionPhase>('active');
  const [level, setLevel] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const st = useRef({ phase: 'active' as AttentionPhase, level: 0, last: Date.now(), pingAt: 0, threshold: 0 });
  const cbs = useRef(opts);
  cbs.current = opts;

  const newThreshold = useCallback(() => {
    const min = Math.max(0.1, settings.idleMinMinutes);
    const max = Math.max(min, settings.idleMaxMinutes);
    st.current.threshold = (min + Math.random() * (max - min)) * 60_000;
  }, [settings.idleMinMinutes, settings.idleMaxMinutes]);

  useEffect(() => {
    newThreshold();
  }, [newThreshold]);

  const sendPing = useCallback((lvl: number) => {
    st.current = { ...st.current, phase: 'ping', level: lvl, pingAt: Date.now() };
    setPhase('ping');
    setLevel(lvl);
    cbs.current.onPing?.(lvl);
    if (lvl >= 2 || document.hidden) beep();
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
      const n = new Notification('Are you still listening?', { body: 'Click to confirm you are attending the event.', requireInteraction: true });
      n.onclick = () => {
        window.focus();
        n.close();
      };
    }
  }, []);

  const answer = useCallback(() => {
    const lvl = st.current.level;
    st.current = { ...st.current, phase: 'active', level: 0, last: Date.now() };
    newThreshold();
    setPhase('active');
    setLevel(0);
    cbs.current.onAnswered?.(lvl);
  }, [newThreshold]);

  const forcePing = useCallback(() => sendPing(1), [sendPing]);

  useEffect(() => {
    if (!enabled) return;
    let lastMove = 0;
    const mark = (e: Event) => {
      if (e.type === 'mousemove') {
        const n = Date.now();
        if (n - lastMove < 1000) return;
        lastMove = n;
      }
      if (st.current.phase === 'active') st.current.last = Date.now();
    };
    const evs = ['mousemove', 'keydown', 'pointerdown', 'wheel', 'touchstart'];
    evs.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    if ('Notification' in window && Notification.permission === 'default') {
      const ask = () => {
        Notification.requestPermission().catch(() => {});
        window.removeEventListener('pointerdown', ask);
      };
      window.addEventListener('pointerdown', ask);
    }
    const t = setInterval(() => {
      const s = st.current;
      const now = Date.now();
      if (s.phase === 'active' && now - s.last > s.threshold) sendPing(1);
      else if (s.phase === 'ping') {
        const left = Math.ceil((settings.responseSeconds * 1000 - (now - s.pingAt)) / 1000);
        setSecondsLeft(Math.max(0, left));
        if (left <= 0) {
          if (s.level < settings.maxPings) sendPing(s.level + 1);
          else if (cbs.current.strict) {
            st.current.phase = 'away';
            setPhase('away');
            cbs.current.onLogout?.();
          } else {
            st.current.phase = 'away';
            setPhase('away');
            cbs.current.onAway?.();
          }
        }
      }
    }, 1000);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, mark));
      clearInterval(t);
    };
  }, [enabled, settings.responseSeconds, settings.maxPings, sendPing]);

  return { phase, level, secondsLeft, answer, forcePing };
}
