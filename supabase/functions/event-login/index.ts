// Supabase Edge Function: email-only entry for people on an event's guest list.
//
//  action "start"  { event, email }  (no login needed)
//     - email must be on the event's guest list (ve_invites) or already have a profile there, and not be blocked
//     - attendees: returns a one-time sign-in token → the app signs in straight away (no password, no email)
//     - team roles (superadmin, moderator, speaker, exhibitor) and platform admins: returns mode "code";
//       the app then asks Supabase to email a 6-digit code (signInWithOtp) for extra safety
//  action "ensure" { event }  (signed in) – creates/refreshes the person's profile for that event
//
// Secrets: PLATFORM_ADMIN_EMAILS (comma-separated) – these people manage every event.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-ve-event',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const platformEmails = () => (Deno.env.get('PLATFORM_ADMIN_EMAILS') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

async function lookup(db: SupabaseClient, event: string, email: string) {
  const { data: invite } = await db.from('ve_invites').select('data').eq('event_id', event).eq('id', email).maybeSingle();
  const { data: profile } = await db.from('ve_profiles').select('*').eq('event_id', event).eq('data->>email', email).maybeSingle();
  return { invite: invite?.data as { name?: string; role?: string; boothId?: string } | undefined, profile };
}

async function userIdFor(db: SupabaseClient, email: string) {
  const created = await db.auth.admin.createUser({ email, email_confirm: true });
  if (created.data.user) return created.data.user.id;
  // already exists: find it through a magic link (returns the user without sending anything)
  const link = await db.auth.admin.generateLink({ type: 'magiclink', email });
  if (link.error || !link.data.user) throw new Error(link.error?.message ?? 'could not find the account');
  return link.data.user.id;
}

async function ensureProfile(db: SupabaseClient, event: string, userId: string, email: string) {
  const isPlatform = platformEmails().includes(email);
  if (isPlatform) await db.from('ve_platform_admins').upsert({ user_id: userId });
  const { invite, profile } = await lookup(db, event, email);
  if (profile) {
    if (profile.status === 'blocked') throw new Error('Your access to this event has been blocked.');
    if (profile.status === 'pending') await db.from('ve_profiles').update({ status: 'approved' }).eq('event_id', event).eq('id', profile.id);
    return;
  }
  if (!invite && !isPlatform) throw new Error('This email is not on the guest list for this event.');
  const { error } = await db.from('ve_profiles').insert({
    event_id: event,
    id: userId,
    role: isPlatform ? 'superadmin' : invite?.role ?? 'attendee',
    status: 'approved',
    booth_id: invite?.boothId ?? null,
    data: { name: invite?.name || email.split('@')[0], email, consentAt: new Date().toISOString(), createdAt: new Date().toISOString() },
  });
  if (error) throw error;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const body = await req.json();
    const event = String(body.event ?? 'main').toLowerCase();
    const { data: ev } = await db.from('ve_platform_events').select('id, data').eq('id', event).maybeSingle();
    if (!ev) return json({ error: 'This event does not exist.' }, 404);

    if (body.action === 'start') {
      const email = String(body.email ?? '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Please enter a valid email address.' }, 400);
      const isPlatform = platformEmails().includes(email);
      const { invite, profile } = await lookup(db, event, email);
      if (!invite && !profile && !isPlatform)
        return json({ error: 'This email is not on the guest list for this event. Please use the email you registered with, or contact the organiser.' }, 403);
      if (profile?.status === 'blocked') return json({ error: 'Your access to this event has been blocked. Please contact the organiser.' }, 403);
      if ((ev.data as { status?: string }).status === 'archived' && !isPlatform) return json({ error: 'This event has ended.' }, 403);
      const role = isPlatform ? 'superadmin' : profile?.role ?? invite?.role ?? 'attendee';
      if (role !== 'attendee') return json({ mode: 'code' });
      const userId = await userIdFor(db, email);
      await ensureProfile(db, event, userId, email);
      const link = await db.auth.admin.generateLink({ type: 'magiclink', email });
      if (link.error) throw link.error;
      return json({ mode: 'token', token_hash: link.data.properties.hashed_token });
    }

    if (body.action === 'ensure') {
      const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
      const { data: u } = await db.auth.getUser(token);
      if (!u.user?.email) return json({ error: 'Please sign in first.' }, 401);
      await ensureProfile(db, event, u.user.id, u.user.email.toLowerCase());
      return json({ ok: true });
    }
    return json({ error: 'unknown action' }, 400);
  } catch (e) {
    return json({ error: (e as Error).message ?? String(e) }, 400);
  }
});
