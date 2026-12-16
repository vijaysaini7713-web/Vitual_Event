/**
 * Demo content so the platform is usable on first open.
 * Backgrounds are simple generated SVG rooms. Replace them from Admin → Scenes
 * with your real Blender renders (images or looping videos).
 */
import type { Booth, EventSettings, MediaItem, Profile, Scene, Session } from './types';

type Put = (col: string, item: { id: string }) => void;

const W = 1600;
const H = 900;
const enc = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

type Quad = [number, number][]; // 4 points in px TL,TR,BR,BL

function room(opts: {
  wallA: string;
  wallB: string;
  accent: string;
  title: string;
  screens?: Quad[];
  extra?: string;
}) {
  const vpX = W / 2;
  const vpY = 430;
  const floorLines = Array.from({ length: 17 }, (_, i) => {
    const x = -800 + i * 200;
    return `<line x1="${vpX}" y1="${vpY}" x2="${x}" y2="${H}" stroke="#ffffff22" stroke-width="2"/>`;
  }).join('');
  const hLines = [520, 580, 660, 760, 880]
    .map((y) => `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#ffffff18" stroke-width="2"/>`)
    .join('');
  const lights = Array.from({ length: 9 }, (_, i) => {
    const x = 160 + i * 160;
    return `<ellipse cx="${x}" cy="60" rx="46" ry="10" fill="#fff8" filter="url(#glow)"/>`;
  }).join('');
  const screens = (opts.screens ?? [])
    .map(
      (q) =>
        `<polygon points="${q.map((p) => p.join(',')).join(' ')}" fill="#111" stroke="${opts.accent}" stroke-width="8" stroke-linejoin="round"/>`,
    )
    .join('');
  return enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${opts.wallA}"/><stop offset="1" stop-color="${opts.wallB}"/></linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b2730"/><stop offset="1" stop-color="#0f0d12"/></linearGradient>
    <radialGradient id="spot" cx=".5" cy=".3" r=".7"><stop offset="0" stop-color="#ffffff30"/><stop offset="1" stop-color="#00000000"/></radialGradient>
    <filter id="glow"><feGaussianBlur stdDeviation="6"/></filter>
  </defs>
  <rect width="${W}" height="${vpY + 60}" fill="url(#wall)"/>
  <rect y="${vpY + 60}" width="${W}" height="${H - vpY - 60}" fill="url(#floor)"/>
  ${floorLines}${hLines}
  <rect width="${W}" height="120" fill="#00000055"/>${lights}
  <rect x="0" y="${vpY + 52}" width="${W}" height="10" fill="${opts.accent}"/>
  <rect width="${W}" height="${H}" fill="url(#spot)"/>
  ${screens}
  ${opts.extra ?? ''}
  <text x="${W / 2}" y="${vpY + 120}" text-anchor="middle" font-family="Georgia, serif" font-size="30" letter-spacing="10" fill="#ffffff55">${opts.title}</text>
</svg>`);
}

function poster(title: string, sub: string, a: string, b: string) {
  return enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
  <rect width="1280" height="720" fill="url(#g)"/>
  <circle cx="1100" cy="120" r="260" fill="#ffffff14"/><circle cx="160" cy="640" r="200" fill="#ffffff10"/>
  <text x="640" y="330" text-anchor="middle" font-family="Georgia, serif" font-size="92" fill="#fff">${title}</text>
  <text x="640" y="420" text-anchor="middle" font-family="Arial, sans-serif" font-size="38" letter-spacing="6" fill="#ffffffcc">${sub}</text>
</svg>`);
}

const area = (x: number, y: number, w: number, h: number) => ({ x: x + w / 2, y: y + h / 2, w, h });
const pct = (q: Quad) => q.map(([x, y]) => ({ x: (x / W) * 100, y: (y / H) * 100 })) as Scene['slots'][0]['corners'];

export function seedDemo(put: Put) {
  const t = new Date().toISOString();

  const settings: EventSettings = {
    id: 'main',
    name: 'Expo Virtual 2026',
    tagline: 'A celebration of crafts, ideas and people',
    brandColor: '#be185d',
    startSceneId: 'lobby',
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
  };
  put('settings', settings);

  // ---------- media ----------
  const media: MediaItem[] = [
    { id: 'm_welcome', name: 'Welcome poster', kind: 'image', url: poster('Expo Virtual 2026', '16 – 18 DECEMBER', '#831843', '#be185d'), tags: ['lobby'], createdAt: t },
    { id: 'm_promo', name: 'Promo loop (video)', kind: 'video', url: '/demo/promo.mp4', tags: ['video', 'lobby'], createdAt: t },
    { id: 'm_sponsor', name: 'Sponsor poster', kind: 'image', url: poster('Your Sponsor', 'PLATINUM PARTNER', '#1e3a8a', '#0ea5e9'), tags: ['sponsor'], createdAt: t },
    { id: 'm_keynote', name: 'Keynote poster', kind: 'image', url: poster('Keynote 11:00 AM', 'MAIN AUDITORIUM', '#14532d', '#16a34a'), tags: ['auditorium'], createdAt: t },
    { id: 'm_b1', name: 'Banarasi Handloom – brochure', kind: 'pdf', url: '/demo/brochure-banarasi.pdf', tags: ['brochure'], createdAt: t },
    { id: 'm_b2', name: 'Chanderi Cluster – brochure', kind: 'pdf', url: '/demo/brochure-chanderi.pdf', tags: ['brochure'], createdAt: t },
    { id: 'm_booth1', name: 'Banarasi booth poster', kind: 'image', url: poster('Banarasi Handloom', 'VARANASI · UTTAR PRADESH', '#7f1d1d', '#dc2626'), tags: ['booth'], createdAt: t },
    { id: 'm_booth2', name: 'Chanderi booth poster', kind: 'image', url: poster('Chanderi Cluster', 'MADHYA PRADESH', '#78350f', '#d97706'), tags: ['booth'], createdAt: t },
    { id: 'm_booth3', name: 'Kota Doria booth poster', kind: 'image', url: poster('Kota Doria', 'RAJASTHAN', '#164e63', '#0891b2'), tags: ['booth'], createdAt: t },
    { id: 'm_booth4', name: 'Self Help Group poster', kind: 'image', url: poster('Samarth SHG', 'WOMEN ARTISANS', '#4c1d95', '#7c3aed'), tags: ['booth'], createdAt: t },
  ];
  media.forEach((m) => put('media', m));

  // ---------- scenes ----------
  const lobbyCenter: Quad = [[560, 190], [1040, 190], [1040, 460], [560, 460]];
  const lobbyLeft: Quad = [[150, 170], [430, 205], [430, 440], [150, 470]];
  const lobbyRight: Quad = [[1170, 205], [1450, 170], [1450, 470], [1170, 440]];
  const arch = (x: number, label: string) =>
    `<path d="M${x - 90} 492 L${x - 90} 330 A90 90 0 0 1 ${x + 90} 330 L${x + 90} 492 Z" fill="#ffffff10" stroke="#ffffff55" stroke-width="6"/>
     <text x="${x}" y="315" text-anchor="middle" font-family="Arial" font-size="22" fill="#fff">${label}</text>`;

  const scenes: Scene[] = [
    {
      id: 'lobby',
      name: 'Lobby',
      inNav: true,
      navOrder: 1,
      backgroundKind: 'image',
      backgroundUrl: room({ wallA: '#5b1530', wallB: '#2a0a17', accent: '#f472b6', title: 'LOBBY', screens: [lobbyCenter, lobbyLeft, lobbyRight] }),
      hotspots: [
        { id: 'h1', label: 'Auditorium', x: 50, y: 62, style: 'pill', action: { type: 'scene', sceneId: 'auditorium' } },
        { id: 'h2', label: 'Exhibition Zone', x: 20, y: 66, style: 'pill', action: { type: 'scene', sceneId: 'hall' } },
        { id: 'h3', label: 'Networking Lounge', x: 80, y: 66, style: 'pill', action: { type: 'scene', sceneId: 'lounge' } },
        { id: 'h4', label: 'Resource Center', x: 33, y: 82, style: 'pulse', action: { type: 'scene', sceneId: 'resource' } },
        { id: 'h5', label: 'Help Desk', x: 67, y: 82, style: 'pulse', action: { type: 'scene', sceneId: 'helpdesk' } },
        { id: 'h6', label: 'Leaderboard', x: 50, y: 92, style: 'pulse', action: { type: 'leaderboard' } },
      ],
      slots: [
        { id: 's1', label: 'Main LED wall', corners: pct(lobbyCenter), mediaId: 'm_promo', fit: 'cover' },
        { id: 's2', label: 'Left screen', corners: pct(lobbyLeft), mediaId: 'm_welcome', fit: 'cover' },
        { id: 's3', label: 'Right screen', corners: pct(lobbyRight), mediaId: 'm_sponsor', fit: 'cover', clickAction: { type: 'media', mediaId: 'm_sponsor' } },
      ],
    },
    {
      id: 'auditorium',
      name: 'Auditorium',
      inNav: true,
      navOrder: 2,
      backgroundKind: 'image',
      backgroundUrl: room({
        wallA: '#3b0d1d',
        wallB: '#1b060e',
        accent: '#fbbf24',
        title: 'AUDITORIUM',
        screens: [[[420, 150], [1180, 150], [1180, 450], [420, 450]]],
        extra: Array.from({ length: 5 }, (_, r) =>
          Array.from({ length: 12 }, (_, c) => {
            const y = 600 + r * 60;
            const spread = 0.6 + r * 0.12;
            const x = W / 2 + (c - 5.5) * 105 * spread;
            return `<rect x="${x - 26}" y="${y}" width="52" height="34" rx="8" fill="#14532d" stroke="#ffffff33"/>`;
          }).join(''),
        ).join(''),
      }),
      hotspots: [
        { id: 'a1', label: 'Join Live Session', x: 50, y: 33, w: 47.5, h: 33, style: 'area', action: { type: 'stage' } },
        { id: 'a2', label: 'Join Live Session', x: 50, y: 56, style: 'pill', action: { type: 'stage' } },
      ],
      slots: [{ id: 'as1', label: 'Stage screen', corners: pct([[420, 150], [1180, 150], [1180, 450], [420, 450]]), mediaId: 'm_keynote', fit: 'cover' }],
    },
    {
      id: 'hall',
      name: 'Exhibition Zone',
      inNav: true,
      navOrder: 3,
      backgroundKind: 'image',
      backgroundUrl: room({
        wallA: '#f5e6d3',
        wallB: '#c9a27e',
        accent: '#9f1239',
        title: 'EXHIBITION ZONE',
        extra: [160, 520, 880, 1240]
          .map(
            (x) =>
              `<rect x="${x}" y="300" width="200" height="300" fill="#fff" stroke="#9f1239" stroke-width="6"/>
               <rect x="${x + 20}" y="320" width="160" height="120" fill="#111"/>
               <rect x="${x - 20}" y="600" width="240" height="60" fill="#9f1239"/>`,
          )
          .join(''),
      }),
      hotspots: [
        { id: 'b1', label: 'Banarasi Handloom', ...area(10, 33, 12.5, 40), style: 'area', action: { type: 'booth', boothId: 'booth_banarasi' } },
        { id: 'b2', label: 'Chanderi Cluster', ...area(32.5, 33, 12.5, 40), style: 'area', action: { type: 'booth', boothId: 'booth_chanderi' } },
        { id: 'b3', label: 'Kota Doria', ...area(55, 33, 12.5, 40), style: 'area', action: { type: 'booth', boothId: 'booth_kota' } },
        { id: 'b4', label: 'Samarth SHG', ...area(77.5, 33, 12.5, 40), style: 'area', action: { type: 'booth', boothId: 'booth_shg' } },
      ],
      slots: [
        { id: 'hs1', label: 'Booth 1 screen', corners: pct([[180, 320], [340, 320], [340, 440], [180, 440]]), mediaId: 'm_booth1', fit: 'cover' },
        { id: 'hs2', label: 'Booth 2 screen', corners: pct([[540, 320], [700, 320], [700, 440], [540, 440]]), mediaId: 'm_booth2', fit: 'cover' },
        { id: 'hs3', label: 'Booth 3 screen', corners: pct([[900, 320], [1060, 320], [1060, 440], [900, 440]]), mediaId: 'm_booth3', fit: 'cover' },
        { id: 'hs4', label: 'Booth 4 screen', corners: pct([[1260, 320], [1420, 320], [1420, 440], [1260, 440]]), mediaId: 'm_booth4', fit: 'cover' },
      ],
    },
    {
      id: 'lounge',
      name: 'Networking Lounge',
      inNav: true,
      navOrder: 4,
      backgroundKind: 'image',
      backgroundUrl: room({
        wallA: '#14532d',
        wallB: '#052e16',
        accent: '#facc15',
        title: 'NETWORKING LOUNGE',
        extra: [300, 700, 1100]
          .map((x) => `<rect x="${x}" y="560" width="220" height="70" rx="30" fill="#9f1239"/><circle cx="${x + 110}" cy="700" r="50" fill="#fde68a55"/>`)
          .join(''),
      }),
      hotspots: [{ id: 'l1', label: 'Group Chat', x: 50, y: 55, style: 'pill', action: { type: 'chat', room: 'lounge' } }],
      slots: [],
    },
    {
      id: 'resource',
      name: 'Resource Center',
      inNav: true,
      navOrder: 5,
      backgroundKind: 'image',
      backgroundUrl: room({
        wallA: '#1e1b4b',
        wallB: '#0b0a24',
        accent: '#a78bfa',
        title: 'RESOURCE CENTER',
        extra: `${arch(500, 'BROCHURES')}${arch(1100, 'VIDEO LIBRARY')}`,
      }),
      hotspots: [
        { id: 'r1', label: 'Company Brochures', x: 31, y: 45, style: 'pill', action: { type: 'library', tag: 'brochure', title: 'Company Brochures' } },
        { id: 'r2', label: 'Video Library', x: 69, y: 45, style: 'pill', action: { type: 'library', tag: 'video', title: 'Video Library' } },
      ],
      slots: [],
    },
    {
      id: 'helpdesk',
      name: 'Help Desk',
      inNav: true,
      navOrder: 6,
      backgroundKind: 'image',
      backgroundUrl: room({
        wallA: '#f1e4d4',
        wallB: '#cfb89c',
        accent: '#be185d',
        title: 'INFORMATION',
        extra: `<path d="M420 520 Q800 440 1180 520 L1180 640 Q800 560 420 640 Z" fill="#b08a5c" stroke="#7c5a32" stroke-width="6"/>
                <text x="800" y="580" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="40" fill="#fff">INFORMATION</text>`,
      }),
      hotspots: [{ id: 'd1', label: 'Chat with Help Desk', x: 50, y: 46, style: 'pill', action: { type: 'chat', room: 'helpdesk' } }],
      slots: [],
    },
  ];
  scenes.forEach((s) => put('scenes', s));

  // ---------- booths ----------
  const booths: Booth[] = [
    {
      id: 'booth_banarasi',
      name: 'Banarasi Handloom Cluster',
      tagline: 'Varanasi, Uttar Pradesh',
      description: 'Pure silk Banarasi sarees with zari work, handwoven by master weavers. Wholesale & custom orders.',
      brochureIds: ['m_b1'],
      videoIds: ['m_promo'],
      products: [
        { id: 'p1', name: 'Katan Silk Saree', price: '₹ 18,500', imageUrl: media[6].url, description: 'Handwoven, real zari' },
        { id: 'p2', name: 'Organza Dupatta', price: '₹ 4,200', imageUrl: media[6].url },
      ],
    },
    { id: 'booth_chanderi', name: 'Chanderi Handloom Cluster', tagline: 'Madhya Pradesh', description: 'Lightweight Chanderi cotton-silk.', brochureIds: ['m_b2'], videoIds: [], products: [] },
    { id: 'booth_kota', name: 'Kota Doria Cluster', tagline: 'Rajasthan', description: 'Fine chequered weave from Kaithoon.', brochureIds: [], videoIds: [], products: [] },
    { id: 'booth_shg', name: 'Samarth Self Help Group', tagline: 'Women artisans', description: 'Embroidery and home textiles.', brochureIds: [], videoIds: [], products: [] },
  ];
  booths.forEach((b) => put('booths', b));

  // ---------- people ----------
  const people: Profile[] = [
    { id: 'u_admin', name: 'Super Admin', email: 'admin@demo.com', role: 'superadmin', status: 'approved', createdAt: t, company: 'Organiser' },
    { id: 'u_mod', name: 'Meera (Moderator)', email: 'moderator@demo.com', role: 'moderator', status: 'approved', createdAt: t, company: 'Organiser' },
    { id: 'u_speaker', name: 'Dr. Rahul Sharma', email: 'speaker@demo.com', role: 'speaker', status: 'approved', createdAt: t, company: 'Textile Ministry', designation: 'Keynote Speaker' },
    { id: 'u_exhibitor', name: 'Ravi (Banarasi Booth)', email: 'exhibitor@demo.com', role: 'exhibitor', status: 'approved', boothId: 'booth_banarasi', createdAt: t, company: 'Banarasi Handloom' },
    { id: 'u_a1', name: 'Priya Verma', email: 'priya@demo.com', role: 'attendee', status: 'approved', createdAt: t, company: 'Fab Retail', city: 'Jaipur' },
    { id: 'u_a2', name: 'Amit Patel', email: 'amit@demo.com', role: 'attendee', status: 'approved', createdAt: t, company: 'Patel Exports', city: 'Surat' },
    { id: 'u_a3', name: 'Sana Khan', email: 'sana@demo.com', role: 'attendee', status: 'approved', createdAt: t, company: 'Design Studio', city: 'Delhi' },
    { id: 'u_a4', name: 'Neha Gupta', email: 'neha@demo.com', role: 'attendee', status: 'pending', createdAt: t, company: 'Boutique', city: 'Indore' },
  ];
  people.forEach((p) => put('profiles', p));

  // ---------- sessions ----------
  const sessions: Session[] = [
    {
      id: 'sess_keynote',
      title: 'Keynote: The Future of Indian Handloom',
      description: 'Opening keynote followed by audience Q&A.',
      status: 'scheduled',
      streamMode: 'livekit',
      speakerIds: ['u_speaker'],
      seatRows: 8,
      seatCols: 14,
      sourceLanguage: 'en',
      startsAt: t,
    },
  ];
  sessions.forEach((s) => put('sessions', s));
}
