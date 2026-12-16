/**
 * AI features. With Supabase + an AI key, answers come from a language model (edge function `ai`).
 * Without one (demo), every feature still works from the event's own data with simple, transparent rules.
 */
import { backend } from './backend';
import type { Booth, Card, EventSettings, HotspotAction, MediaItem, Question, Scene, Session } from './types';

// ---------- text helpers ----------
const STOP = new Set(
  'a an and are as at be by can do does for from has have how i in is it me my of on or our please show the to we what when where which who why will with you your hai hain kya kahan kaha kab ka ki ke ko me mein mujhe se aur bhi'.split(' '),
);
export function tokens(s: string) {
  return (s.toLowerCase().normalize('NFKD').match(/[a-z0-9ऀ-ॿ]+/g) ?? [])
    .map((w) => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w))
    .filter((w) => w.length > 1 && !STOP.has(w));
}
function overlap(a: string[], b: Set<string>) {
  return a.reduce((n, w) => n + (b.has(w) ? 1 : 0), 0);
}
export function similarity(a: string, b: string) {
  const A = new Set(tokens(a));
  const B = new Set(tokens(b));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach((w) => B.has(w) && inter++);
  return inter / Math.min(A.size, B.size);
}

// ---------- concierge ----------
export interface ConciergeAction {
  label: string;
  action: HotspotAction;
}
export interface ConciergeReply {
  text: string;
  actions: ConciergeAction[];
  source: 'ai' | 'event';
}
export interface EventKnowledge {
  settings: EventSettings | null;
  scenes: Scene[];
  booths: Booth[];
  sessions: Session[];
  speakers: Map<string, string>;
}

const boothText = (b: Booth) => `${b.name} ${b.tagline ?? ''} ${b.description ?? ''} ${b.products.map((p) => `${p.name} ${p.description ?? ''}`).join(' ')}`;
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : 'time to be announced');

function knowledgeText(k: EventKnowledge) {
  const s = k.settings;
  return [
    `EVENT: ${s?.name} – ${s?.tagline ?? ''}`,
    `ZONES: ${k.scenes.filter((z) => z.inNav).map((z) => `${z.name} [scene:${z.id}]`).join('; ')}`,
    `BOOTHS: ${k.booths.map((b) => `${b.name} (${b.tagline ?? ''}) [booth:${b.id}] – ${b.description ?? ''} Products: ${b.products.map((p) => `${p.name}${p.price ? ` ${p.price}` : ''}`).join(', ')}`).join(' | ')}`,
    `SESSIONS: ${k.sessions.map((x) => `${x.title} – ${x.status}, ${when(x.startsAt)}, speakers ${x.speakerIds.map((id) => k.speakers.get(id) ?? '').join(', ')} [session:${x.id}]`).join(' | ')}`,
    `FAQ: ${(s?.faqs ?? []).map((f) => `Q: ${f.q} A: ${f.a}`).join(' | ')}`,
  ].join('\n');
}

/** Turn [booth:id] / [scene:id] / [session:id] tags in a model answer into buttons. */
function actionsFromTags(text: string, k: EventKnowledge) {
  const actions: ConciergeAction[] = [];
  const clean = text.replace(/\[(booth|scene|session):([a-z0-9_-]+)\]/gi, (_, kind: string, id: string) => {
    const t = kind.toLowerCase();
    if (t === 'booth') {
      const b = k.booths.find((x) => x.id === id);
      if (b && !actions.some((a) => a.label.includes(b.name))) actions.push({ label: `Visit ${b.name}`, action: { type: 'booth', boothId: b.id } });
    } else if (t === 'scene') {
      const z = k.scenes.find((x) => x.id === id);
      if (z) actions.push({ label: `Go to ${z.name}`, action: { type: 'scene', sceneId: z.id } });
    } else {
      const x = k.sessions.find((y) => y.id === id);
      if (x) actions.push({ label: x.status === 'live' ? `Join “${x.title}”` : 'Open agenda', action: x.status === 'live' ? { type: 'stage', sessionId: x.id } : { type: 'hub', section: 'agenda' } });
    }
    return '';
  });
  return { text: clean.replace(/\s{2,}/g, ' ').trim(), actions: actions.slice(0, 4) };
}

/** Answer from the event's own data (works offline, no key needed). */
export function localConcierge(q: string, k: EventKnowledge): ConciergeReply {
  const words = tokens(q);
  const ws = new Set(words);
  const has = (...keys: string[]) => keys.some((x) => ws.has(x) || q.toLowerCase().includes(x));
  const out: ConciergeReply = { text: '', actions: [], source: 'event' };

  // live / agenda
  if (has('live', 'now', 'agenda', 'session', 'talk', 'keynote', 'speaker', 'schedule', 'abhi', 'kab', 'when', 'webinar')) {
    const live = k.sessions.filter((s) => s.status === 'live');
    const next = k.sessions.filter((s) => s.status === 'scheduled').sort((a, b) => (a.startsAt ?? '').localeCompare(b.startsAt ?? ''));
    const lines = [
      ...live.map((s) => `🔴 Live now: “${s.title}”${s.speakerIds.length ? ` with ${s.speakerIds.map((id) => k.speakers.get(id)).filter(Boolean).join(', ')}` : ''}.`),
      ...next.slice(0, 3).map((s) => `• ${when(s.startsAt)} – ${s.title}`),
    ];
    out.text = lines.length ? lines.join('\n') : 'No sessions are scheduled right now.';
    live.slice(0, 1).forEach((s) => out.actions.push({ label: `Join “${s.title}”`, action: { type: 'stage', sessionId: s.id } }));
    out.actions.push({ label: 'Open full agenda', action: { type: 'hub', section: 'agenda' } });
    return out;
  }

  // zones
  const zone = k.scenes.find((z) => z.inNav && tokens(z.name).some((w) => ws.has(w)));
  const zoneHint: [string[], string][] = [
    [['network', 'networking', 'meet', 'people', 'connect', 'lounge', 'table'], 'lounge'],
    [['help', 'support', 'problem', 'issue', 'desk', 'madad'], 'helpdesk'],
    [['brochure', 'resource', 'download', 'pdf', 'poster', 'library'], 'resource'],
    [['booth', 'exhibitor', 'stall', 'exhibition', 'hall'], 'hall'],
  ];
  const hinted = zoneHint.find(([keys]) => keys.some((x) => ws.has(x)));
  const zoneTarget = zone ?? (hinted ? k.scenes.find((z) => z.id === hinted[1]) : undefined);

  // booths & products
  const scored = k.booths
    .map((b) => {
      const text = tokens(boothText(b));
      const set = new Set(text);
      const nameHit = overlap(tokens(b.name), ws) * 3;
      return { b, score: overlap(words, set) + nameHit };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  if (scored.length && !(zoneTarget && scored[0].score < 2)) {
    const top = scored.filter((x) => x.score >= scored[0].score * 0.5).slice(0, 3);
    out.text = top
      .map(({ b }) => {
        const prod = b.products.find((p) => words.some((w) => tokens(p.name).includes(w))) ?? b.products[0];
        return `• ${b.name}${b.tagline ? ` (${b.tagline})` : ''} – ${b.description ?? ''}${prod ? ` Try: ${prod.name}${prod.price ? `, ${prod.price}` : ''}.` : ''}`;
      })
      .join('\n');
    out.text = `Here ${top.length > 1 ? 'are the best matches' : 'is the best match'}:\n${out.text}`;
    top.forEach(({ b }) => out.actions.push({ label: `Visit ${b.name}`, action: { type: 'booth', boothId: b.id } }));
    return out;
  }

  // FAQs
  const faq = (k.settings?.faqs ?? [])
    .map((f) => ({ f, s: overlap(words, new Set(tokens(`${f.q} ${f.a}`))) }))
    .sort((a, b) => b.s - a.s)[0];
  if (faq && faq.s >= 2) {
    out.text = faq.f.a;
    out.actions.push({ label: 'More help', action: { type: 'hub', section: 'help' } });
    return out;
  }

  if (zoneTarget) {
    out.text = `${zoneTarget.name} is one tap away.`;
    out.actions.push({ label: `Go to ${zoneTarget.name}`, action: { type: 'scene', sceneId: zoneTarget.id } });
    return out;
  }

  out.text = `I can help you find booths and products, see what's live, or get around ${k.settings?.name ?? 'the venue'}. Try “Where can I find silk sarees?” or “What's live now?”.`;
  out.actions.push({ label: 'Browse exhibitors', action: { type: 'hub', section: 'exhibitors' } }, { label: 'Help desk', action: { type: 'chat', room: 'helpdesk' } });
  return out;
}

export async function askConcierge(q: string, history: { role: 'user' | 'assistant'; content: string }[], k: EventKnowledge): Promise<ConciergeReply> {
  const sys =
    `You are the friendly concierge of a virtual event. Answer in the visitor's language (English, Hindi or Hinglish), in at most 4 short sentences. ` +
    `Only use the facts below. When you mention a booth, zone or session, add its tag exactly as written, e.g. [booth:booth_kota]. If you don't know, suggest the help desk.\n\n${knowledgeText(k)}`;
  const text = await backend.aiChat([{ role: 'system', content: sys }, ...history.slice(-6), { role: 'user', content: q }]);
  if (text) {
    const r = actionsFromTags(text, k);
    return { ...r, source: 'ai' };
  }
  return localConcierge(q, k);
}

// ---------- recommendations ----------
/** Booths that fit a visitor's interests (from their networking card). */
export function recommendBooths(card: Card | undefined, booths: Booth[], visited: Set<string>) {
  const interests = card?.interests ?? [];
  const wants = new Set(tokens(`${interests.join(' ')} ${card?.lookingFor ?? ''} ${card?.designation ?? ''}`));
  return booths
    .map((b) => {
      const set = new Set(tokens(boothText(b)));
      const hits = interests.filter((i) => tokens(i).some((w) => set.has(w)));
      const score = overlap([...wants], set) + hits.length * 2 + (visited.has(b.id) ? -3 : 0) + Math.random() * 0.3;
      const why = hits.length ? `Matches your interest in ${hits.slice(0, 2).join(' & ')}` : visited.has(b.id) ? 'You visited earlier' : 'Popular with visitors';
      return { b, score, why };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
}

// ---------- moderators: similar questions ----------
export function groupQuestions(qs: Question[], threshold = 0.5) {
  const groups: { lead: Question; items: Question[]; votes: number }[] = [];
  const sorted = [...qs].sort((a, b) => b.upvotes.length - a.upvotes.length);
  for (const q of sorted) {
    const g = groups.find((x) => similarity(x.lead.text, q.text) >= threshold);
    if (g) {
      g.items.push(q);
      g.votes += q.upvotes.length;
    } else groups.push({ lead: q, items: [q], votes: q.upvotes.length });
  }
  return groups.sort((a, b) => b.items.length + b.votes - (a.items.length + a.votes));
}

export async function summariseQuestions(qs: Question[]) {
  if (!qs.length) return 'No questions yet.';
  const text = await backend.aiChat([
    { role: 'system', content: 'Summarise audience questions for a speaker in 3 short bullet points (themes, most asked). Plain text.' },
    { role: 'user', content: qs.map((q) => `- ${q.text} (${q.upvotes.length} votes)`).join('\n') },
  ]);
  if (text) return text;
  const freq = new Map<string, number>();
  qs.forEach((q) => new Set(tokens(q.text)).forEach((w) => freq.set(w, (freq.get(w) ?? 0) + 1 + q.upvotes.length)));
  const themes = [...freq.entries()].filter(([w]) => w.length > 3).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([w]) => w);
  const top = [...qs].sort((a, b) => b.upvotes.length - a.upvotes.length)[0];
  return `• ${qs.length} questions; main themes: ${themes.join(', ') || '—'}\n• Most voted: “${top.text}” (${top.upvotes.length} votes)\n• ${groupQuestions(qs).filter((g) => g.items.length > 1).length} groups of similar questions`;
}

// ---------- copywriting ----------
export async function writeBoothCopy(b: Booth, eventName?: string) {
  const products = b.products.map((p) => p.name).join(', ');
  const text = await backend.aiChat([
    { role: 'system', content: 'Write a warm, specific 2-sentence booth description for a virtual expo. No hashtags, no emojis.' },
    { role: 'user', content: `Event: ${eventName}. Booth: ${b.name}. From: ${b.tagline}. Products: ${products}. Notes: ${b.description ?? ''}` },
  ]);
  if (text) return text.trim();
  const from = b.tagline ? ` from ${b.tagline}` : '';
  return `${b.name}${from} brings ${products ? `${products.toLowerCase()} and more` : 'its finest work'} straight from the makers. Explore the collection, watch the craft in action and send an enquiry for wholesale or custom orders.`;
}

// ---------- images ----------
export const STYLE_PRESETS: { id: string; label: string; prompt: string }[] = [
  { id: 'craft', label: 'Indian craft, festive', prompt: 'rich Indian handloom textures, marigold and deep magenta, warm festive lighting, elegant patterns' },
  { id: 'corporate', label: 'Modern corporate', prompt: 'clean modern corporate design, navy and white, soft gradients, geometric shapes, premium' },
  { id: 'tech', label: 'Tech / neon', prompt: 'futuristic technology, dark background, neon cyan and violet light trails, glowing grid' },
  { id: 'pastel', label: 'Minimal pastel', prompt: 'minimal pastel colours, soft shapes, airy, calm, modern illustration' },
  { id: 'luxury', label: 'Luxury gold', prompt: 'luxury black and gold, marble, soft spotlight, elegant, high-end' },
];

export interface ImageTarget {
  key: string;
  label: string;
  purpose: string;
  width: number;
  height: number;
  apply?: (m: MediaItem) => Promise<void>;
}

export function buildImagePrompt(theme: string, purpose: string, eventName?: string) {
  return `${purpose} for the virtual event "${eventName ?? ''}". Style: ${theme}. Professional event artwork, cohesive series, cinematic lighting, highly detailed, no text, no letters, no logos, no watermark`;
}

/** Pixel size for a screen, from its corners (in % of a 16:9 scene). */
export function sizeForCorners(c: { x: number; y: number }[]) {
  const w = Math.hypot(c[1].x - c[0].x, c[1].y - c[0].y) * 16;
  const h = Math.hypot(c[3].x - c[0].x, c[3].y - c[0].y) * 9;
  const ratio = Math.min(3, Math.max(0.4, w / Math.max(h, 1)));
  const round = (n: number) => Math.round(n / 16) * 16;
  return ratio >= 1 ? { width: 1280, height: round(1280 / ratio) } : { width: round(1280 * ratio), height: 1280 };
}
