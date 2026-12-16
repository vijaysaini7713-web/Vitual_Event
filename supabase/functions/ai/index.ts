// Supabase Edge Function: AI for the platform (concierge, summaries, writing, images).
// Works with any OpenAI-compatible provider.
// Secrets:
//   AI_API_KEY            – provider key (required)
//   AI_BASE_URL           – default https://api.openai.com/v1
//   AI_CHAT_MODEL         – default gpt-4o-mini
//   AI_IMAGE_MODEL        – default gpt-image-1
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-ve-event',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const key = Deno.env.get('AI_API_KEY');
    if (!key) return json({ error: 'AI is not configured' }, 501);
    const base = (Deno.env.get('AI_BASE_URL') ?? 'https://api.openai.com/v1').replace(/\/$/, '');
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const { data: u } = await db.auth.getUser((req.headers.get('Authorization') ?? '').replace('Bearer ', ''));
    if (!u.user) return json({ error: 'unauthorised' }, 401);
    const body = await req.json();
    const event = String(body.event ?? 'main');
    const { data: me } = await db.from('ve_profiles').select('role, status').eq('event_id', event).eq('id', u.user.id).maybeSingle();
    const { data: pa } = await db.from('ve_platform_admins').select('user_id').eq('user_id', u.user.id).maybeSingle();
    if (!pa && (!me || me.status !== 'approved')) return json({ error: 'not allowed' }, 403);

    if (body.kind === 'chat') {
      const messages = (body.messages ?? []).slice(-12).map((m: { role: string; content: string }) => ({ role: m.role, content: String(m.content).slice(0, 12000) }));
      const r = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: Deno.env.get('AI_CHAT_MODEL') ?? 'gpt-4o-mini', messages, temperature: 0.4, max_tokens: 400 }),
      });
      const j = await r.json();
      if (!r.ok) return json({ error: j.error?.message ?? 'AI error' }, 502);
      return json({ text: j.choices?.[0]?.message?.content ?? '' });
    }

    if (body.kind === 'image') {
      // images are for organisers (AI studio)
      if (!pa && !['superadmin', 'moderator'].includes(me?.role ?? '')) return json({ error: 'organisers only' }, 403);
      const w = Number(body.width) || 1280;
      const h = Number(body.height) || 720;
      const size = w > h * 1.2 ? '1536x1024' : h > w * 1.2 ? '1024x1536' : '1024x1024';
      const r = await fetch(`${base}/images/generations`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: Deno.env.get('AI_IMAGE_MODEL') ?? 'gpt-image-1', prompt: String(body.prompt).slice(0, 3000), size, n: 1 }),
      });
      const j = await r.json();
      if (!r.ok) return json({ error: j.error?.message ?? 'AI error' }, 502);
      return json({ b64: j.data?.[0]?.b64_json, url: j.data?.[0]?.url });
    }
    return json({ error: 'unknown kind' }, 400);
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
