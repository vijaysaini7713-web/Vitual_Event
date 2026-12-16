/**
 * DEMO backend: everything lives in this browser (localStorage + IndexedDB).
 * Tabs talk to each other with BroadcastChannel, so you can open the admin in one tab
 * and several attendees in other tabs to see presence, raise-hand, pings etc. live.
 */
import { get as idbGet, set as idbSet } from 'idb-keyval';
import type { Backend, LeaderRow, PresenceHandle, SignUpInput } from './types';
import type { Change, CollectionName, Collections, LiveMessage, PresenceState, Profile } from '../types';
import { computeLeaderboard, nowIso, uid } from '../util';
import { boothTemplateScene, previousPosters, seedDemo, SEED_VERSION } from '../seed';

type Store = Record<string, Record<string, unknown>>;
const KEY = (c: string) => `ve:${c}`;
const PW_KEY = 've:pw';
const TAB_USER = 've:uid';

const dataBus = new BroadcastChannel('ve-data');
const presenceBus = new BroadcastChannel('ve-presence');
const liveBus = new BroadcastChannel('ve-live');

const cache: Store = {};
const subs = new Map<string, Set<(c: Change<any>) => void>>();

function load(col: string) {
  if (!cache[col]) {
    try {
      cache[col] = JSON.parse(localStorage.getItem(KEY(col)) || '{}');
    } catch {
      cache[col] = {};
    }
  }
  return cache[col];
}
function persist(col: string) {
  try {
    localStorage.setItem(KEY(col), JSON.stringify(cache[col] ?? {}));
  } catch (e) {
    console.warn('localStorage full?', e);
  }
}
function emit(col: string, change: Change<any>) {
  subs.get(col)?.forEach((cb) => cb(change));
}
dataBus.onmessage = (ev) => {
  const { col, change } = ev.data as { col: string; change: Change<any> };
  const store = load(col);
  if (change.kind === 'delete') delete store[change.item.id];
  else store[change.item.id] = change.item;
  emit(col, change);
};

// ---------- presence ----------
const others = new Map<string, { state: PresenceState; heard: number }>();
const presenceSubs = new Set<(s: PresenceState[]) => void>();
let mine: PresenceState | null = null;
function presenceList() {
  const now = Date.now();
  for (const [k, v] of others) if (now - v.heard > 9000) others.delete(k);
  const list = [...others.values()].map((v) => v.state);
  if (mine) list.push(mine);
  return list;
}
function notifyPresence() {
  const l = presenceList();
  presenceSubs.forEach((cb) => cb(l));
}
presenceBus.onmessage = (ev) => {
  const m = ev.data as { type: 'state' | 'bye' | 'hello'; state?: PresenceState; userId?: string };
  if (m.type === 'state' && m.state) {
    if (mine && m.state.userId === mine.userId) return;
    others.set(m.state.userId, { state: m.state, heard: Date.now() });
  } else if (m.type === 'bye' && m.userId) others.delete(m.userId);
  else if (m.type === 'hello' && mine) presenceBus.postMessage({ type: 'state', state: mine });
  notifyPresence();
};
setInterval(() => {
  if (mine) presenceBus.postMessage({ type: 'state', state: { ...mine, updatedAt: Date.now() } });
  notifyPresence();
}, 3000);
window.addEventListener('beforeunload', () => {
  if (mine) presenceBus.postMessage({ type: 'bye', userId: mine.userId });
});

const objectUrls = new Map<string, string>();

// Only the built-in personas may bypass passwords.
const isDemoAccount = (id: string) => /^u_(admin|mod|speaker2?|exhibitor|a[1-4])$/.test(id);

function ensureSeed() {
  if (localStorage.getItem('ve:seedVersion') !== String(SEED_VERSION)) {
    // new demo content version – start fresh so everyone sees the new venue
    Object.keys(localStorage).filter((k) => k.startsWith('ve:')).forEach((k) => localStorage.removeItem(k));
    Object.keys(cache).forEach((k) => delete cache[k]);
    sessionStorage.removeItem(TAB_USER);
    localStorage.setItem('ve:seedVersion', String(SEED_VERSION));
  }
  if (!localStorage.getItem(KEY('settings'))) {
    const put = (col: string, item: { id: string }) => {
      load(col)[item.id] = item;
    };
    seedDemo(put as never);
    Object.keys(cache).forEach(persist);
  } else if (!localStorage.getItem('ve:craftPhotos')) {
    // Keep saved sessions, custom branding and edited booth content on v4.
    const settings = load('settings').main as Collections['settings'];
    if (settings?.name === 'Craft Expo Virtual 2026' && settings.heroImageUrl === '/demo/scenes/lobby.jpg') {
      settings.heroImageUrl = '/demo/craft/loom.jpg';
      if (settings.socialLinks?.website === 'https://example.com') delete settings.socialLinks.website;
      persist('settings');
    }
    const previous = previousPosters();
    const posters = new Set<string>();
    seedDemo((col, item) => {
      if (col === 'media') {
        const url = (item as Collections['media']).url;
        if (item.id.startsWith('m_booth')) posters.add(url);
        const saved = load(col)[item.id] as Collections['media'] | undefined;
        if (saved && previous[item.id] && saved.url === previous[item.id]) saved.url = url;
      }
      if (col !== 'booths') return;
      const current = load(col)[item.id] as Collections['booths'] | undefined;
      const next = item as Collections['booths'];
      if (!current || current.name !== next.name || !current.bannerUrl || !posters.has(current.bannerUrl)) return;
      const original = current.bannerUrl;
      current.bannerUrl = next.bannerUrl;
      for (const product of current.products) {
        const match = next.products.find(p => p.id === product.id && p.name === product.name);
        if (match && product.imageUrl === original) product.imageUrl = match.imageUrl;
      }
      if (!current.products.length && ['booth_kota', 'booth_shg'].includes(current.id)) current.products = next.products;
    });
    persist('media');
    persist('booths');
  }
  localStorage.setItem('ve:craftPhotos', '1');
  if (localStorage.getItem('ve:boothScene') !== '2') {
    // add the single-booth 3D view + booth brand colours to existing demos without touching their edits
    const tpl = load('scenes').booth_template as Collections['scenes'] | undefined;
    if (!tpl || !tpl.updatedAt) load('scenes').booth_template = boothTemplateScene(); // replace only if never edited
    const colours: Record<string, string> = { booth_banarasi: '#be185d', booth_chanderi: '#d97706', booth_kota: '#0891b2', booth_shg: '#7c3aed' };
    Object.values(load('booths')).forEach((b: any) => {
      if (!b.color && colours[b.id]) b.color = colours[b.id];
    });
    persist('scenes');
    persist('booths');
    localStorage.setItem('ve:boothScene', '2');
  }
}

export function createLocalBackend(): Backend {
  ensureSeed();

  const b: Backend = {
    mode: 'demo',

    async getSessionUserId() {
      const id = sessionStorage.getItem(TAB_USER);
      if (id && load('profiles')[id]) return id;
      return null;
    },

    async signIn(email, password) {
      const prof = Object.values(load('profiles')).find(
        (p: any) => p.email.toLowerCase() === email.trim().toLowerCase(),
      ) as Profile | undefined;
      const pw = JSON.parse(localStorage.getItem(PW_KEY) || '{}');
      if (!prof || !pw[prof.email.toLowerCase()] || pw[prof.email.toLowerCase()] !== password)
        throw new Error('Wrong email or password');
      sessionStorage.setItem(TAB_USER, prof.id);
      return prof;
    },

    async signUp(input: SignUpInput) {
      const email = input.email.trim().toLowerCase();
      if (Object.values(load('profiles')).some((p: any) => p.email.toLowerCase() === email))
        throw new Error('This email is already registered. Please sign in.');
      const settings = load('settings').main as Collections['settings'];
      const invite = load('invites')[email] as Collections['invites'] | undefined;
      const prof: Profile = {
        id: uid('u_'),
        name: input.name.trim(),
        email,
        company: input.company,
        designation: input.designation,
        city: input.city,
        phone: input.phone,
        role: invite?.role ?? 'attendee',
        boothId: invite?.boothId,
        status: invite || !settings?.requireApproval ? 'approved' : 'pending',
        consentAt: nowIso(),
        createdAt: nowIso(),
      };
      const pw = JSON.parse(localStorage.getItem(PW_KEY) || '{}');
      pw[email] = input.password;
      localStorage.setItem(PW_KEY, JSON.stringify(pw));
      await b.put('profiles', prof);
      sessionStorage.setItem(TAB_USER, prof.id);
      return prof;
    },

    async signOut() {
      sessionStorage.removeItem(TAB_USER);
    },

    async demoAccounts() {
      return (Object.values(load('profiles')) as Profile[]).filter(p => isDemoAccount(p.id));
    },
    async demoLogin(userId) {
      const p = load('profiles')[userId] as Profile;
      if (!p || !isDemoAccount(userId)) throw new Error('Unknown demo account');
      sessionStorage.setItem(TAB_USER, userId);
      return p;
    },

    async list(col) {
      return Object.values(load(col)) as never;
    },
    async get(col, id) {
      return (load(col)[id] as never) ?? null;
    },
    async put(col, item) {
      const store = load(col);
      store[(item as { id: string }).id] = item;
      persist(col);
      const change: Change<any> = { kind: 'upsert', item };
      emit(col, change);
      dataBus.postMessage({ col, change });
    },
    async remove(col, id) {
      const store = load(col);
      const item = store[id] ?? { id };
      delete store[id];
      persist(col);
      const change: Change<any> = { kind: 'delete', item };
      emit(col, change);
      dataBus.postMessage({ col, change });
    },
    subscribe(col, cb) {
      if (!subs.has(col)) subs.set(col, new Set());
      subs.get(col)!.add(cb as never);
      return () => subs.get(col)!.delete(cb as never);
    },

    async setUserAccess(userId, patch) {
      const p = load('profiles')[userId] as Profile;
      if (!p) return;
      const next = { ...p, ...patch, boothId: patch.boothId === null ? undefined : patch.boothId ?? p.boothId };
      await b.put('profiles', next as Profile);
    },

    async toggleQuestionVote(qid, userId) {
      const q = load('questions')[qid] as Collections['questions'];
      if (!q) return;
      const up = q.upvotes.includes(userId) ? q.upvotes.filter((u) => u !== userId) : [...q.upvotes, userId];
      await b.put('questions', { ...q, upvotes: up });
    },

    async leaderboard(): Promise<LeaderRow[]> {
      return computeLeaderboard(Object.values(load('events')) as never, Object.values(load('profiles')) as never);
    },

    joinPresence(initial): PresenceHandle {
      mine = { ...initial, updatedAt: Date.now() };
      presenceBus.postMessage({ type: 'hello' });
      presenceBus.postMessage({ type: 'state', state: mine });
      notifyPresence();
      return {
        update(patch) {
          if (!mine) return;
          mine = { ...mine, ...patch, updatedAt: Date.now() };
          presenceBus.postMessage({ type: 'state', state: mine });
          notifyPresence();
        },
        leave() {
          if (mine) presenceBus.postMessage({ type: 'bye', userId: mine.userId });
          mine = null;
          notifyPresence();
        },
      };
    },
    onPresence(cb) {
      presenceSubs.add(cb);
      presenceBus.postMessage({ type: 'hello' });
      cb(presenceList());
      return () => presenceSubs.delete(cb);
    },
    sendLive(msg: LiveMessage) {
      liveBus.postMessage(msg);
      liveSubs.forEach((cb) => cb(msg));
    },
    onLive(cb) {
      liveSubs.add(cb);
      return () => liveSubs.delete(cb);
    },

    async upload(file) {
      const key = uid('f_');
      await idbSet(key, file);
      return `idb:${key}`;
    },
    async resolveUrl(url) {
      if (!url?.startsWith('idb:')) return url;
      if (objectUrls.has(url)) return objectUrls.get(url)!;
      const blob = (await idbGet(url.slice(4))) as Blob | undefined;
      if (!blob) return '';
      const o = URL.createObjectURL(blob);
      objectUrls.set(url, o);
      return o;
    },

    async liveKitToken() {
      return null; // demo mode has no media server
    },
    async liveKitSetMic() {},
    async translate(text) {
      return text; // client tries the browser's on-device translator first
    },
  };
  const liveSubs = new Set<(m: LiveMessage) => void>();
  liveBus.onmessage = (ev) => liveSubs.forEach((cb) => cb(ev.data as LiveMessage));
  return b;
}

export function resetDemo() {
  Object.keys(localStorage)
    .filter((k) => k.startsWith('ve:') && k !== 've:seedVersion')
    .forEach((k) => localStorage.removeItem(k));
  sessionStorage.removeItem(TAB_USER);
}

export type { CollectionName };
