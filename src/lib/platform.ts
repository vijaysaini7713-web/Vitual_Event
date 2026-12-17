/**
 * Platform (SaaS) side: organiser accounts, their events, and the owner console.
 * Only used when an online database is configured (IS_SAAS).
 */
import type { User } from '@supabase/supabase-js';
import { backend } from './backend';
import { supabaseClient } from './backend/supabase';
import { newEventContent } from './seed';
import type { PlatformEvent } from './types';

const sb = () => {
  void backend; // makes sure the client exists
  if (!supabaseClient) throw new Error('No database configured');
  return supabaseClient;
};
const fail = (e: { message: string } | null) => {
  if (e) throw new Error(e.message);
};

export interface Account {
  id: string;
  email: string;
  name?: string;
  company?: string;
  phone?: string;
  plan: string;
  created_at: string;
}
export interface OwnerRow {
  event_id: string;
  name: string;
  status: string;
  suspended: boolean;
  owner_email: string | null;
  created_at: string;
  people: number;
  booths: number;
  sessions: number;
}
export interface NewEventInput {
  id: string;
  name: string;
  tagline: string;
  startsAt?: string;
  endsAt?: string;
  brandColor: string;
  entry: 'list' | 'open';
  sample: boolean;
}

export const platform = {
  async user(): Promise<User | null> {
    const { data } = await sb().auth.getSession();
    return data.session?.user ?? null;
  },
  onAuth(cb: (u: User | null, event: string) => void) {
    const { data } = sb().auth.onAuthStateChange((event, s) => cb(s?.user ?? null, event));
    return () => data.subscription.unsubscribe();
  },
  async signUp(input: { name: string; company?: string; phone?: string; email: string; password: string }) {
    const { data, error } = await sb().auth.signUp({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      options: { data: { name: input.name, company: input.company, phone: input.phone }, emailRedirectTo: `${location.origin}/account` },
    });
    fail(error);
    if (data.user && !data.user.identities?.length) throw new Error('An account with this email already exists. Please log in.');
    return { needsConfirm: !data.session };
  },
  async signIn(email: string, password: string) {
    const { error } = await sb().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) throw new Error(/confirm/i.test(error.message) ? 'Please confirm your email first – check your inbox.' : 'Email or password is not right.');
  },
  async resetPassword(email: string) {
    const { error } = await sb().auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${location.origin}/account?reset=1` });
    fail(error);
  },
  async setPassword(password: string) {
    const { error } = await sb().auth.updateUser({ password });
    fail(error);
  },
  async signOut() {
    await sb().auth.signOut();
  },
  async account(): Promise<Account | null> {
    const u = await this.user();
    if (!u) return null;
    const { data } = await sb().from('ve_accounts').select('*').eq('id', u.id).maybeSingle();
    return (data as Account) ?? { id: u.id, email: u.email ?? '', plan: 'free', created_at: u.created_at };
  },
  async isPlatformAdmin() {
    const u = await this.user();
    if (!u) return false;
    const { data } = await sb().from('ve_platform_admins').select('user_id').eq('user_id', u.id).maybeSingle();
    return !!data;
  },
  async myEvents(): Promise<(PlatformEvent & { suspended?: boolean })[]> {
    const u = await this.user();
    if (!u) return [];
    const { data, error } = await sb().from('ve_platform_events').select('id, data, created_at').eq('owner_id', u.id).order('created_at', { ascending: false });
    fail(error);
    return (data ?? []).map((r: { id: string; data: PlatformEvent; created_at: string }) => ({ ...r.data, id: r.id, createdAt: r.created_at }));
  },
  async idFree(id: string) {
    const { data } = await sb().from('ve_platform_events').select('id').eq('id', id).maybeSingle();
    return !data;
  },
  async createEvent(input: NewEventInput) {
    const c = sb();
    const meta: Partial<PlatformEvent> = { name: input.name, tagline: input.tagline, startsAt: input.startsAt, endsAt: input.endsAt, brandColor: input.brandColor };
    const { error } = await c.rpc('ve_create_event', { p_id: input.id, p_data: meta });
    fail(error);
    const content = newEventContent(input.name, input.tagline, input.brandColor, input.sample);
    const row = (item: { id: string }) => ({ event_id: input.id, id: item.id, data: item });
    const writes: [string, { id: string }[]][] = [
      ['ve_settings', [{ ...content.settings, entry: input.entry, startsAt: input.startsAt, endsAt: input.endsAt } as { id: string }]],
      ['ve_media', content.media],
      ['ve_scenes', content.scenes],
      ['ve_booths', content.booths],
      ['ve_sessions', content.sessions],
    ];
    for (const [table, items] of writes) {
      if (!items.length) continue;
      const { error: e } = await c.from(table).upsert(items.map(row), { onConflict: 'event_id,id' });
      fail(e);
    }
  },
  async setStatus(id: string, status: PlatformEvent['status']) {
    const c = sb();
    const { data, error } = await c.from('ve_platform_events').select('data').eq('id', id).single();
    fail(error);
    const { error: e2 } = await c.from('ve_platform_events').update({ data: { ...(data as { data: object }).data, status } }).eq('id', id);
    fail(e2);
  },
  async deleteEvent(id: string) {
    const { error } = await sb().rpc('ve_delete_event', { p_event: id });
    fail(error);
  },
  // ---- owner console ----
  async ownerStats(): Promise<OwnerRow[]> {
    const { data, error } = await sb().rpc('ve_platform_stats');
    fail(error);
    return (data ?? []) as OwnerRow[];
  },
  async accounts(): Promise<Account[]> {
    const { data, error } = await sb().from('ve_accounts').select('*').order('created_at', { ascending: false });
    fail(error);
    return (data ?? []) as Account[];
  },
  async setSuspended(id: string, suspended: boolean) {
    const c = sb();
    const { data, error } = await c.from('ve_platform_events').select('data').eq('id', id).single();
    fail(error);
    const { error: e2 } = await c.from('ve_platform_events').update({ data: { ...(data as { data: object }).data, suspended } }).eq('id', id);
    fail(e2);
  },
};
