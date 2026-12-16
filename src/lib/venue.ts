/**
 * Craft Expo venue: the organiser's images (public/demo/venue) with touch points placed on them.
 * Positions are % of the 16:9 image (x from the left, y from the top; areas use their centre).
 * Everything can be moved later in Admin → Scenes.
 */
import type { Hotspot, Scene } from './types';

const img = (n: string) => `/demo/venue/${n}.jpg`;
const pill = (id: string, label: string, x: number, y: number, action: Hotspot['action'], style: Hotspot['style'] = 'pill'): Hotspot => ({ id, label, x, y, style, action });
const area = (id: string, label: string, x: number, y: number, w: number, h: number, action: Hotspot['action']): Hotspot => ({ id, label, x, y, w, h, style: 'area', action });

/** Single-booth view: the same touch points on every booth photo, placed per photo. */
interface BoothSpots {
  header: [number, number];
  screen: [number, number, number, number]; // x y w h
  rep: [number, number];
  tablet: [number, number];
  counter: [number, number];
  rack: [number, number];
  meet: [number, number];
}
function boothScene(id: string, name: string, file: string, p: BoothSpots): Scene {
  return {
    id,
    name,
    inNav: false,
    navOrder: 99,
    backgroundKind: 'image',
    backgroundUrl: img(file),
    hotspots: [
      pill(`${id}_about`, 'About us', 77, 17, { type: 'boothTab', tab: 'about' }),
      area(`${id}_screen`, 'Watch videos', ...p.screen, { type: 'boothTab', tab: 'videos' }),
      pill(`${id}_talk`, 'Talk to us', ...p.rep, { type: 'boothTab', tab: 'chat' }),
      pill(`${id}_enq`, 'Enquiry', ...p.tablet, { type: 'boothTab', tab: 'lead' }),
      pill(`${id}_bro`, 'Brochures', ...p.counter, { type: 'boothTab', tab: 'brochures' }),
      pill(`${id}_prod`, 'Products', ...p.rack, { type: 'boothTab', tab: 'products' }),
      pill(`${id}_meet`, 'Book a meeting', ...p.meet, { type: 'boothTab', tab: 'meet' }),
    ],
    slots: [],
  };
}

export const BOOTH_SCENES: Record<string, string> = {
  booth_banarasi: 'booth_banarasi_view',
  booth_chanderi: 'booth_chanderi_view',
  booth_kota: 'booth_kota_view',
  booth_shg: 'booth_shg_view',
};

export function venueScenes(): Scene[] {
  return [
    {
      id: 'entrance', name: 'Entrance', inNav: false, navOrder: 0, backgroundKind: 'image', backgroundUrl: img('entrance'),
      hotspots: [
        area('e_doors', 'Enter the Expo', 50.4, 58.5, 17, 18, { type: 'scene', sceneId: 'lobby' }),
        pill('e_agenda', 'Today’s agenda', 24, 58, { type: 'hub', section: 'agenda' }, 'pulse'),
        pill('e_help', 'Need help?', 77, 58, { type: 'chat', room: 'helpdesk' }, 'pulse'),
      ],
      slots: [],
    },
    {
      id: 'lobby', name: 'Lobby', inNav: true, navOrder: 1, backgroundKind: 'image', backgroundUrl: img('lobby'),
      hotspots: [
        area('h_aud', 'Auditorium', 25.4, 57.5, 20, 27, { type: 'scene', sceneId: 'auditorium' }),
        area('h_hall', 'Exhibition Hall', 49.7, 57.5, 22, 27, { type: 'scene', sceneId: 'hall' }),
        area('h_lounge', 'Networking Lounge', 75.7, 57.5, 20, 27, { type: 'scene', sceneId: 'lounge' }),
        pill('h_help', 'Help Desk', 47.8, 91, { type: 'scene', sceneId: 'helpdesk' }),
        area('h_standee', 'Watch the expo film', 90.6, 66, 5, 25, { type: 'media', mediaId: 'm_promo' }),
        pill('h_res', 'Resource Center', 9, 72, { type: 'scene', sceneId: 'resource' }, 'pulse'),
        pill('h_lb', 'Leaderboard', 92, 90, { type: 'leaderboard' }, 'pulse'),
      ],
      slots: [],
    },
    {
      id: 'auditorium', name: 'Auditorium', inNav: true, navOrder: 2, backgroundKind: 'image', backgroundUrl: img('auditorium'),
      hotspots: [
        area('a_screen', 'Join Live Session', 50, 40.5, 44, 35, { type: 'stage' }),
        pill('a_agenda', 'Agenda', 50, 66, { type: 'hub', section: 'agenda' }),
        pill('a_speakers', 'Speakers', 21, 47, { type: 'hub', section: 'speakers' }, 'pulse'),
      ],
      slots: [],
    },
    {
      id: 'hall', name: 'Exhibition Zone', inNav: true, navOrder: 3, backgroundKind: 'image', backgroundUrl: img('hall'),
      hotspots: [
        area('b1', 'Banarasi Handloom', 14.6, 55, 23.4, 53, { type: 'booth', boothId: 'booth_banarasi' }),
        area('b2', 'Chanderi Cluster', 38.5, 55, 22.6, 53, { type: 'booth', boothId: 'booth_chanderi' }),
        area('b3', 'Kota Doria', 61.8, 55, 22.6, 53, { type: 'booth', boothId: 'booth_kota' }),
        area('b4', 'Samarth SHG', 85.5, 55, 23.4, 53, { type: 'booth', boothId: 'booth_shg' }),
        pill('b_find', 'Find exhibitors', 50, 85, { type: 'hub', section: 'exhibitors' }),
      ],
      slots: [],
    },
    {
      id: 'lounge', name: 'Networking Lounge', inNav: true, navOrder: 4, backgroundKind: 'image', backgroundUrl: img('lounge'),
      hotspots: [
        pill('l_chat', 'Café · Group chat', 50, 55, { type: 'chat', room: 'lounge' }),
        area('l_tables', 'Networking Tables', 21, 80, 30, 24, { type: 'tables' }),
        area('l_ai', 'AI Matchmaking', 79, 80, 30, 24, { type: 'hub', section: 'people' }),
        pill('l_cards', 'Business Cards', 50, 88, { type: 'hub', section: 'people' }, 'pulse'),
      ],
      slots: [],
    },
    {
      id: 'resource', name: 'Resource Center', inNav: true, navOrder: 5, backgroundKind: 'image', backgroundUrl: img('resource'),
      hotspots: [
        area('r_b', 'Company Brochures', 26.5, 55, 37, 50, { type: 'library', tag: 'brochure', title: 'Company Brochures' }),
        area('r_v', 'Video Library', 73.8, 55, 37, 50, { type: 'library', tag: 'video', title: 'Video Library' }),
        pill('r_p', 'E-Poster Gallery', 49.6, 52, { type: 'hub', section: 'posters' }, 'pulse'),
        pill('r_bc', 'My Briefcase', 50, 90, { type: 'hub', section: 'briefcase' }, 'pulse'),
      ],
      slots: [],
    },
    {
      id: 'helpdesk', name: 'Help Desk', inNav: true, navOrder: 6, backgroundKind: 'image', backgroundUrl: img('helpdesk'),
      hotspots: [
        area('d1', 'Chat with Help Desk', 52, 67, 52, 26, { type: 'chat', room: 'helpdesk' }),
        pill('d2', 'FAQs', 10, 66, { type: 'hub', section: 'help' }, 'pulse'),
        pill('d3', 'Feedback & Quiz', 89, 66, { type: 'hub', section: 'quiz' }, 'pulse'),
      ],
      slots: [],
    },
    boothScene('booth_banarasi_view', 'Banarasi Handloom booth', 'booth-banarasi', {
      header: [50, 24], screen: [51.3, 44, 51, 30], rep: [34.5, 54], tablet: [25.4, 66], counter: [33, 80], rack: [70.3, 76], meet: [84, 50],
    }),
    boothScene('booth_chanderi_view', 'Chanderi Cluster booth', 'booth-chanderi', {
      header: [50, 26], screen: [52, 43.5, 48.5, 28.5], rep: [35.3, 55], tablet: [27.2, 65], counter: [35, 80], rack: [68.8, 75], meet: [84, 50],
    }),
    boothScene('booth_kota_view', 'Kota Doria booth', 'booth-kota', {
      header: [50, 26], screen: [50.2, 44, 48, 27], rep: [40, 52], tablet: [26.8, 65], counter: [36.6, 80], rack: [73.3, 75], meet: [84, 50],
    }),
    boothScene('booth_shg_view', 'Samarth SHG booth', 'booth-samarth', {
      header: [50, 26], screen: [52.2, 43, 49, 29], rep: [35.5, 54], tablet: [28.3, 66], counter: [36, 80], rack: [70.6, 75], meet: [84, 50],
    }),
  ];
}
