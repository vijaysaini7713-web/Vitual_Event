// Supabase Edge Function: LiveKit tokens + mic permission changes.
// Secrets: LIVEKIT_API_KEY, LIVEKIT_API_SECRET, LIVEKIT_HTTP_URL (https://<your-project>.livekit.cloud)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { AccessToken, RoomServiceClient } from 'npm:livekit-server-sdk@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-ve-event',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const auth = req.headers.get('Authorization') ?? '';
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: u } = await admin.auth.getUser(auth.replace('Bearer ', ''));
    if (!u.user) return json({ error: 'unauthorised' }, 401);

    const body = await req.json();
    const event = String(body.event ?? 'main');
    const { data: me } = await admin.from('ve_profiles').select('*').eq('event_id', event).eq('id', u.user.id).single();
    if (!me || me.status !== 'approved') return json({ error: 'not approved' }, 403);
    const key = Deno.env.get('LIVEKIT_API_KEY')!;
    const secret = Deno.env.get('LIVEKIT_API_SECRET')!;

    // Networking tables in the lounge: "table:<n>" – everyone at the table can talk
    if (typeof body.sessionId === 'string' && body.sessionId.startsWith('table:')) {
      const at = new AccessToken(key, secret, { identity: me.id, name: me.data.name ?? 'Guest', ttl: '3h' });
      at.addGrant({ room: `${event}-table-${body.sessionId.slice(6)}`, roomJoin: true, canSubscribe: true, canPublish: true, canPublishData: true });
      return json({ token: await at.toJwt() });
    }

    const { data: sess } = await admin.from('ve_sessions').select('*').eq('event_id', event).eq('id', body.sessionId).single();
    if (!sess) return json({ error: 'session not found' }, 404);
    const speakers: string[] = sess.data.speakerIds ?? [];
    const isStaff = ['superadmin', 'moderator'].includes(me.role);
    const isSpeaker = speakers.includes(me.id) || isStaff;
    const roomName = `${event}-session-${body.sessionId}`;

    if (body.action === 'token') {
      const at = new AccessToken(key, secret, {
        identity: me.id,
        name: me.data.name ?? 'Guest',
        metadata: JSON.stringify({ role: me.role }),
        ttl: '6h',
      });
      at.addGrant({
        room: roomName,
        roomJoin: true,
        canSubscribe: true,
        canPublish: isSpeaker,
        canPublishData: true,
        canUpdateOwnMetadata: true,
      });
      return json({ token: await at.toJwt() });
    }

    if (body.action === 'mic') {
      if (!isSpeaker) return json({ error: 'only speakers/moderators can grant the mic' }, 403);
      const svc = new RoomServiceClient(Deno.env.get('LIVEKIT_HTTP_URL')!, key, secret);
      await svc.updateParticipant(roomName, body.userId, undefined, {
        canSubscribe: true,
        canPublish: !!body.granted,
        canPublishData: true,
      });
      return json({ ok: true });
    }
    return json({ error: 'unknown action' }, 400);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
