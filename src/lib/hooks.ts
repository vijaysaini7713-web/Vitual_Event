import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { backend } from './backend';
import type { CollectionName, Collections, EventSettings, MediaItem, PresenceState, Profile } from './types';

export function useCollection<K extends CollectionName>(col: K, enabled = true) {
  const [items, setItems] = useState<Collections[K][]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    backend
      .list(col)
      .then((l) => alive && setItems(l))
      .catch((e) => console.warn('list', col, e))
      .finally(() => alive && setLoading(false));
    const unsub = backend.subscribe(col, (c) => {
      setItems((prev) => {
        const id = (c.item as { id: string }).id;
        if (c.kind === 'delete') return prev.filter((p) => (p as { id: string }).id !== id);
        const i = prev.findIndex((p) => (p as { id: string }).id === id);
        if (i === -1) return [...prev, c.item];
        const next = prev.slice();
        next[i] = c.item;
        return next;
      });
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [col, enabled]);
  return [items, loading] as const;
}

export function usePresence() {
  const [states, setStates] = useState<PresenceState[]>([]);
  useEffect(() => backend.onPresence(setStates), []);
  return states;
}

export function useResolvedUrl(url?: string) {
  const [out, setOut] = useState(url && !url.startsWith('idb:') ? url : '');
  useEffect(() => {
    if (!url) return setOut('');
    if (!url.startsWith('idb:')) return setOut(url);
    let alive = true;
    backend.resolveUrl(url).then((u) => alive && setOut(u));
    return () => {
      alive = false;
    };
  }, [url]);
  return out;
}

export function useMediaMap() {
  const [media] = useCollection('media');
  return useMemo(() => new Map<string, MediaItem>(media.map((m) => [m.id, m])), [media]);
}

export function useInterval(fn: () => void, ms: number | null) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (ms == null) return;
    const t = setInterval(() => ref.current(), ms);
    return () => clearInterval(t);
  }, [ms]);
}

// ---------- app context ----------
export interface AppCtx {
  me: Profile | null;
  settings: EventSettings | null;
  setMe: (p: Profile | null) => void;
  logout: (reason?: string) => Promise<void>;
}
export const AppContext = createContext<AppCtx>({
  me: null,
  settings: null,
  setMe: () => {},
  logout: async () => {},
});
export const useApp = () => useContext(AppContext);

/** Youtube / Vimeo links → embeddable URL, otherwise null */
export function embedUrl(url: string, opts: { autoplay?: boolean; muted?: boolean; loop?: boolean } = {}) {
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|live\/|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/);
  if (yt) {
    const p = new URLSearchParams({
      autoplay: opts.autoplay ? '1' : '0',
      mute: opts.muted ? '1' : '0',
      playsinline: '1',
      rel: '0',
      modestbranding: '1',
      ...(opts.loop ? { loop: '1', playlist: yt[1] } : {}),
    });
    return `https://www.youtube.com/embed/${yt[1]}?${p}`;
  }
  const vm = url.match(/vimeo\.com\/(\d+)/);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}?autoplay=${opts.autoplay ? 1 : 0}&muted=${opts.muted ? 1 : 0}&loop=${opts.loop ? 1 : 0}`;
  return null;
}
