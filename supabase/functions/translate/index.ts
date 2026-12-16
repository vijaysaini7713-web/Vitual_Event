// Supabase Edge Function: caption translation fallback (used on mobile / non-Chrome browsers).
// Secret: GOOGLE_TRANSLATE_API_KEY (Cloud Translation API v2). Without it the text is returned unchanged.
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-ve-event',
};
const cache = new Map<string, string>();

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const { text, from, to } = await req.json();
  const reply = (t: string) => new Response(JSON.stringify({ text: t }), { headers: { ...cors, 'Content-Type': 'application/json' } });
  if (!text || from === to) return reply(text ?? '');
  const k = `${from}|${to}|${text}`;
  if (cache.has(k)) return reply(cache.get(k)!);
  const apiKey = Deno.env.get('GOOGLE_TRANSLATE_API_KEY');
  if (!apiKey) return reply(text);
  const r = await fetch(`https://translation.googleapis.com/language/translate/v2?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: text, source: from, target: to, format: 'text' }),
  });
  const j = await r.json();
  const out = j?.data?.translations?.[0]?.translatedText ?? text;
  if (cache.size > 5000) cache.clear();
  cache.set(k, out);
  return reply(out);
});
