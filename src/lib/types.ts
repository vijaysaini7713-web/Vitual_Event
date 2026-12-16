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
  | { type: 'none' };

export interface Hotspot {
  id: string;
  label: string;
  x: number;
  y: number;
  w?: number; // when set, hotspot is a clickable area (percent)
  h?: number;
  style: 'pulse' | 'pill' | 'area' | 'hidden';
  action: HotspotAction;
}

export interface ScreenSlot {
  id: string;
  label: string;
  corners: [Pt, Pt, Pt, Pt]; // TL, TR, BR, BL
  mediaId?: string;
  fit: 'cover' | 'contain';
  clickAction?: HotspotAction;
}

export interface Scene {
  id: string;
  name: string;
  navLabel?: string;
  inNav: boolean;
  navOrder: number;
  backgroundUrl: string;
  backgroundKind: 'image' | 'video';
  entryVideoUrl?: string; // transition video played when entering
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
  brochureIds: string[];
  videoIds: string[];
  products: Product[];
  sceneId?: string; // optional booth scene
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
  | 'lead_submit'
  | 'stage_join'
  | 'stage_leave'
  | 'question'
  | 'poll_vote'
  | 'chat'
  | 'hand_raise'
  | 'ping_sent'
  | 'ping_answered'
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
}

export type LiveMessage =
  | { t: 'caption'; sessionId: string; seq: number; text: string; final: boolean; lang: string }
  | { t: 'reaction'; sessionId: string; emoji: string; from: string };

export interface Change<T> {
  kind: 'upsert' | 'delete';
  item: T;
}
