/**
 * Demo content so the platform is usable on first open.
 * Venue backgrounds are Blender (Cycles) renders in /public/demo/scenes. Screen corners and touch-point
 * positions come from the same Blender cameras (sceneMeta.json), so screens line up exactly.
 * Replace everything from Admin → Scenes / Media library with your own renders.
 */
import type { Booth, Card, EventSettings, Hotspot, MediaItem, Profile, Quiz, Scene, ScreenSlot, Session } from './types';
import META from './sceneMeta.json';
import { HALL_BG } from './hall';
import { BOOTH_SCENES, venueScenes } from './venue';

type Put = (col: string, item: { id: string }) => void;
type Meta = { screens: Record<string, number[][]>; anchors: Record<string, number[]>; areas: Record<string, { x: number; y: number; w: number; h: number }> };
const M = META as Record<string, Meta>;

export const SEED_VERSION = 4;

const enc = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function poster(title: string, sub: string, a: string, b: string, opts: { portrait?: boolean; kicker?: string } = {}) {
  title = esc(title);
  sub = esc(sub);
  const [W, H] = opts.portrait ? [720, 1280] : [1280, 720];
  const cx = W / 2;
  const t = opts.portrait ? H * 0.46 : H * 0.48;
  return enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
    <radialGradient id="r" cx=".8" cy=".1" r=".9"><stop offset="0" stop-color="#ffffff" stop-opacity=".28"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
    <pattern id="p" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M18 0 L36 18 L18 36 L0 18Z" fill="none" stroke="#ffffff" stroke-opacity=".07" stroke-width="1.5"/></pattern>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/><rect width="${W}" height="${H}" fill="url(#p)"/><rect width="${W}" height="${H}" fill="url(#r)"/>
  <rect x="28" y="28" width="${W - 56}" height="${H - 56}" fill="none" stroke="#f5d08a" stroke-opacity=".55" stroke-width="2"/>
  ${opts.kicker ? `<text x="${cx}" y="${t - (opts.portrait ? 170 : 120)}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="${opts.portrait ? 30 : 26}" letter-spacing="8" fill="#f5d08a">${opts.kicker}</text>` : ''}
  <text x="${cx}" y="${t}" text-anchor="middle" font-family="Georgia, serif" font-size="${opts.portrait ? 86 : 96}" fill="#fff">${title.split('|')[0]}</text>
  ${title.includes('|') ? `<text x="${cx}" y="${t + (opts.portrait ? 100 : 105)}" text-anchor="middle" font-family="Georgia, serif" font-size="${opts.portrait ? 86 : 96}" fill="#fff">${title.split('|')[1]}</text>` : ''}
  <line x1="${cx - 70}" x2="${cx + 70}" y1="${t + (title.includes('|') ? 160 : 55)}" y2="${t + (title.includes('|') ? 160 : 55)}" stroke="#f5d08a" stroke-width="3"/>
  <text x="${cx}" y="${t + (title.includes('|') ? 215 : 110)}" text-anchor="middle" font-family="Arial, sans-serif" font-size="${opts.portrait ? 30 : 34}" letter-spacing="6" fill="#ffffffd0">${sub}</text>
</svg>`);
}

function research(title: string, author: string, hue: number) {
  title = esc(title);
  author = esc(author);
  const c1 = `hsl(${hue} 55% 22%)`;
  const c2 = `hsl(${hue} 60% 40%)`;
  return enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1200">
  <rect width="900" height="1200" fill="#fbfaf7"/><rect width="900" height="230" fill="${c1}"/>
  <text x="60" y="110" font-family="Georgia, serif" font-size="48" fill="#fff">${title}</text>
  <text x="60" y="170" font-family="Arial" font-size="24" fill="#ffffffcc">${author}</text>
  ${[0, 1, 2].map((i) => `<rect x="60" y="${280 + i * 300}" width="370" height="250" rx="10" fill="${c2}" opacity="${0.15 + i * 0.1}"/>
  ${Array.from({ length: 7 }, (_, j) => `<rect x="470" y="${290 + i * 300 + j * 32}" width="${330 - (j % 3) * 60}" height="12" rx="6" fill="#d6d3cd"/>`).join('')}`).join('')}
  <rect x="60" y="1150" width="780" height="4" fill="${c1}"/>
</svg>`);
}

const corners = (scene: string, label: string) => M[scene].screens[label].map(([x, y]) => ({ x, y })) as ScreenSlot['corners'];
const at = (scene: string, key: string) => {
  const [x, y] = M[scene].anchors[key];
  return { x: Math.min(90, Math.max(10, x)), y: Math.min(92, Math.max(8, y)) };
};
const areaOf = (scene: string, key: string) => M[scene].areas[key];

// Compare exact original artwork before updating existing browser demos.
export const previousPosters = (): Record<string, string> => ({
  m_welcome: poster('Craft Expo|Virtual 2026', '16 – 18 DECEMBER', '#4c0519', '#be185d', { kicker: 'WELCOME TO' }),
  m_totem_l: poster('Welcome', 'EXPLORE 60+ CLUSTERS', '#4c0519', '#9f1239', { portrait: true, kicker: 'CRAFT EXPO' }),
  m_totem_r: poster('Keynote|11:00 AM', 'MAIN AUDITORIUM', '#052e16', '#15803d', { portrait: true, kicker: 'TODAY' }),
  m_sponsor: poster('Your Sponsor', 'PLATINUM PARTNER', '#0c1e4a', '#0369a1', { kicker: 'POWERED BY' }),
  m_keynote: poster('The Future of|Indian Handloom', 'KEYNOTE · DR. RAHUL SHARMA', '#1c0a12', '#7f1d3a', { kicker: 'LIVE NOW' }),
  m_help: poster('How can we help?', 'CHAT WITH OUR TEAM 24×7', '#3b0764', '#be185d', { kicker: 'HELP DESK' }),
});

/** Exhibition hall: booths are arranged automatically in a front and back row (lib/hall.ts). */
export function hallScene(): Scene {
  return {
    id: 'hall', name: 'Exhibition Zone', inNav: true, navOrder: 3, backgroundKind: 'image', backgroundUrl: HALL_BG,
    boothLayout: { mode: 'auto', front: 5, back: 5 },
    hotspots: [{ id: 'b_find', label: 'Find exhibitors', x: 50, y: 90, style: 'pill', action: { type: 'hub', section: 'exhibitors' } }],
    slots: [],
  };
}

/** More clusters so the hall shows two full rows. */
export function extraBooths(): Booth[] {
  const b = (id: string, name: string, tagline: string, color: string, a: string, c: string, description: string, product: string, price: string): Booth => {
    const img = poster(name.replace(/ (\S+)$/, '|$1'), tagline.toUpperCase(), a, c, { kicker: 'CRAFT EXPO 2026' });
    return { id, name, tagline, color, bannerUrl: img, description, brochureIds: [], videoIds: [], products: [{ id: `${id}_p1`, name: product, price, imageUrl: img }] };
  };
  return [
    b('booth_bagru', 'Bagru Block Prints', 'Jaipur, Rajasthan', '#b45309', '#431407', '#c2410c', 'Natural-dye hand block printing on cotton by the Chhipa community.', 'Block-printed Dohar', '₹ 2,400'),
    b('booth_bluepottery', 'Jaipur Blue Pottery', 'Jaipur, Rajasthan', '#1d4ed8', '#172554', '#1d4ed8', 'Quartz-based blue pottery – vases, tiles and tableware.', 'Hand-painted Vase', '₹ 1,850'),
    b('booth_pashmina', 'Kashmir Pashmina', 'Srinagar, J&K', '#57534e', '#1c1917', '#78716c', 'Hand-spun, hand-woven Pashmina shawls with Sozni embroidery.', 'Sozni Pashmina Shawl', '₹ 24,000'),
    b('booth_dhokra', 'Dhokra Metal Craft', 'Bastar, Chhattisgarh', '#a16207', '#422006', '#a16207', 'Lost-wax cast brass figurines made by tribal artisans.', 'Dhokra Horse', '₹ 3,200'),
    b('booth_madhubani', 'Madhubani Art', 'Mithila, Bihar', '#dc2626', '#450a0a', '#b91c1c', 'Hand-painted Mithila art on paper, silk and home décor.', 'Madhubani Painting', '₹ 5,500'),
    b('booth_kantha', 'Kantha Embroidery', 'Bolpur, West Bengal', '#0f766e', '#042f2e', '#0f766e', 'Running-stitch Kantha on silk stoles and sarees.', 'Kantha Silk Stole', '₹ 3,900'),
  ];
}


// ---------- template for a new DIY event (3D venue with branding placeholders) ----------
/** Placeholder artwork that tells the organiser where their branding goes. */
export function brandingPlaceholder(kind: 'logo' | 'banner' | 'poster', color = '#be185d') {
  const portrait = kind === 'poster';
  const w = portrait ? 900 : 1600;
  const h = portrait ? 1600 : 900;
  const label = kind === 'logo' ? 'YOUR LOGO HERE' : kind === 'banner' ? 'YOUR BANNER HERE' : 'YOUR POSTER HERE';
  return enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="#111827"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/><rect x="${w * 0.06}" y="${h * 0.08}" width="${w * 0.88}" height="${h * 0.84}" rx="28" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="6" stroke-dasharray="26 18"/><text x="50%" y="${h / 2 - 10}" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="${portrait ? 78 : 92}" fill="#fff" letter-spacing="6">${label}</text><text x="50%" y="${h / 2 + 70}" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="${portrait ? 36 : 40}" fill="#fff" fill-opacity=".8">Admin → Scenes → click this screen → Change branding</text></svg>`);
}

/** The 3D venue (Blender renders) with every screen marked as a branding place. */
export function studioScenes(): Scene[] {
  const bg = (n: string) => `/demo/scenes/${n}.jpg`;
  const pill = (id: string, label: string, p: { x: number; y: number }, action: Hotspot['action'], style: Hotspot['style'] = 'pill'): Hotspot => ({ id, label, ...p, style, action });
  const areaHs = (id: string, label: string, a: { x: number; y: number; w: number; h: number }, action: Hotspot['action']): Hotspot => ({ id, label, ...a, style: 'area', action });
  const slot = (id: string, scene: string, label: string, branding: ScreenSlot['branding'], mediaId: string, clickAction?: Hotspot['action']): ScreenSlot => ({
    id, label, corners: corners(scene, label), mediaId, fit: 'cover', branding, ...(clickAction ? { clickAction } : {}),
  });
  return [
    {
      id: 'lobby', name: 'Lobby', inNav: true, navOrder: 1, backgroundKind: 'image', backgroundUrl: bg('lobby'),
      hotspots: [
        pill('h_aud', 'Auditorium', at('lobby', 'auditorium'), { type: 'scene', sceneId: 'auditorium' }),
        pill('h_hall', 'Exhibition Zone', at('lobby', 'hall'), { type: 'scene', sceneId: 'hall' }),
        pill('h_lounge', 'Networking Lounge', at('lobby', 'lounge'), { type: 'scene', sceneId: 'lounge' }),
        pill('h_help', 'Help Desk', at('lobby', 'helpdesk'), { type: 'scene', sceneId: 'helpdesk' }, 'pulse'),
        pill('h_res', 'Resource Center', at('lobby', 'resource'), { type: 'scene', sceneId: 'resource' }, 'pulse'),
        pill('h_lb', 'Leaderboard', at('lobby', 'leaderboard'), { type: 'leaderboard' }, 'pulse'),
      ],
      slots: [
        slot('s_main', 'lobby', 'Main LED wall', 'banner', 'm_brand_banner'),
        slot('s_tl', 'lobby', 'Left totem', 'poster', 'm_brand_poster'),
        slot('s_tr', 'lobby', 'Right totem', 'logo', 'm_brand_poster', { type: 'stage' }),
      ],
    },
    {
      id: 'auditorium', name: 'Auditorium', inNav: true, navOrder: 2, backgroundKind: 'image', backgroundUrl: bg('auditorium'),
      hotspots: [
        areaHs('a_screen', 'Join Live Session', areaOf('auditorium', 'screen'), { type: 'stage' }),
        pill('a_agenda', 'Agenda', { x: 50, y: 84 }, { type: 'hub', section: 'agenda' }, 'pulse'),
      ],
      slots: [
        slot('as1', 'auditorium', 'Stage screen', 'banner', 'm_brand_banner'),
        slot('as2', 'auditorium', 'Left screen', 'logo', 'm_brand_logo'),
        slot('as3', 'auditorium', 'Right screen', 'logo', 'm_brand_logo'),
      ],
    },
    hallScene(),
    {
      id: 'lounge', name: 'Networking Lounge', inNav: true, navOrder: 4, backgroundKind: 'image', backgroundUrl: bg('lounge'),
      hotspots: [
        pill('l_tables', 'Networking Tables', { x: 50, y: 72 }, { type: 'tables' }),
        pill('l_chat', 'Group Chat', at('lounge', 'chat'), { type: 'chat', room: 'lounge' }, 'pulse'),
        pill('l_ai', 'AI Matchmaking', { x: 22, y: 62 }, { type: 'hub', section: 'people' }, 'pulse'),
        pill('l_cards', 'Business Cards', { x: 78, y: 62 }, { type: 'hub', section: 'people' }, 'pulse'),
      ],
      slots: [slot('ls1', 'lounge', 'Lounge screen', 'banner', 'm_brand_banner')],
    },
    {
      id: 'resource', name: 'Resource Center', inNav: true, navOrder: 5, backgroundKind: 'image', backgroundUrl: bg('resource'),
      hotspots: [
        pill('r_b', 'Brochures', at('resource', 'brochures'), { type: 'library', tag: 'brochure', title: 'Brochures' }),
        pill('r_v', 'Video Library', at('resource', 'videos'), { type: 'library', tag: 'video', title: 'Video Library' }),
        pill('r_bc', 'My Briefcase', { x: 50, y: 86 }, { type: 'hub', section: 'briefcase' }, 'pulse'),
      ],
      slots: [
        slot('rs1', 'resource', 'Brochures kiosk', 'poster', 'm_brand_poster', { type: 'library', tag: 'brochure', title: 'Brochures' }),
        slot('rs2', 'resource', 'Video kiosk', 'poster', 'm_brand_poster', { type: 'library', tag: 'video', title: 'Video Library' }),
      ],
    },
    {
      id: 'helpdesk', name: 'Help Desk', inNav: true, navOrder: 6, backgroundKind: 'image', backgroundUrl: bg('helpdesk'),
      hotspots: [
        pill('d1', 'Chat with Help Desk', at('helpdesk', 'desk'), { type: 'chat', room: 'helpdesk' }),
        pill('d2', 'FAQs', { x: 30, y: 72 }, { type: 'hub', section: 'help' }, 'pulse'),
        pill('d3', 'Feedback & Quiz', { x: 70, y: 72 }, { type: 'hub', section: 'quiz' }, 'pulse'),
      ],
      slots: [slot('ds1', 'helpdesk', 'Help desk screen', 'logo', 'm_brand_logo')],
    },
    boothTemplateScene(),
  ];
}

/** Everything a brand-new event starts with. */
export function newEventContent(name: string, tagline: string, brandColor: string, sample: boolean) {
  const t = new Date().toISOString();
  const settings: EventSettings = {
    id: 'main', name, tagline, brandColor, startSceneId: 'lobby', entry: 'list',
    requireApproval: false, allowSelfRegister: false, leaderboardEnabled: true,
    privacyNotice: 'We record your attendance and activity during this event for reports and certificates.',
    translationLanguages: ['en', 'hi'],
    attention: { enabled: true, idleMinMinutes: 4, idleMaxMinutes: 7, responseSeconds: 45, maxPings: 3, strictLogout: false },
    certificate: { enabled: true, minPercent: 60, title: 'Certificate of Participation', body: 'This is to certify that {name} attended "{session}" at {event} for {minutes} minutes.' },
    faqs: [
      { q: 'How do I visit a booth?', a: 'Open the Exhibition Zone and click a booth. Use Chat, Book meeting or Enquire to connect.' },
      { q: 'How do I ask the speaker a question?', a: 'In a live session use Q&A, or press “Raise hand” and “Speak now” when the speaker allows you.' },
      { q: 'How do I get my certificate?', a: 'After a session ends, open your profile menu (top right) → Certificate.' },
    ],
    loungeTables: 6,
    tableSeats: 6,
    ai: { concierge: true, matchmaking: true, theme: '' },
  } as EventSettings;
  const media: MediaItem[] = [
    { id: 'm_brand_logo', name: 'Branding – logo place', kind: 'image', url: brandingPlaceholder('logo', brandColor), tags: ['branding'], createdAt: t },
    { id: 'm_brand_banner', name: 'Branding – banner place', kind: 'image', url: brandingPlaceholder('banner', brandColor), tags: ['branding'], createdAt: t },
    { id: 'm_brand_poster', name: 'Branding – poster place', kind: 'image', url: brandingPlaceholder('poster', brandColor), tags: ['branding'], createdAt: t },
  ];
  const palette = ['#be185d', '#0891b2', '#d97706', '#7c3aed', '#16a34a', '#dc2626'];
  const booths: Booth[] = sample
    ? ['Exhibitor One', 'Exhibitor Two', 'Exhibitor Three', 'Exhibitor Four'].map((n, i) => ({
        id: `booth_${i + 1}`, name: n, tagline: 'Your tagline here', color: palette[i],
        description: 'Tell visitors who you are and what you offer. Edit this booth in Admin → Booths.',
        bannerUrl: brandingPlaceholder('banner', palette[i]), brochureIds: [], videoIds: [], products: [],
      }))
    : [];
  const sessions: Session[] = sample
    ? [{
        id: 'sess_open', title: 'Opening keynote', description: 'Welcome to the event.', speakerIds: [], status: 'scheduled',
        streamMode: 'livekit', seatRows: 8, seatCols: 12, sourceLanguage: 'en', startsAt: new Date(Date.now() + 86400000).toISOString(),
      }]
    : [];
  return { settings, scenes: studioScenes(), media, booths, sessions };
}

export function seedDemo(put: Put) {
  const t = new Date().toISOString();
  const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

  const settings: EventSettings = {
    id: 'main',
    name: 'Craft Expo Virtual 2026',
    tagline: 'India’s handloom & handicraft clusters – live, interactive, from anywhere',
    brandColor: '#be185d',
    startSceneId: 'entrance',
    heroImageUrl: '/demo/venue/entrance.jpg',
    requireApproval: false,
    allowSelfRegister: true,
    privacyNotice:
      'To run this event we record your attendance and activity (zones visited, sessions attended, responses to attention checks). Organisers use it for reports and certificates.',
    leaderboardEnabled: true,
    translationLanguages: ['en', 'hi', 'mr', 'gu', 'ta', 'bn'],
    attention: { enabled: true, idleMinMinutes: 4, idleMaxMinutes: 7, responseSeconds: 45, maxPings: 3, strictLogout: false },
    certificate: {
      enabled: true,
      minPercent: 60,
      title: 'Certificate of Participation',
      body: 'This is to certify that {name} attended "{session}" at {event} for {minutes} minutes.',
    },
    faqs: [
      { q: 'How do I connect with exhibitors?', a: 'Open the Exhibition Zone, click a booth and use “Chat”, “Book meeting” or the purchase enquiry form. You can also search booths in the Exhibitor finder.' },
      { q: 'How do I ask the speaker a question by voice?', a: 'In a live session press “Raise hand”. When the speaker allows you, press “Speak now” (or hold the Space bar) and talk.' },
      { q: 'Can I listen in Hindi?', a: 'Yes. On the live stage choose your language at the top. Subtitles appear in that language, and you can turn on the AI voice.' },
      { q: 'Why do I get “Are you still listening?” pop-ups?', a: 'They confirm attendance for certificates. Just click “Yes, I’m here”.' },
      { q: 'How do I get my certificate?', a: 'After a session ends, open your profile menu (top right) → Certificate.' },
    ],
    interestOptions: ['Handloom', 'Silk', 'Cotton', 'Exports', 'Retail', 'E-commerce', 'Design', 'Sustainability', 'Women entrepreneurs', 'Government schemes', 'Wholesale', 'Home décor'],
    loungeTables: 8,
    tableSeats: 6,
  };
  put('settings', settings);

  // ---------- media ----------
  const media: MediaItem[] = [
    { id: 'm_promo', name: 'Promo loop (video)', kind: 'video', url: '/demo/promo.mp4', tags: ['video', 'lobby'], createdAt: t },
    { id: 'm_welcome', name: 'Welcome poster', kind: 'image', url: poster('Craft Expo|Virtual 2026', 'INDIAN HANDLOOM & CRAFTS', '#4c0519', '#be185d', { kicker: 'WELCOME TO' }), tags: ['lobby'], createdAt: t },
    { id: 'm_totem_l', name: 'Totem – Welcome', kind: 'image', url: poster('Welcome', 'EXPLORE THE EXPO', '#4c0519', '#9f1239', { portrait: true, kicker: 'CRAFT EXPO' }), tags: ['lobby'], createdAt: t },
    { id: 'm_totem_r', name: 'Totem – Keynote', kind: 'image', url: poster('Opening|Keynote', 'MAIN AUDITORIUM', '#052e16', '#15803d', { portrait: true, kicker: 'TODAY' }), tags: ['lobby'], createdAt: t },
    { id: 'm_sponsor', name: 'Sponsor poster', kind: 'image', url: poster('Craft Collective', 'PLATINUM PARTNER', '#0c1e4a', '#0369a1', { kicker: 'POWERED BY' }), tags: ['sponsor'], createdAt: t },
    { id: 'm_keynote', name: 'Keynote stage poster', kind: 'image', url: poster('The Future of|Indian Handloom', 'KEYNOTE · DR. RAHUL SHARMA', '#1c0a12', '#7f1d3a', { kicker: 'KEYNOTE' }), tags: ['auditorium'], createdAt: t },
    { id: 'm_lounge', name: 'Lounge screen', kind: 'image', url: poster('Meet. Talk.|Collaborate.', 'NETWORKING TABLES OPEN', '#1e3b32', '#0f766e', { kicker: 'NETWORKING LOUNGE' }), tags: ['lounge'], createdAt: t },
    { id: 'm_help', name: 'Help desk screen', kind: 'image', url: poster('How can we help?', 'CHAT WITH OUR TEAM', '#3b0764', '#be185d', { kicker: 'HELP DESK' }), tags: ['helpdesk'], createdAt: t },
    { id: 'm_kiosk_b', name: 'Kiosk – Brochures', kind: 'image', url: poster('Brochures', 'DOWNLOAD & SAVE', '#2e1065', '#6d28d9'), tags: ['resource'], createdAt: t },
    { id: 'm_kiosk_v', name: 'Kiosk – Videos', kind: 'image', url: poster('Video Library', 'WATCH ON DEMAND', '#0c1e4a', '#4338ca'), tags: ['resource'], createdAt: t },
    { id: 'm_b1', name: 'Banarasi Handloom – brochure', kind: 'pdf', url: '/demo/brochure-banarasi.pdf', tags: ['brochure'], createdAt: t },
    { id: 'm_b2', name: 'Chanderi Cluster – brochure', kind: 'pdf', url: '/demo/brochure-chanderi.pdf', tags: ['brochure'], createdAt: t },
    { id: 'm_booth1', name: 'Banarasi booth screen', kind: 'image', url: poster('Banarasi Handloom', 'VARANASI · UTTAR PRADESH', '#4c0519', '#be185d'), tags: ['booth'], createdAt: t },
    { id: 'm_booth2', name: 'Chanderi booth screen', kind: 'image', url: poster('Chanderi Cluster', 'MADHYA PRADESH', '#78350f', '#d97706'), tags: ['booth'], createdAt: t },
    { id: 'm_booth3', name: 'Kota Doria booth screen', kind: 'image', url: poster('Kota Doria', 'RAJASTHAN', '#164e63', '#0891b2'), tags: ['booth'], createdAt: t },
    { id: 'm_booth4', name: 'Samarth SHG booth screen', kind: 'image', url: poster('Samarth SHG', 'WOMEN ARTISANS', '#3b0764', '#7c3aed'), tags: ['booth'], createdAt: t },
    { id: 'm_p1', name: 'E-poster: Natural dyes in Bagru prints', kind: 'image', url: research('Natural Dyes in Bagru', 'A. Mehta · NIFT Jaipur', 20), tags: ['poster'], createdAt: t },
    { id: 'm_p2', name: 'E-poster: Digital markets for weavers', kind: 'image', url: research('Digital Markets for Weavers', 'R. Iyer · IIM Bangalore', 200), tags: ['poster'], createdAt: t },
    { id: 'm_p3', name: 'E-poster: GI tags & artisan income', kind: 'image', url: research('GI Tags & Artisan Income', 'S. Khan · JNU', 330), tags: ['poster'], createdAt: t },
    { id: 'm_p4', name: 'E-poster: Solar looms in Assam', kind: 'image', url: research('Solar Looms in Assam', 'P. Bora · IIT Guwahati', 120), tags: ['poster'], createdAt: t },
  ];
  media.forEach((m) => put('media', m));

  // ---------- scenes (Blender renders + projected screens/anchors) ----------
  const bg = (n: string) => `/demo/scenes/${n}.jpg`;
  const pill = (id: string, label: string, p: { x: number; y: number }, action: Hotspot['action'], style: Hotspot['style'] = 'pill'): Hotspot => ({ id, label, ...p, style, action });
  const areaHs = (id: string, label: string, a: { x: number; y: number; w: number; h: number }, action: Hotspot['action']): Hotspot => ({ id, label, ...a, style: 'area', action });

  // the organiser's venue images with touch points (lib/venue.ts); the Blender booth template stays for new booths
  const scenes: Scene[] = [...venueScenes(), boothTemplateScene()];
  scenes.forEach((s) => put('scenes', s));

  // ---------- booths ----------
  const booths: Booth[] = [
    {
      id: 'booth_banarasi', color: '#be185d', name: 'Banarasi Handloom Cluster', tagline: 'Varanasi, Uttar Pradesh',
      description: 'Pure silk Banarasi sarees with zari work, handwoven by master weavers. Wholesale & custom orders, GI-tagged.',
      bannerUrl: '/demo/craft/silk.jpg',
      brochureIds: ['m_b1'], videoIds: ['m_promo'],
      products: [
        { id: 'p1', name: 'Katan Silk Saree', price: '₹ 18,500', imageUrl: '/demo/craft/silk.jpg', description: 'Handwoven, real zari' },
        { id: 'p2', name: 'Organza Dupatta', price: '₹ 4,200', imageUrl: '/demo/craft/organza.jpg', description: 'Lightweight, festive' },
      ],
    },
    { id: 'booth_chanderi', color: '#d97706', name: 'Chanderi Handloom Cluster', tagline: 'Madhya Pradesh', bannerUrl: '/demo/craft/chanderi.jpg', description: 'Lightweight Chanderi cotton-silk with traditional butis.', brochureIds: ['m_b2'], videoIds: [], products: [{ id: 'p3', name: 'Chanderi Saree', price: '₹ 6,800', imageUrl: '/demo/craft/chanderi.jpg' }] },
    { id: 'booth_kota', color: '#0891b2', name: 'Kota Doria Cluster', tagline: 'Rajasthan', bannerUrl: '/demo/craft/kota.jpg', description: 'Fine chequered khat weave from Kaithoon.', brochureIds: [], videoIds: [], products: [{ id: 'p4', name: 'Kota Doria Saree', price: '₹ 3,600', imageUrl: '/demo/craft/kota.jpg', description: 'Teal khat weave with a gold border' }] },
    { id: 'booth_shg', color: '#7c3aed', name: 'Samarth Self Help Group', tagline: 'Women artisans', bannerUrl: '/demo/craft/cushion.jpg', description: 'Embroidery, home textiles and gifting by 120 women artisans.', brochureIds: [], videoIds: [], products: [{ id: 'p5', name: 'Embroidered Cushion Cover', price: '₹ 950', imageUrl: '/demo/craft/cushion.jpg', description: 'Floral embroidery on cotton' }] },
  ];
  booths.forEach((b) => put('booths', { ...b, sceneId: BOOTH_SCENES[b.id] ?? b.sceneId } as Booth));
  // guest list: these emails can enter (the first time they enter, their profile is created)
  put('invites', { id: 'guest@demo.com', name: 'Guest Visitor', role: 'attendee', createdAt: t } as never);
  put('invites', { id: 'rohit@demo.com', name: 'Rohit Mehra', role: 'attendee', createdAt: t } as never);

  // ---------- people ----------
  const people: Profile[] = [
    { id: 'u_admin', name: 'Super Admin', email: 'admin@demo.com', role: 'superadmin', status: 'approved', createdAt: t, company: 'Organiser' },
    { id: 'u_mod', name: 'Meera (Moderator)', email: 'moderator@demo.com', role: 'moderator', status: 'approved', createdAt: t, company: 'Organiser' },
    { id: 'u_speaker', name: 'Dr. Rahul Sharma', email: 'speaker@demo.com', role: 'speaker', status: 'approved', createdAt: t, company: 'Textile Ministry', designation: 'Keynote Speaker' },
    { id: 'u_speaker2', name: 'Anita Desai', email: 'anita@demo.com', role: 'speaker', status: 'approved', createdAt: t, company: 'Craft Council', designation: 'Director' },
    { id: 'u_exhibitor', name: 'Ravi (Banarasi Booth)', email: 'exhibitor@demo.com', role: 'exhibitor', status: 'approved', boothId: 'booth_banarasi', createdAt: t, company: 'Banarasi Handloom' },
    { id: 'u_a1', name: 'Priya Verma', email: 'priya@demo.com', role: 'attendee', status: 'approved', createdAt: t, company: 'Fab Retail', city: 'Jaipur', designation: 'Buyer' },
    { id: 'u_a2', name: 'Amit Patel', email: 'amit@demo.com', role: 'attendee', status: 'approved', createdAt: t, company: 'Patel Exports', city: 'Surat', designation: 'Founder' },
    { id: 'u_a3', name: 'Sana Khan', email: 'sana@demo.com', role: 'attendee', status: 'approved', createdAt: t, company: 'Design Studio', city: 'Delhi', designation: 'Designer' },
    { id: 'u_a4', name: 'Neha Gupta', email: 'neha@demo.com', role: 'attendee', status: 'pending', createdAt: t, company: 'Boutique', city: 'Indore' },
  ];
  people.forEach((p) => put('profiles', p));

  const card = (p: Profile, interests: string[], extra: Partial<Card> = {}): Card => ({
    id: p.id, name: p.name, company: p.company, designation: p.designation, city: p.city, interests, role: p.role, visible: true, updatedAt: t, ...extra,
  });
  [
    card(people[2], ['Handloom', 'Government schemes', 'Exports'], { bio: 'Joint Secretary (Textiles). 20 years in handloom policy and cluster development.' }),
    card(people[3], ['Design', 'Sustainability', 'Women entrepreneurs'], { bio: 'Director, Craft Council. Works with 300+ artisan groups on design and market access.' }),
    card(people[4], ['Silk', 'Wholesale', 'Exports'], { bio: 'Third-generation Banarasi weaver family business.', lookingFor: 'retail buyers, exporters' }),
    card(people[5], ['Retail', 'Silk', 'E-commerce'], { lookingFor: 'silk suppliers, wholesale sarees' }),
    card(people[6], ['Exports', 'Cotton', 'Wholesale'], { lookingFor: 'cotton weavers, export partners' }),
    card(people[7], ['Design', 'Sustainability', 'Home décor'], { lookingFor: 'natural dye artisans, collaborations' }),
  ].forEach((c) => put('cards', c));

  // ---------- sessions ----------
  const sessions: Session[] = [
    { id: 'sess_keynote', title: 'Keynote: The Future of Indian Handloom', description: 'Opening keynote followed by audience Q&A.', status: 'scheduled', streamMode: 'livekit', speakerIds: ['u_speaker'], seatRows: 8, seatCols: 14, sourceLanguage: 'en', startsAt: inHours(0.25) },
    { id: 'sess_panel', title: 'Panel: Taking Crafts Online', description: 'E-commerce, Instagram and export marketplaces for artisan clusters.', status: 'scheduled', streamMode: 'livekit', speakerIds: ['u_speaker2', 'u_speaker'], seatRows: 6, seatCols: 12, sourceLanguage: 'en', startsAt: inHours(3) },
    { id: 'sess_design', title: 'Workshop: Natural Dyes & Sustainable Design', description: 'Hands-on session with designers and dyers.', status: 'scheduled', streamMode: 'livekit', speakerIds: ['u_speaker2'], seatRows: 6, seatCols: 10, sourceLanguage: 'hi', startsAt: inHours(26) },
  ];
  sessions.forEach((s) => put('sessions', s));

  // ---------- quiz & feedback ----------
  const quizzes: Quiz[] = [
    {
      id: 'quiz_craft', title: 'Craft Quiz – know your weaves!', kind: 'quiz', status: 'open', createdAt: t,
      questions: [
        { q: 'Banarasi sarees come from which city?', type: 'choice', options: ['Varanasi', 'Kanchipuram', 'Surat'], correct: 0 },
        { q: 'Chanderi weaving belongs to which state?', type: 'choice', options: ['Rajasthan', 'Madhya Pradesh', 'Odisha'], correct: 1 },
        { q: 'Kota Doria is known for its…', type: 'choice', options: ['Chequered “khat” weave', 'Ikat dyeing', 'Block printing'], correct: 0 },
      ],
    },
    {
      id: 'fb_event', title: 'How is the virtual expo?', kind: 'feedback', status: 'open', createdAt: t,
      questions: [{ q: 'Overall experience', type: 'rating' }, { q: 'Ease of finding exhibitors', type: 'rating' }, { q: 'What should we improve?', type: 'text' }],
    },
  ];
  quizzes.forEach((q) => put('quizzes', q));
}

/** Single-booth 3D view used for every booth; its panels are filled with that booth's branding. */
export function boothTemplateScene(): Scene {
  const pin = (id: string, label: string, key: string, tab: import('./types').BoothTab, style: Hotspot['style'] = 'pill'): Hotspot => ({ id, label, ...at('booth', key), style, action: { type: 'boothTab', tab } });
  return {
    id: 'booth_template',
    name: 'Booth (template)',
    inNav: false,
    navOrder: 99,
    backgroundKind: 'image',
    backgroundUrl: '/demo/scenes/booth.jpg',
    hotspots: [
      { id: 'bt_about', label: 'About us', x: 29.3, y: 50, style: 'pill', action: { type: 'boothTab', tab: 'about' } },
      pin('bt_video', 'Watch videos', 'video', 'videos'),
      pin('bt_products', 'Products', 'products', 'products'),
      pin('bt_chat', 'Talk to us', 'chat', 'chat'),
      pin('bt_enquire', 'Enquiry', 'enquire', 'lead'),
      pin('bt_brochures', 'Brochures', 'brochures', 'brochures'),
      pin('bt_meet', 'Book a meeting', 'meeting', 'meet'),
    ],
    slots: [
      { id: 'bs_header', label: 'Header', bind: 'header', corners: corners('booth', 'Header'), fit: 'cover' },
      { id: 'bs_brand', label: 'Brand panel', bind: 'brand', corners: corners('booth', 'Brand panel'), fit: 'cover' },
      { id: 'bs_video', label: 'Video wall', bind: 'video', corners: corners('booth', 'Video wall'), fit: 'cover', clickAction: { type: 'boothTab', tab: 'videos' } },
      { id: 'bs_counter', label: 'Counter front', bind: 'counter', corners: corners('booth', 'Counter front'), fit: 'cover' },
    ],
  };
}
