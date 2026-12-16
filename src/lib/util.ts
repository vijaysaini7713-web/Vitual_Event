import type { ActivityEvent, Profile, Role } from './types';

export const uid = (prefix = '') =>
  prefix + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

export const nowIso = () => new Date().toISOString();

export const isMobile = () =>
  typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

export const isStaff = (role?: Role) => role === 'superadmin' || role === 'moderator';
export const canManageContent = (role?: Role) => role === 'superadmin';
export const canModerate = (role?: Role) => role === 'superadmin' || role === 'moderator';

export function fmtTime(iso?: string | number) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString(undefined, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function fmtDuration(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${r}s`;
  return `${r}s`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}

export function colorFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
  return `hsl(${h} 65% 45%)`;
}

export function hexToRgbTriplet(hex: string) {
  const m = hex.replace('#', '').match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return '190 24 93';
  return `${parseInt(m[1], 16)} ${parseInt(m[2], 16)} ${parseInt(m[3], 16)}`;
}

export function darken(hex: string, amt = 0.25) {
  const t = hexToRgbTriplet(hex).split(' ').map(Number);
  return t.map((v) => Math.round(v * (1 - amt))).join(' ');
}

export function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  if (!rows.length) rows = [{}];
  const headers = Array.from(rows.reduce((s, r) => { Object.keys(r).forEach((k) => s.add(k)); return s; }, new Set<string>()));
  const esc = (v: unknown) => {
    const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n');
  downloadBlob(filename, new Blob([csv], { type: 'text/csv' }));
}

export function downloadBlob(filename: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let cur: string[] = [];
  let field = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { cur.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      cur.push(field); rows.push(cur); cur = []; field = '';
    } else field += c;
  }
  if (field || cur.length) { cur.push(field); rows.push(cur); }
  const [head, ...rest] = rows.filter((r) => r.some((c) => c.trim()));
  if (!head) return [];
  const keys = head.map((h) => h.trim().toLowerCase());
  return rest.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}

// ---------- Gamification ----------
export const POINTS: Partial<Record<ActivityEvent['type'], number>> = {
  scene_enter: 2,
  open_media: 2,
  open_booth: 3,
  lead_submit: 10,
  stage_join: 5,
  question: 5,
  poll_vote: 3,
  chat: 1,
  ping_answered: 1,
  quiz_submit: 5,
  feedback_submit: 5,
  poster_vote: 2,
  connect: 3,
  meeting_request: 5,
  table_join: 3,
};

export const POINT_LABELS: Record<string, string> = {
  scene_enter: 'Visit a new zone',
  open_booth: 'Visit a booth',
  open_media: 'Open a brochure or video',
  lead_submit: 'Send a purchase enquiry',
  stage_join: 'Join a live session',
  question: 'Ask a question',
  poll_vote: 'Vote in a poll',
  quiz_submit: 'Take a quiz (+1 per correct answer)',
  feedback_submit: 'Give feedback',
  poster_vote: 'Vote for an e-poster',
  connect: 'Exchange a business card',
  meeting_request: 'Book a meeting',
  table_join: 'Join a networking table',
  chat: 'Chat message',
  ping_answered: 'Answer an attendance check',
};

/** Points: repeated scene/booth/media visits only count once per target. */
export function computeLeaderboard(events: ActivityEvent[], profiles: Profile[]) {
  const seen = new Set<string>();
  const pts = new Map<string, number>();
  for (const e of events) {
    const p = POINTS[e.type];
    if (!p) continue;
    if (['scene_enter', 'open_booth', 'open_media', 'stage_join', 'quiz_submit', 'feedback_submit', 'poster_vote', 'table_join'].includes(e.type)) {
      const k = `${e.userId}|${e.type}|${e.sceneId ?? ''}|${e.targetId ?? ''}`;
      if (seen.has(k)) continue;
      seen.add(k);
    }
    pts.set(e.userId, (pts.get(e.userId) ?? 0) + p + (e.type === 'quiz_submit' ? Number(e.meta?.score ?? 0) : 0));
  }
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return [...pts.entries()]
    .map(([userId, points]) => ({ userId, points, name: byId.get(userId)?.name ?? 'Guest', company: byId.get(userId)?.company }))
    .filter((r) => byId.get(r.userId)?.role === 'attendee' || !byId.get(r.userId))
    .sort((a, b) => b.points - a.points);
}

export const LANGS: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  bn: 'Bengali',
  ta: 'Tamil',
  te: 'Telugu',
  mr: 'Marathi',
  gu: 'Gujarati',
  kn: 'Kannada',
  ml: 'Malayalam',
  pa: 'Punjabi',
  ur: 'Urdu',
  ar: 'Arabic',
  fr: 'French',
  de: 'German',
  es: 'Spanish',
  ja: 'Japanese',
  zh: 'Chinese',
};

export const SPEECH_LOCALE: Record<string, string> = {
  en: 'en-IN', hi: 'hi-IN', bn: 'bn-IN', ta: 'ta-IN', te: 'te-IN', mr: 'mr-IN', gu: 'gu-IN', kn: 'kn-IN',
  ml: 'ml-IN', pa: 'pa-IN', ur: 'ur-IN', ar: 'ar-SA', fr: 'fr-FR', de: 'de-DE', es: 'es-ES', ja: 'ja-JP', zh: 'zh-CN',
};
