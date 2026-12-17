// Supabase Edge Function: AI for organisers and attendees, powered by Google Gemini.
//
//  kind "venue" { event, zone, brief, base, logo? }  – redesigns a venue zone. The base image is our 3D layout,
//        so doors, screens and counters stay where the touch points and branding placeholders are.
//  kind "image" { event, purpose, width, height, brief }  – one artwork (screen, banner, entry page)
//  kind "chat"  { event, messages }  – concierge / writing / summaries
//
// The prompt is always written here on the server from the organiser's answers (brief), never by the browser.
// Secrets: GEMINI_API_KEY (required); optional GEMINI_IMAGE_MODEL (default gemini-3.1-flash-image),
//          GEMINI_TEXT_MODEL (default gemini-2.5-flash), ALLOWED_IMAGE_HOSTS (comma list of hosts for base images).
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-ve-event',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const API = 'https://generativelanguage.googleapis.com';

interface Brief {
  eventName?: string;
  industry?: string;
  style?: string;
  colors?: string[];
  mood?: string;
  notes?: string;
  hasLogo?: boolean;
}

const ZONES: Record<string, string> = {
  entrance: 'the outside entrance of the event venue building, with a big sign panel above the doors',
  lobby: 'the main lobby of the event venue, with a large welcome sign panel and doorways to the auditorium, exhibition hall and lounge',
  auditorium: 'an auditorium for live-streamed talks: a stage with one very large screen and rows of audience seats',
  hall: 'a large exhibition hall interior (the booths are added later), with a sign panel on the back wall',
  lounge: 'a networking lounge with sofas, small meeting tables and a café bar, with a sign panel',
  resource: 'a resource centre with a brochure wall and a video library wall, each with a screen',
  helpdesk: 'a help desk / information counter with a sign panel behind it',
  booth: 'a single exhibitor booth with a header sign panel, one large screen and a reception counter',
};

const clean = (s: unknown, n = 200) => String(s ?? '').replace(/[\r\n"`]+/g, ' ').slice(0, n).trim();

function brandLines(b: Brief) {
  const colors = (b.colors ?? []).map((c) => clean(c, 9)).filter((c) => /^#[0-9a-f]{3,8}$/i.test(c));
  return [
    b.eventName && `Event: "${clean(b.eventName, 80)}"${b.industry ? ` (${clean(b.industry, 60)})` : ''}.`,
    b.style && `Design style: ${clean(b.style)}.`,
    colors.length && `Brand colours (use as accents in materials, lighting and decor): ${colors.join(', ')}.`,
    b.mood && `Mood: ${clean(b.mood)}.`,
    b.notes && `Organiser notes: ${clean(b.notes, 300)}.`,
  ].filter(Boolean).join(' ');
}

function venuePrompt(zone: string, b: Brief, withLogo: boolean) {
  return [
    `Redesign this 3D render of ${ZONES[zone] ?? 'a virtual event space'}.`,
    'KEEP EXACTLY THE SAME: camera angle, perspective, room shape, and the position, size and shape of every screen, sign panel, doorway, counter and booth.',
    'People will click on those places in the image, so nothing may move.',
    'Change only materials, colours, lighting, decoration, plants and furniture style.',
    brandLines(b),
    'Keep every screen and sign panel as a clean, plain, softly lit surface with NO text, letters or logos – the organiser’s branding is placed on them later.',
    withLogo ? 'The second image is the brand logo: use it only as colour and style inspiration, do not draw it.' : '',
    'No people. No text anywhere. No watermark. Photorealistic architectural visualisation, bright and inviting, 16:9.',
  ].filter(Boolean).join(' ');
}

function artPrompt(purpose: string, b: Brief) {
  return [
    `Create artwork for ${clean(purpose, 200)}.`,
    brandLines(b),
    'Clean, premium event design, strong composition, cinematic lighting. No text, letters, logos or watermark.',
  ].filter(Boolean).join(' ');
}

function aspect(w: number, h: number) {
  const r = w / Math.max(h, 1);
  const options: [string, number][] = [['21:9', 21 / 9], ['16:9', 16 / 9], ['3:2', 1.5], ['4:3', 4 / 3], ['1:1', 1], ['3:4', 0.75], ['2:3', 2 / 3], ['9:16', 9 / 16]];
  return options.reduce((best, o) => (Math.abs(o[1] - r) < Math.abs(best[1] - r) ? o : best))[0];
}

async function imageFromUrl(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`could not load ${url}`);
  const type = r.headers.get('content-type') ?? 'image/jpeg';
  const bytes = new Uint8Array(await r.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { mime_type: type.split(';')[0], data: btoa(bin) };
}

async function gemini(key: string, model: string, parts: unknown[], image?: { aspectRatio: string; imageSize: string }) {
  const tries: Record<string, unknown>[] = image
    ? [
        { responseModalities: ['IMAGE'], responseFormat: { image } },
        { responseModalities: ['TEXT', 'IMAGE'], imageConfig: image },
        { responseModalities: ['TEXT', 'IMAGE'] },
      ]
    : [{}];
  let last = '';
  for (const version of ['v1beta', 'v1']) {
    for (const generationConfig of tries) {
      const r = await fetch(`${API}/${version}/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts }], ...(Object.keys(generationConfig).length ? { generationConfig } : {}) }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) return j;
      last = j?.error?.message ?? `Gemini answered ${r.status}`;
      if (r.status === 404) break; // try the other API version
      if (r.status !== 400) throw new Error(last);
    }
  }
  throw new Error(last);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const key = Deno.env.get('GEMINI_API_KEY');
    if (!key) return json({ error: 'AI is not set up yet: add GEMINI_API_KEY in Supabase → Edge Functions → Secrets.' }, 501);
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const { data: u } = await db.auth.getUser((req.headers.get('Authorization') ?? '').replace('Bearer ', ''));
    if (!u.user) return json({ error: 'Please sign in.' }, 401);
    const body = await req.json();
    const event = String(body.event ?? '');
    const { data: ev } = await db.from('ve_platform_events').select('owner_id').eq('id', event).maybeSingle();
    const { data: me } = await db.from('ve_profiles').select('role, status').eq('event_id', event).eq('id', u.user.id).maybeSingle();
    const { data: pa } = await db.from('ve_platform_admins').select('user_id').eq('user_id', u.user.id).maybeSingle();
    const organiser = !!pa || ev?.owner_id === u.user.id || (me?.status === 'approved' && ['superadmin', 'moderator'].includes(me.role));
    if (!organiser && me?.status !== 'approved') return json({ error: 'not allowed' }, 403);

    if (body.kind === 'chat') {
      const msgs = (body.messages ?? []).slice(-12) as { role: string; content: string }[];
      const system = msgs.filter((m) => m.role === 'system').map((m) => m.content).join('\n');
      const contents = msgs.filter((m) => m.role !== 'system').map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(m.content).slice(0, 12000) }] }));
      const model = Deno.env.get('GEMINI_TEXT_MODEL') ?? 'gemini-2.5-flash';
      const r = await fetch(`${API}/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents, ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}), generationConfig: { temperature: 0.4, maxOutputTokens: 500 } }),
      });
      const j = await r.json();
      if (!r.ok) return json({ error: j.error?.message ?? 'AI error' }, 502);
      return json({ text: j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '' });
    }

    if (!organiser) return json({ error: 'Only the organiser can create images.' }, 403);
    const brief = (body.brief ?? {}) as Brief;
    const parts: unknown[] = [];
    let image: { aspectRatio: string; imageSize: string };
    let label: string;

    if (body.kind === 'venue') {
      const zone = String(body.zone ?? '');
      if (!ZONES[zone]) return json({ error: 'unknown zone' }, 400);
      const allowed = (Deno.env.get('ALLOWED_IMAGE_HOSTS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
      const base = new URL(String(body.base));
      const supa = new URL(Deno.env.get('SUPABASE_URL')!).host;
      if (base.protocol !== 'https:' || !(base.host.endsWith('.vercel.app') || base.host === supa || allowed.includes(base.host))) {
        return json({ error: 'base image host not allowed' }, 400);
      }
      parts.push({ text: venuePrompt(zone, brief, !!body.logo) }, { inline_data: await imageFromUrl(base.href) });
      if (body.logo) parts.push({ inline_data: await imageFromUrl(String(body.logo)) });
      image = { aspectRatio: '16:9', imageSize: '2K' };
      label = zone;
    } else if (body.kind === 'image') {
      parts.push({ text: artPrompt(String(body.purpose ?? 'an event screen'), brief) });
      image = { aspectRatio: aspect(Number(body.width) || 16, Number(body.height) || 9), imageSize: '1K' };
      label = 'art';
    } else {
      return json({ error: 'unknown kind' }, 400);
    }

    const model = Deno.env.get('GEMINI_IMAGE_MODEL') ?? 'gemini-3.1-flash-image';
    const out = await gemini(key, model, parts, image);
    const part = (out.candidates?.[0]?.content?.parts ?? []).find((p: { inlineData?: unknown; inline_data?: unknown }) => p.inlineData || p.inline_data);
    const data = part?.inlineData ?? part?.inline_data;
    if (!data?.data) {
      const why = out.candidates?.[0]?.finishReason ?? out.promptFeedback?.blockReason ?? 'no image returned';
      return json({ error: `The AI did not return an image (${why}). Please try again or change the style words.` }, 502);
    }
    const mime = data.mimeType ?? data.mime_type ?? 'image/png';
    const bytes = Uint8Array.from(atob(data.data), (c) => c.charCodeAt(0));
    const path = `${event}/ai/${label}-${Date.now()}.${mime.includes('jpeg') ? 'jpg' : 'png'}`;
    const up = await db.storage.from('ve-media').upload(path, bytes, { contentType: mime, upsert: false });
    if (up.error) throw up.error;
    const { data: pub } = db.storage.from('ve-media').getPublicUrl(path);
    return json({ url: pub.publicUrl });
  } catch (e) {
    return json({ error: (e as Error).message ?? String(e) }, 500);
  }
});
