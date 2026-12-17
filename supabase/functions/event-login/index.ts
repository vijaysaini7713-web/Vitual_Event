// Supabase Edge Function: email entry to an event.
//
//  action "start"  { event, email, name? }  (no login needed)
//     - published events: guests on the guest list enter; with open registration anyone enters (name asked once)
//     - draft events: only the organiser's team
//     - attendees get a one-time sign-in token (no password, no email); team roles get mode "code"
//       and the app asks Supabase to email a 6-digit code
//  action "ensure" { event }  (signed in) – creates the person's profile in that event if they may enter
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-ve-event',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type Ev = { id: string; owner_id: string | null; data: { status?: string; suspended?: boolean; name?: string } };

async function isPlatformOwner(db: SupabaseClient, email: string) {
  const { data } = await db.from('ve_platform_owner_emails').select('email').eq('email', email).maybeSingle();
  return !!data;
}

async function lookup(db: SupabaseClient, event: string, email: string) {
  const { data: invite } = await db.from('ve_invites').select('data').eq('event_id', event).eq('id', email).maybeSingle();
  const { data: profile } = await db.from('ve_profiles').select('*').eq('event_id', event).eq('data->>email', email).maybeSingle();
  const { data: settings } = await db.from('ve_settings').select('data').eq('event_id', event).eq('id', 'main').maybeSingle();
  return {
    invite: invite?.data as { name?: string; role?: string; boothId?: string } | undefined,
    profile,
    open: (settings?.data as { entry?: string } | undefined)?.entry === 'open',
  };
}

async function userIdFor(db: SupabaseClient, email: string, name?: string) {
  const created = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: name ? { name } : undefined });
  if (created.data.user) return created.data.user.id;
  const link = await db.auth.admin.generateLink({ type: 'magiclink', email });
  if (link.error || !link.data.user) throw new Error(link.error?.message ?? 'could not find the account');
  return link.data.user.id;
}

async function ensureProfile(db: SupabaseClient, ev: Ev, userId: string, email: string, name?: string) {
  const owner = ev.owner_id === userId || (await isPlatformOwner(db, email));
  const { invite, profile, open } = await lookup(db, ev.id, email);
  if (profile) {
    if (profile.status === 'blocked') throw new Error('Your access to this event has been blocked.');
    if (profile.status === 'pending') await db.from('ve_profiles').update({ status: 'approved' }).eq('event_id', ev.id).eq('id', profile.id);
    return;
  }
  if (!invite && !owner && !open) throw new Error('This email is not on the guest list for this event.');
  const { error } = await db.from('ve_profiles').insert({
    event_id: ev.id,
    id: userId,
    role: owner ? 'superadmin' : invite?.role ?? 'attendee',
    status: 'approved',
    booth_id: invite?.boothId ?? null,
    data: { name: invite?.name || name || email.split('@')[0], email, consentAt: new Date().toISOString(), createdAt: new Date().toISOString() },
  });
  if (error) throw error;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const body = await req.json();
    const event = String(body.event ?? '').toLowerCase();
    const { data: ev } = await db.from('ve_platform_events').select('id, owner_id, data').eq('id', event).maybeSingle<Ev>();
    if (!ev) return json({ error: 'This event does not exist.' }, 404);

    if (body.action === 'start') {
      const email = String(body.email ?? '').trim().toLowerCase();
      const name = body.name ? String(body.name).trim().slice(0, 80) : undefined;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Please enter a valid email address.' }, 400);
      const platform = await isPlatformOwner(db, email);
      const { data: acc } = await db.from('ve_accounts').select('id').eq('email', email).maybeSingle();
      const isOwner = !!acc && acc.id === ev.owner_id;
      const { invite, profile, open } = await lookup(db, event, email);
      if (profile?.status === 'blocked') return json({ error: 'Your access to this event has been blocked. Please contact the organiser.' }, 403);
      const role = platform || isOwner ? 'superadmin' : profile?.role ?? invite?.role ?? (open ? 'attendee' : null);
      if (!role) return json({ error: 'This email is not on the guest list for this event. Please use the email you registered with, or contact the organiser.' }, 403);
      if (ev.data.suspended && !platform) return json({ error: 'This event is not available right now.' }, 403);
      if (role === 'attendee' && ev.data.status !== 'live') {
        return json({ error: ev.data.status === 'ended' || ev.data.status === 'archived' ? 'This event has ended.' : 'This event has not opened yet. Please come back when it starts.' }, 403);
      }
      if (role !== 'attendee') return json({ mode: 'code' });
      if (!profile && !invite && !name) return json({ mode: 'name' }); // open registration: ask for the name once
      const userId = await userIdFor(db, email, name);
      await ensureProfile(db, ev, userId, email, name);
      const link = await db.auth.admin.generateLink({ type: 'magiclink', email });
      if (link.error) throw link.error;
      return json({ mode: 'token', token_hash: link.data.properties.hashed_token });
    }

    if (body.action === 'ensure') {
      const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
      const { data: u } = await db.auth.getUser(token);
      if (!u.user?.email) return json({ error: 'Please sign in first.' }, 401);
      await ensureProfile(db, ev, u.user.id, u.user.email.toLowerCase());
      return json({ ok: true });
    }
    return json({ error: 'unknown action' }, 400);
  } catch (e) {
    return json({ error: (e as Error).message ?? String(e) }, 400);
  }
});
