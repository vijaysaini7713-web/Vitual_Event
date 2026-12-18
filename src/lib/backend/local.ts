/**
 * DEMO backend: everything lives in this browser (localStorage + IndexedDB).
 * Tabs talk to each other with BroadcastChannel, so you can open the admin in one tab
 * and several attendees in other tabs to see presence, raise-hand, pings etc. live.
 */
import { get as idbGet, set as idbSet } from 'idb-keyval';
import type { Backend, CreateEventOptions, LeaderRow, PresenceHandle } from './types';
import type { Change, CollectionName, Collections, LiveMessage, PlatformEvent, PresenceState, Profile, Role } from '../types';
import { computeLeaderboard, nowIso, uid } from '../util';
import { boothTemplateScene, extraBooths, hallScene, previousPosters, seedDemo, SEED_VERSION } from '../seed';
import { BOOTH_SCENES, venueScenes } from '../venue';
import { EVENT_ID } from '../eventScope';
import { pollinationsImage } from '../aiFree';

type Store = Record<string, Record<string, unknown>>;
/** 'main' keeps the original keys so existing demos survive; other events get their own namespace. */
const keyFor = (ev: string, c: string) => (ev === 'main' ? `ve:${c}` : `ve:ev:${ev}:${c}`);
const KEY = (c: string) => keyFor(EVENT_ID, c);
const userKey = (ev: string) => (ev === 'main' ? 've:uid' : `ve:uid:${ev}`);
const TAB_USER = userKey(EVENT_ID);
const EVENTS_KEY = 've:platform:events';
const CODES_KEY = 've:codes';

const dataBus = new BroadcastChannel(`ve-data:${EVENT_ID}`);
const presenceBus = new BroadcastChannel(`ve-presence:${EVENT_ID}`);
const liveBus = new BroadcastChannel(`ve-live:${EVENT_ID}`);
/** every tab, any event: who is online where (for the platform console) */
const platformBus = new BroadcastChannel('ve-platform');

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
const platformSeen = new Map<string, { ev: string; at: number }>();
const platformSubs = new Set<(online: Record<string, number>) => void>();
function platformCounts() {
  const now = Date.now();
  const out: Record<string, number> = {};
  for (const [k, v] of platformSeen) {
    if (now - v.at > 9000) platformSeen.delete(k);
    else out[v.ev] = (out[v.ev] ?? 0) + 1;
  }
  return out;
}
platformBus.onmessage = (ev) => {
  const m = ev.data as { ev: string; userId: string; bye?: boolean };
  if (m.bye) platformSeen.delete(`${m.ev}:${m.userId}`);
  else platformSeen.set(`${m.ev}:${m.userId}`, { ev: m.ev, at: Date.now() });
  const c = platformCounts();
  platformSubs.forEach((cb) => cb(c));
};
function beatPlatform() {
  if (!mine) return;
  platformSeen.set(`${EVENT_ID}:${mine.userId}`, { ev: EVENT_ID, at: Date.now() });
  platformBus.postMessage({ ev: EVENT_ID, userId: mine.userId });
}
setInterval(() => {
  if (mine) presenceBus.postMessage({ type: 'state', state: { ...mine, updatedAt: Date.now() } });
  beatPlatform();
  notifyPresence();
  if (platformSubs.size) {
    const c = platformCounts();
    platformSubs.forEach((cb) => cb(c));
  }
}, 3000);
window.addEventListener('beforeunload', () => {
  if (mine) {
    presenceBus.postMessage({ type: 'bye', userId: mine.userId });
    platformBus.postMessage({ ev: EVENT_ID, userId: mine.userId, bye: true });
  }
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
  if (EVENT_ID !== 'main') {
    // events other than the first are created from the Events console; an unknown id opens the first event
    if (!localStorage.getItem(KEY('settings'))) {
      const known = readEvents().some((e) => e.id === EVENT_ID);
      if (!known) {
        sessionStorage.setItem('ve:tabEvent', 'main');
        localStorage.setItem('ve:lastEvent', 'main');
        location.replace('/');
        throw new Error('Unknown event');
      }
      seedInto(EVENT_ID, undefined, { booths: true, sessions: true }, []);
    }
    return;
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
  if (localStorage.getItem('ve:hallLayout') !== '1') {
    // automatic booth rows in the Exhibition Zone + six more clusters; keeps a hall someone already edited
    const hall = load('scenes').hall as Collections['scenes'] | undefined;
    if (!hall || !hall.updatedAt) load('scenes').hall = hallScene();
    const booths = load('booths');
    extraBooths().forEach((b) => {
      if (!booths[b.id]) booths[b.id] = b;
    });
    const inv = load('invites');
    if (!inv['guest@demo.com']) inv['guest@demo.com'] = { id: 'guest@demo.com', name: 'Guest Visitor', role: 'attendee', createdAt: nowIso() };
    persist('scenes');
    persist('booths');
    persist('invites');
    localStorage.setItem('ve:hallLayout', '1');
  }
  if (localStorage.getItem('ve:venuePhotos') !== '1') {
    // organiser's venue images: new backgrounds and touch points for every zone, a photo view per booth
    const scenes = load('scenes');
    venueScenes().forEach((sc) => (scenes[sc.id] = sc));
    const booths = load('booths');
    extraBooths().forEach((b) => delete booths[b.id]); // demo-only clusters without a booth photo
    Object.entries(BOOTH_SCENES).forEach(([id, sceneId]) => {
      if (booths[id]) (booths[id] as { sceneId?: string }).sceneId = sceneId;
    });
    const st = load('settings').main as Collections['settings'] | undefined;
    if (st) {
      st.startSceneId = 'entrance';
      st.heroImageUrl = '/demo/venue/entrance.jpg';
    }
    persist('scenes');
    persist('booths');
    persist('settings');
    localStorage.setItem('ve:venuePhotos', '1');
  }
  if (localStorage.getItem('ve:teamEmails') !== '1') {
    // organiser's own logins (listed emails go straight in, no code)
    const inv = load('invites');
    const add = (id: string, name: string, role: Role) => {
      if (!inv[id]) inv[id] = { id, name, role, createdAt: nowIso() };
    };
    add('vijaysaini7713@gmail.com', 'Vijay Saini', 'superadmin');
    add('vijay7713@gmail.com', 'Vijay (Event Admin)', 'superadmin');
    add('vijay.s@dreamcast.co', 'Vijay S', 'attendee');
    persist('invites');
    localStorage.setItem('ve:teamEmails', '1');
  }
}


// ---------- platform: events registry ----------
function readEvents(): PlatformEvent[] {
  try {
    return JSON.parse(localStorage.getItem(EVENTS_KEY) || '[]');
  } catch {
    return [];
  }
}
function writeEvents(list: PlatformEvent[]) {
  localStorage.setItem(EVENTS_KEY, JSON.stringify(list));
  platformBus.postMessage({ ev: '__registry', userId: '' });
}
function readCol(ev: string, col: string): Record<string, any> {
  if (ev === EVENT_ID) return load(col);
  try {
    return JSON.parse(localStorage.getItem(keyFor(ev, col)) || '{}');
  } catch {
    return {};
  }
}
function writeCol(ev: string, col: string, data: Record<string, unknown>) {
  localStorage.setItem(keyFor(ev, col), JSON.stringify(data));
}
/** the first event is always listed, described by its own settings */
function ensureMainListed() {
  const list = readEvents();
  if (list.some((e) => e.id === 'main')) return;
  const st = readCol('main', 'settings').main as Collections['settings'] | undefined;
  list.unshift({
    id: 'main', name: st?.name ?? 'Main event', tagline: st?.tagline, status: 'live', brandColor: st?.brandColor,
    heroImageUrl: st?.heroImageUrl, startsAt: st?.startsAt, endsAt: st?.endsAt, createdAt: nowIso(),
  });
  writeEvents(list);
}

const VENUE_COLS = ['scenes', 'media'];
/** Fill a new event: venue + branding from another event (or the template), plus the given team accounts. */
function seedInto(ev: string, copyFrom: string | undefined, opts: Omit<CreateEventOptions, 'copyFrom'>, team: Profile[], meta?: PlatformEvent) {
  const src: Record<string, Record<string, any>> = {};
  if (copyFrom) {
    for (const c of ['settings', ...VENUE_COLS, 'booths', 'sessions']) src[c] = JSON.parse(JSON.stringify(readCol(copyFrom, c)));
  } else {
    seedDemo((col, item) => {
      (src[col] ??= {})[item.id] = item;
    });
  }
  const settings = { ...(src.settings?.main ?? {}) } as Collections['settings'];
  if (meta) {
    settings.name = meta.name;
    settings.tagline = meta.tagline ?? settings.tagline;
    settings.startsAt = meta.startsAt;
    settings.endsAt = meta.endsAt;
    if (meta.brandColor) settings.brandColor = meta.brandColor;
  }
  writeCol(ev, 'settings', { main: settings });
  for (const c of VENUE_COLS) writeCol(ev, c, src[c] ?? {});
  writeCol(ev, 'booths', opts.booths ? src.booths ?? {} : {});
  const sessions = opts.sessions ? src.sessions ?? {} : {};
  Object.values(sessions).forEach((x: any) => {
    x.status = 'scheduled';
    x.stageUserIds = x.stageUserIds ?? [];
  });
  writeCol(ev, 'sessions', sessions);
  const people: Record<string, Profile> = {};
  const fresh = copyFrom ? [] : (Object.values(src.profiles ?? {}) as Profile[]).filter((p) => p.role !== 'attendee' || /^u_a[1-4]$/.test(p.id));
  for (const p of [...fresh, ...team]) people[p.id] = { ...p, status: 'approved' };
  writeCol(ev, 'profiles', people);
}

export function createLocalBackend(): Backend {
  ensureSeed();

  const b: Backend = {
    mode: 'demo',
    eventId: EVENT_ID,

    async getSessionUserId() {
      const id = sessionStorage.getItem(TAB_USER);
      if (id && load('profiles')[id]) return id;
      return null;
    },

    async emailLogin(raw, name) {
      void name;
      const email = raw.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Please enter a valid email address.');
      let prof = (Object.values(load('profiles')) as Profile[]).find((p) => p.email.toLowerCase() === email);
      const invite = load('invites')[email] as Collections['invites'] | undefined;
      if (!prof && !invite) throw new Error('This email is not on the guest list for this event. Please use the email you registered with, or contact the organiser.');
      if (prof?.status === 'blocked') throw new Error('Your access to this event has been blocked. Please contact the organiser.');
      const role = prof?.role ?? invite!.role;
      if (!prof) {
        prof = {
          id: uid('u_'), name: invite!.name || email.split('@')[0], email, role, status: 'approved',
          boothId: invite!.boothId, consentAt: nowIso(), createdAt: nowIso(),
        };
        await b.put('profiles', prof);
      } else if (prof.status === 'pending') {
        prof = { ...prof, status: 'approved' };
        await b.put('profiles', prof);
      }
      sessionStorage.setItem(TAB_USER, prof.id);
      return { profile: prof };
    },

    async verifyCode(raw, code) {
      const email = raw.trim().toLowerCase();
      const codes = JSON.parse(sessionStorage.getItem(CODES_KEY) || '{}');
      const c = codes[email];
      if (!c || c.code !== code.trim() || Date.now() - c.at > 10 * 60_000) throw new Error('That code is not right or has expired. Please request a new one.');
      delete codes[email];
      sessionStorage.setItem(CODES_KEY, JSON.stringify(codes));
      let prof = (Object.values(load('profiles')) as Profile[]).find((p) => p.email.toLowerCase() === email);
      const invite = load('invites')[email] as Collections['invites'] | undefined;
      if (!prof && invite) {
        prof = { id: uid('u_'), name: invite.name || email.split('@')[0], email, role: invite.role, boothId: invite.boothId, status: 'approved', consentAt: nowIso(), createdAt: nowIso() };
        await b.put('profiles', prof);
      }
      if (!prof) throw new Error('This email is not on the list for this event.');
      sessionStorage.setItem(TAB_USER, prof.id);
      return prof;
    },

    async signOut() {
      sessionStorage.removeItem(TAB_USER);
    },

    async demoAccounts() {
      return (Object.values(load('profiles')) as Profile[]).filter(p => isDemoAccount(p.id));
    },

    // ---------- platform ----------
    async listEvents() {
      ensureMainListed();
      return readEvents();
    },
    async saveEvent(ev) {
      const list = readEvents();
      const i = list.findIndex((e) => e.id === ev.id);
      if (i < 0) throw new Error('Unknown event');
      list[i] = ev;
      writeEvents(list);
      // keep the event's own settings in step with the console
      const st = readCol(ev.id, 'settings');
      if (st.main) {
        Object.assign(st.main, { name: ev.name, tagline: ev.tagline ?? st.main.tagline, startsAt: ev.startsAt, endsAt: ev.endsAt });
        if (ev.id === EVENT_ID) await b.put('settings', st.main);
        else writeCol(ev.id, 'settings', st);
      }
    },
    async createEvent(ev, opts) {
      ensureMainListed();
      const list = readEvents();
      if (list.some((e) => e.id === ev.id)) throw new Error('An event with this link already exists. Please change the link.');
      const me = load('profiles')[sessionStorage.getItem(TAB_USER) || ''] as Profile | undefined;
      const team = (Object.values(load('profiles')) as Profile[]).filter((p) => p.role === 'superadmin' || p.id === me?.id);
      seedInto(ev.id, opts.copyFrom, { booths: opts.booths, sessions: opts.sessions }, team, ev);
      writeEvents([...list, ev]);
    },
    async deleteEvent(id) {
      if (id === 'main') throw new Error('The first event cannot be deleted. Archive it instead.');
      Object.keys(localStorage).filter((k) => k.startsWith(`ve:ev:${id}:`)).forEach((k) => localStorage.removeItem(k));
      writeEvents(readEvents().filter((e) => e.id !== id));
    },
    async enterEvent(id) {
      const me = load('profiles')[sessionStorage.getItem(TAB_USER) || ''] as Profile | undefined;
      if (!me) return;
      const people = readCol(id, 'profiles');
      let there = (Object.values(people) as Profile[]).find((p) => p.email.toLowerCase() === me.email.toLowerCase());
      if (!there && me.role === 'superadmin') {
        there = { ...me };
        people[me.id] = there;
        writeCol(id, 'profiles', people);
      }
      if (there) sessionStorage.setItem(userKey(id), there.id);
    },
    onPlatformPresence(cb) {
      platformSubs.add(cb);
      cb(platformCounts());
      return () => platformSubs.delete(cb);
    },

    // ---------- AI ----------
    async aiChat() {
      return null; // demo: the concierge answers from the event's own data (see lib/ai.ts)
    },
    async aiImage(prompt, width, height, opts) {
      const blob = await pollinationsImage(prompt, width, height, opts?.seed);
      return b.upload(new File([blob], `ai-${Date.now()}.jpg`, { type: blob.type || 'image/jpeg' }));
    },
    async aiVenue(zone, brief, baseUrl) {
      // demo: no layout-keeping model without a key – make a themed picture of the zone instead
      void baseUrl;
      const prompt = `${zone} of a virtual event venue for "${brief.eventName ?? ''}", ${brief.style ?? ''}, colours ${(brief.colors ?? []).join(' ')}, ${brief.mood ?? ''}, wide 16:9 architectural visualisation, no people, no text`;
      const blob = await pollinationsImage(prompt, 1600, 900);
      return b.upload(new File([blob], `ai-${zone}-${Date.now()}.jpg`, { type: blob.type || 'image/jpeg' }));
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
