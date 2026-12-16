/**
 * Production backend on Supabase (Postgres + Auth + Realtime + Storage + Edge Functions).
 * Run supabase/migrations/*.sql and deploy supabase/functions/* first (see README).
 */
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { Backend, PresenceHandle } from './types';
import type { CollectionName, LiveMessage, PresenceState, Profile } from '../types';
import { uid } from '../util';

const TABLE: Record<CollectionName, string> = {
  settings: 've_settings',
  profiles: 've_profiles',
  invites: 've_invites',
  media: 've_media',
  scenes: 've_scenes',
  booths: 've_booths',
  sessions: 've_sessions',
  leads: 've_leads',
  chat: 've_chat',
  questions: 've_questions',
  polls: 've_polls',
  pollVotes: 've_poll_votes',
  events: 've_events',
  attendance: 've_attendance',
  notices: 've_notices',
  commands: 've_commands',
  cards: 've_cards',
  connections: 've_connections',
  meetings: 've_meetings',
  saved: 've_saved',
  quizzes: 've_quizzes',
  quizResponses: 've_quiz_responses',
  posterVotes: 've_poster_votes',
};
const APPEND_ONLY = new Set<CollectionName>(['events', 'chat', 'leads', 'commands']);

type Row = { id: string; data: Record<string, unknown>; role?: string; status?: string; booth_id?: string | null };

function fromRow(col: CollectionName, r: Row) {
  if (col === 'profiles')
    return { ...r.data, id: r.id, role: r.role, status: r.status, boothId: r.booth_id ?? undefined } as unknown;
  return { ...r.data, id: r.id } as unknown;
}

export function createSupabaseBackend(url: string, key: string): Backend {
  const sb: SupabaseClient = createClient(url, key, { realtime: { params: { eventsPerSecond: 20 } } });
  const livekitUrl = import.meta.env.VITE_LIVEKIT_URL as string | undefined;

  // ---------- shared realtime room (presence + reactions) ----------
  let room: RealtimeChannel | null = null;
  let roomReady: Promise<RealtimeChannel> | null = null;
  const presenceSubs = new Set<(s: PresenceState[]) => void>();
  const liveSubs = new Set<(m: LiveMessage) => void>();
  let myKey: string | null = null;

  async function getRoom() {
    if (roomReady) return roomReady;
    const { data } = await sb.auth.getSession();
    if (data.session) await sb.realtime.setAuth(data.session.access_token);
    myKey = data.session?.user.id ?? uid('anon_');
    room = sb.channel('ve-room', { config: { private: true, presence: { key: myKey } } });
    room.on('presence', { event: 'sync' }, () => {
      const raw = room!.presenceState<PresenceState>();
      const list: PresenceState[] = [];
      Object.values(raw).forEach((arr) => {
        // a user may have several tabs; keep the most recently updated one
        const best = [...arr].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))[0];
        if (best) list.push(best as unknown as PresenceState);
      });
      presenceSubs.forEach((cb) => cb(list));
    });
    room.on('broadcast', { event: 'live' }, ({ payload }) => liveSubs.forEach((cb) => cb(payload as LiveMessage)));
    roomReady = new Promise((resolve, reject) => {
      room!.subscribe((status) => {
        if (status === 'SUBSCRIBED') resolve(room!);
        if (status === 'CHANNEL_ERROR') reject(new Error('Realtime channel error'));
      });
    });
    return roomReady;
  }

  const captionChannels = new Map<string, RealtimeChannel>();
  function captionChannel(sessionId: string) {
    let ch = captionChannels.get(sessionId);
    if (!ch) {
      ch = sb.channel(`ve-captions-${sessionId}`, { config: { private: true } });
      ch.on('broadcast', { event: 'caption' }, ({ payload }) => liveSubs.forEach((cb) => cb(payload as LiveMessage)));
      ch.subscribe();
      captionChannels.set(sessionId, ch);
    }
    return ch;
  }

  async function fetchAll(table: string) {
    const out: Row[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from(table).select('*').order('created_at').range(from, from + 999);
      if (error) throw error;
      out.push(...(data as Row[]));
      if (!data || data.length < 1000 || out.length >= 20000) break;
    }
    return out;
  }

  async function myProfile(): Promise<Profile> {
    const { data: s } = await sb.auth.getUser();
    if (!s.user) throw new Error('Not signed in');
    for (let i = 0; i < 5; i++) {
      const { data } = await sb.from('ve_profiles').select('*').eq('id', s.user.id).maybeSingle();
      if (data) return fromRow('profiles', data as Row) as Profile;
      await new Promise((r) => setTimeout(r, 400));
    }
    throw new Error('Profile not found');
  }

  const b: Backend = {
    mode: 'supabase',

    async getSessionUserId() {
      const { data } = await sb.auth.getSession();
      return data.session?.user.id ?? null;
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw new Error(error.message);
      roomReady = null;
      return myProfile();
    },
    async signUp(input) {
      const { data, error } = await sb.auth.signUp({
        email: input.email.trim(),
        password: input.password,
        options: { data: { name: input.name, company: input.company, designation: input.designation, city: input.city, phone: input.phone } },
      });
      if (error) throw new Error(error.message);
      if (!data.session) throw new Error('Check your email inbox and confirm your address, then sign in.');
      roomReady = null;
      return myProfile();
    },
    async signOut() {
      if (room) await sb.removeChannel(room);
      room = null;
      roomReady = null;
      await sb.auth.signOut();
    },

    async list(col) {
      const rows = await fetchAll(TABLE[col]);
      return rows.map((r) => fromRow(col, r)) as never;
    },
    async get(col, id) {
      const { data } = await sb.from(TABLE[col]).select('*').eq('id', id).maybeSingle();
      return data ? (fromRow(col, data as Row) as never) : null;
    },
    async put(col, item) {
      const { id, ...rest } = item as unknown as { id: string } & Record<string, unknown>;
      if (col === 'profiles') {
        const { role, status, boothId, ...data } = rest;
        const { error } = await sb.from('ve_profiles').update({ data }).eq('id', id);
        if (error) throw error;
        return;
      }
      const row = { id, data: { ...rest, id }, updated_at: new Date().toISOString() };
      const q = APPEND_ONLY.has(col) ? sb.from(TABLE[col]).insert(row) : sb.from(TABLE[col]).upsert(row);
      const { error } = await q;
      if (error) throw error;
    },
    async remove(col, id) {
      const { error } = await sb.from(TABLE[col]).delete().eq('id', id);
      if (error) throw error;
    },
    subscribe(col, cb) {
      const ch = sb
        .channel(`db-${col}-${uid()}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: TABLE[col] }, (p) => {
          if (p.eventType === 'DELETE') cb({ kind: 'delete', item: { id: (p.old as Row).id } as never });
          else cb({ kind: 'upsert', item: fromRow(col, p.new as Row) as never });
        })
        .subscribe();
      return () => {
        sb.removeChannel(ch);
      };
    },

    async setUserAccess(userId, patch) {
      const { error } = await sb.rpc('ve_set_access', {
        p_user: userId,
        p_role: patch.role ?? null,
        p_status: patch.status ?? null,
        p_booth: patch.boothId ?? null,
        p_clear_booth: patch.boothId === null,
      });
      if (error) throw error;
    },
    async toggleQuestionVote(questionId) {
      const { error } = await sb.rpc('ve_toggle_vote', { p_question: questionId });
      if (error) throw error;
    },
    async leaderboard() {
      const { data, error } = await sb.rpc('ve_leaderboard');
      if (error) throw error;
      return (data as { user_id: string; name: string; company: string; points: number }[]).map((r) => ({
        userId: r.user_id,
        name: r.name,
        company: r.company,
        points: r.points,
      }));
    },

    joinPresence(initial): PresenceHandle {
      let state = { ...initial, updatedAt: Date.now() };
      let left = false;
      const ready = getRoom().then((ch) => {
        if (!left) ch.track(state);
        return ch;
      });
      const beat = setInterval(() => ready.then((ch) => {
        if (!left) ch.track({ ...state, updatedAt: Date.now() });
      }), 20000);
      return {
        update(patch) {
          state = { ...state, ...patch, updatedAt: Date.now() };
          ready.then((ch) => {
            if (!left) ch.track(state);
          });
        },
        leave() {
          left = true;
          clearInterval(beat);
          ready.then((ch) => ch.untrack());
        },
      };
    },
    onPresence(cb) {
      presenceSubs.add(cb);
      getRoom().then((ch) => {
        const raw = ch.presenceState<PresenceState>();
        cb(Object.values(raw).map((a) => a[0] as unknown as PresenceState));
      });
      return () => presenceSubs.delete(cb);
    },
    sendLive(msg) {
      if (msg.t === 'caption') {
        captionChannel(msg.sessionId).send({ type: 'broadcast', event: 'caption', payload: msg });
        liveSubs.forEach((cb) => cb(msg)); // local echo for the speaker
      } else {
        getRoom().then((ch) => ch.send({ type: 'broadcast', event: 'live', payload: msg }));
        liveSubs.forEach((cb) => cb(msg));
      }
    },
    onLive(cb, sessionId) {
      liveSubs.add(cb);
      getRoom();
      if (sessionId) captionChannel(sessionId);
      return () => liveSubs.delete(cb);
    },

    async upload(file) {
      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${uid()}/${safe}`;
      const { error } = await sb.storage.from('ve-media').upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw error;
      return sb.storage.from('ve-media').getPublicUrl(path).data.publicUrl;
    },
    async resolveUrl(u) {
      return u;
    },

    async liveKitToken(sessionId) {
      if (!livekitUrl) return null;
      const { data, error } = await sb.functions.invoke('livekit', { body: { action: 'token', sessionId } });
      if (error) throw error;
      return { url: livekitUrl, token: (data as { token: string }).token };
    },
    async liveKitSetMic(sessionId, userId, granted) {
      if (!livekitUrl) return;
      const { error } = await sb.functions.invoke('livekit', { body: { action: 'mic', sessionId, userId, granted } });
      if (error) throw error;
    },
    async translate(text, from, to) {
      const { data, error } = await sb.functions.invoke('translate', { body: { text, from, to } });
      if (error) return text;
      return (data as { text: string }).text ?? text;
    },
  };
  return b;
}
