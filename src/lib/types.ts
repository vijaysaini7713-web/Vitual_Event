// ---------- Core domain types ----------

export type Role = 'superadmin' | 'moderator' | 'exhibitor' | 'speaker' | 'attendee';
export type UserStatus = 'pending' | 'approved' | 'blocked';

export interface Profile {
  id: string;
  name: string;
  email: string;
  company?: string;
  designation?: string;
  city?: string;
  phone?: string;
  role: Role;
  status: UserStatus;
  boothId?: string; // for exhibitors
  consentAt?: string;
  createdAt: string;
}

export interface Invite {
  id: string; // lower-case email
  name?: string;
  role: Role;
  boothId?: string;
  createdAt: string;
}

export interface AttentionSettings {
  enabled: boolean;
  idleMinMinutes: number; // idle threshold is randomised between min and max
  idleMaxMinutes: number;
  responseSeconds: number; // time between pings
  maxPings: number; // after this many unanswered pings -> away / logout
  strictLogout: boolean; // true = logout after max pings, false = mark Away
}

export interface CertificateSettings {
  enabled: boolean;
  minPercent: number;
  title: string;
  body: string; // supports {name} {session} {event} {minutes}
}

export interface EventSettings {
  id: 'main';
  name: string;
  tagline: string;
  logoUrl?: string;
  heroImageUrl?: string; // login page background
  brandColor: string; // hex
  startSceneId?: string;
  introVideoUrl?: string;
  requireApproval: boolean;
  allowSelfRegister: boolean;
  privacyNotice: string;
  leaderboardEnabled: boolean;
  translationLanguages: string[]; // BCP-47 short codes
  attention: AttentionSettings;
  certificate: CertificateSettings;
  faqs?: { q: string; a: string }[];
  socialLinks?: Partial<Record<'website' | 'facebook' | 'instagram' | 'linkedin' | 'youtube' | 'x', string>>;
  bgMusicUrl?: string;
  interestOptions?: string[];
  loungeTables?: number; // networking tables in the lounge
  tableSeats?: number;
  /** AI features: concierge for attendees, theme for generated images */
  ai?: AiSettings;
  /** who may enter: only the guest list, or anyone with the link (name + email) */
  entry?: 'list' | 'open';
  /** AI studio answers, used to build image prompts on the server */
  brief?: VenueBrief;
  startsAt?: string;
  endsAt?: string;
}

export interface VenueBrief {
  zones: string[]; // lobby, auditorium, hall, lounge, resource, helpdesk
  features: string[]; // live, meetings, tables, quiz, certificates, concierge
  industry?: string;
  style?: string;
  colors?: string[];
  mood?: string;
  notes?: string;
  logoUrl?: string;
  creativeUrls?: string[];
}

export interface AiSettings {
  concierge: boolean; // "Ask AI" assistant for attendees
  matchmaking: boolean; // recommended people & booths
  theme: string; // visual theme used by the image generator
}

/** One event on the platform (super admin "Events" console). */
export interface PlatformEvent {
  id: string; // slug, used in links: /e/<id>
  name: string;
  tagline?: string;
  startsAt?: string;
  endsAt?: string;
  status: 'draft' | 'live' | 'ended' | 'archived';
  brandColor?: string;
  heroImageUrl?: string;
  createdAt: string;
}

/** Public business card / networking profile (visible to other attendees). */
export interface Card {
  id: string; // userId
  name: string;
  company?: string;
  designation?: string;
  city?: string;
  bio?: string;
  interests: string[];
  lookingFor?: string;
  linkedin?: string;
  role: Role;
  visible: boolean;
  updatedAt: string;
}

export interface Connection {
  id: string; // from_to
  from: string;
  to: string;
  status: 'pending' | 'accepted' | 'declined';
  note?: string;
  fromContact: { name: string; email: string; phone?: string; company?: string };
  toContact?: { name: string; email: string; phone?: string; company?: string };
  createdAt: string;
}

export interface Meeting {
  id: string;
  requesterId: string;
  requesterName: string;
  boothId?: string;
  withUserId?: string;
  start: string; // ISO
  minutes: number;
  note?: string;
  status: 'requested' | 'confirmed' | 'declined' | 'cancelled';
  createdAt: string;
}

export interface SavedItem {
  id: string; // userId_kind_targetId
  userId: string;
  kind: 'media' | 'session';
  targetId: string;
  createdAt: string;
}

export interface Quiz {
  id: string;
  title: string;
  kind: 'quiz' | 'feedback';
  sessionId?: string;
  questions: { q: string; type: 'choice' | 'rating' | 'text'; options?: string[]; correct?: number }[];
  status: 'draft' | 'open' | 'closed';
  createdAt: string;
}

export interface QuizResponse {
  id: string; // quizId_userId
  quizId: string;
  userId: string;
  name: string;
  answers: (number | string)[];
  score?: number;
  createdAt: string;
}

export interface PosterVote {
  id: string; // mediaId_userId
  mediaId: string;
  userId: string;
}

export type MediaKind = 'image' | 'video' | 'pdf' | 'link' | 'other';

export interface MediaItem {
  id: string;
  name: string;
  kind: MediaKind;
  url: string; // http(s) url, data: url, or idb:<key> in demo mode
  tags: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface Pt {
  x: number; // 0-100 % of scene width
  y: number; // 0-100 % of scene height
}

export type HotspotAction =
  | { type: 'scene'; sceneId: string }
  | { type: 'media'; mediaId: string }
  | { type: 'link'; url: string }
  | { type: 'booth'; boothId: string }
  | { type: 'stage'; sessionId?: string }
  | { type: 'chat'; room: 'lounge' | 'helpdesk' }
  | { type: 'library'; tag?: string; title?: string }
  | { type: 'leaderboard' }
  | { type: 'hub'; section: 'agenda' | 'speakers' | 'people' | 'exhibitors' | 'briefcase' | 'meetings' | 'quiz' | 'posters' | 'help' | 'profile' }
  | { type: 'tables' }
  | { type: 'boothTab'; tab: BoothTab }
  | { type: 'none' };

export type BoothTab = 'about' | 'brochures' | 'videos' | 'products' | 'lead' | 'chat' | 'meet';
export type BoothBind = 'header' | 'brand' | 'video' | 'counter';

export interface Hotspot {
  id: string;
  label: string;
  x: number;
  y: number;
  w?: number; // when set, hotspot is a clickable area (percent)
  h?: number;
  style: 'pulse' | 'pill' | 'area' | 'hidden';
  action: HotspotAction;
  /** optional video that plays first (max 15 s), then fades out into whatever the click opens */
  clickVideo?: ClickVideo;
}

export interface ClickVideo {
  url: string;
  on: boolean;
  /** seconds to play before the fade (3–15) */
  seconds: number;
}

export interface ScreenSlot {
  id: string;
  label: string;
  corners: [Pt, Pt, Pt, Pt]; // TL, TR, BR, BL
  mediaId?: string;
  /** booth template scenes: filled from the booth being viewed */
  bind?: BoothBind;
  fit: 'cover' | 'contain';
  clickAction?: HotspotAction;
  /** branding placeholder: the organiser's logo / banner goes here (AI studio fills it, Scenes → Change branding) */
  branding?: 'logo' | 'banner' | 'poster' | 'video';
}

/** Exhibition hall: booths are placed automatically in a front and a back row. */
export interface BoothLayout {
  mode: 'auto' | 'manual';
  front: number; // booths in the front row (1-6)
  back: number; // booths in the back row (0-6)
  order?: string[]; // booth ids in display order (front row first); missing booths are appended
}

export interface Scene {
  id: string;
  /** hall scenes only: place booths automatically instead of fixed touch areas */
  boothLayout?: BoothLayout;
  name: string;
  navLabel?: string;
  inNav: boolean;
  navOrder: number;
  backgroundUrl: string;
  backgroundKind: 'image' | 'video';
  entryVideoUrl?: string; // transition video played when entering
  /** entry video switched on (default on when a video is set) */
  entryVideoOn?: boolean;
  /** seconds of the entry video to play before the fade (3–15, default 12) */
  entryVideoSeconds?: number;
  /** bottom menu icon (see NAV_ICONS); picked from the name when empty */
  navIcon?: string;
  /** organiser's own uploaded menu icon (wins over navIcon) */
  navIconUrl?: string;
  hotspots: Hotspot[];
  slots: ScreenSlot[];
  updatedAt?: string;
}

export interface Product {
  id: string;
  name: string;
  price?: string;
  imageUrl?: string;
  description?: string;
}

export interface Booth {
  id: string;
  name: string;
  tagline?: string;
  description?: string;
  logoUrl?: string;
  bannerUrl?: string;
  color?: string; // brand colour used for the generated booth graphics
  slotMedia?: Partial<Record<BoothBind, string>>; // custom graphics per brand panel (media ids)
  brochureIds: string[];
  videoIds: string[];
  products: Product[];
  sceneId?: string; // booth scene (defaults to the booth template)
}

export interface Session {
  id: string;
  title: string;
  description?: string;
  startsAt?: string;
  endsAt?: string;
  status: 'scheduled' | 'live' | 'ended';
  streamMode: 'livekit' | 'embed';
  embedUrl?: string; // YouTube / HLS / any player url (fallback or recorded)
  speakerIds: string[];
  seatRows: number;
  seatCols: number;
  sourceLanguage: string;
  strictAttendance?: boolean;
}

export interface Lead {
  id: string;
  boothId: string;
  userId: string;
  name: string;
  email: string;
  phone?: string;
  company?: string;
  product?: string;
  quantity?: string;
  budget?: string;
  message?: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  room: string; // lounge | helpdesk:<userId> | booth:<boothId>:<userId> | session:<id>
  userId: string;
  name: string;
  role: Role;
  text: string;
  createdAt: string;
}

export interface Question {
  id: string;
  sessionId: string;
  userId: string;
  name: string;
  text: string;
  upvotes: string[];
  status: 'open' | 'answered' | 'hidden';
  createdAt: string;
}

export interface Poll {
  id: string;
  sessionId: string;
  question: string;
  options: string[];
  status: 'draft' | 'open' | 'closed';
  createdAt: string;
}

export interface PollVote {
  id: string; // pollId_userId
  pollId: string;
  userId: string;
  option: number;
}

export type ActivityType =
  | 'login'
  | 'logout'
  | 'scene_enter'
  | 'scene_leave'
  | 'open_media'
  | 'open_booth'
  | 'ai_ask'
  | 'lead_submit'
  | 'stage_join'
  | 'stage_leave'
  | 'question'
  | 'poll_vote'
  | 'chat'
  | 'hand_raise'
  | 'ping_sent'
  | 'ping_answered'
  | 'quiz_submit'
  | 'feedback_submit'
  | 'poster_vote'
  | 'connect'
  | 'meeting_request'
  | 'table_join'
  | 'went_away'
  | 'auto_logout';

export interface ActivityEvent {
  id: string;
  userId: string;
  type: ActivityType;
  sceneId?: string;
  targetId?: string;
  meta?: Record<string, unknown>;
  at: string;
}

export interface Attendance {
  id: string; // sessionId_userId
  sessionId: string;
  userId: string;
  name: string;
  activeSeconds: number;
  awaySeconds: number;
  pingsSent: number;
  pingsAnswered: number;
  firstJoin: string;
  lastSeen: string;
}

export interface Notice {
  id: string;
  text: string;
  sceneId?: string; // optional "join" target
  sessionId?: string;
  force?: boolean; // force everyone to move
  createdAt: string;
}

export type CommandType = 'goto' | 'ping' | 'kick' | 'mic' | 'lower_hand' | 'notice';

export interface Command {
  id: string;
  to: string; // userId or 'all'
  type: CommandType;
  payload: Record<string, unknown>;
  by: string;
  createdAt: string;
}

export interface Collections {
  settings: EventSettings;
  profiles: Profile;
  invites: Invite;
  media: MediaItem;
  scenes: Scene;
  booths: Booth;
  sessions: Session;
  leads: Lead;
  chat: ChatMessage;
  questions: Question;
  polls: Poll;
  pollVotes: PollVote;
  events: ActivityEvent;
  attendance: Attendance;
  notices: Notice;
  commands: Command;
  cards: Card;
  connections: Connection;
  meetings: Meeting;
  saved: SavedItem;
  quizzes: Quiz;
  quizResponses: QuizResponse;
  posterVotes: PosterVote;
}

export type CollectionName = keyof Collections;

// ---------- Realtime ----------

export type PresenceStatus = 'active' | 'idle' | 'away';

export interface PresenceState {
  userId: string;
  name: string;
  role: Role;
  company?: string;
  location: string; // scene id, or "stage:<sessionId>"
  sessionId?: string;
  seat?: number;
  status: PresenceStatus;
  pingLevel: number;
  hand: boolean;
  handAt?: number;
  mic?: boolean;
  joinedAt: number;
  updatedAt: number;
  device: 'desktop' | 'mobile';
  boothId?: string; // exhibitors: the booth they represent
}

export type LiveMessage =
  | { t: 'caption'; sessionId: string; seq: number; text: string; final: boolean; lang: string }
  | { t: 'reaction'; sessionId: string; emoji: string; from: string };

export interface Change<T> {
  kind: 'upsert' | 'delete';
  item: T;
}
