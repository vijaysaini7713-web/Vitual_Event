import type {
  Change,
  CollectionName,
  Collections,
  LiveMessage,
  PresenceState,
  PlatformEvent,
  VenueBrief,
  Profile,
} from '../types';

export interface EmailLoginResult {
  /** signed in straight away (attendees on the list) */
  profile?: Profile;
  /** staff accounts confirm with a 6-digit code sent to their email */
  needsCode?: boolean;
  /** demo mode only: the code, shown on screen because no email is sent */
  demoCode?: string;
  /** open registration: ask the person's name, then call emailLogin again with it */
  needsName?: boolean;
}

export interface CreateEventOptions {
  /** copy venue, branding and media from this event; empty = fresh template venue */
  copyFrom?: string;
  booths: boolean;
  sessions: boolean;
}

export interface AiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface PresenceHandle {
  update(patch: Partial<PresenceState>): void;
  leave(): void;
}

export interface LeaderRow {
  userId: string;
  name: string;
  company?: string;
  points: number;
}

export interface Backend {
  mode: 'demo' | 'supabase';

  /** the event this tab works in (see eventScope.ts) */
  eventId: string;

  // ---- auth: email only, for people on the event's list ----
  getSessionUserId(): Promise<string | null>;
  emailLogin(email: string, name?: string): Promise<EmailLoginResult>;
  verifyCode(email: string, code: string): Promise<Profile>;
  signOut(): Promise<void>;
  /** demo only: built-in accounts, shown as example emails on the login page */
  demoAccounts?(): Promise<Profile[]>;

  // ---- platform: many events at once (super admin) ----
  listEvents(): Promise<PlatformEvent[]>;
  saveEvent(ev: PlatformEvent): Promise<void>;
  createEvent(ev: PlatformEvent, opts: CreateEventOptions): Promise<void>;
  deleteEvent(id: string): Promise<void>;
  /** sign this admin into another event (same email) before switching to it */
  enterEvent(id: string): Promise<void>;
  /** people online per event id */
  onPlatformPresence(cb: (online: Record<string, number>) => void): () => void;

  // ---- AI (null = not available, caller falls back) ----
  aiChat(messages: AiMessage[]): Promise<string | null>;
  /** one artwork; returns a URL ready to use. With a brief, the prompt is written on the server. */
  aiImage(prompt: string, width: number, height: number, opts?: { seed?: number; brief?: Partial<VenueBrief> }): Promise<string>;
  /** redesign a venue zone keeping its layout (base = our 3D layout image) */
  aiVenue(zone: string, brief: Partial<VenueBrief> & { eventName?: string }, baseUrl: string, logoUrl?: string): Promise<string>;

  // ---- data ----
  list<K extends CollectionName>(col: K): Promise<Collections[K][]>;
  get<K extends CollectionName>(col: K, id: string): Promise<Collections[K] | null>;
  put<K extends CollectionName>(col: K, item: Collections[K]): Promise<void>;
  remove<K extends CollectionName>(col: K, id: string): Promise<void>;
  subscribe<K extends CollectionName>(col: K, cb: (c: Change<Collections[K]>) => void): () => void;

  // ---- profiles (role/status changes are privileged) ----
  setUserAccess(userId: string, patch: { role?: Profile['role']; status?: Profile['status']; boothId?: string | null }): Promise<void>;
  toggleQuestionVote(questionId: string, userId: string): Promise<void>;
  leaderboard(): Promise<LeaderRow[]>;

  // ---- realtime ----
  joinPresence(initial: PresenceState): PresenceHandle;
  onPresence(cb: (states: PresenceState[]) => void): () => void;
  sendLive(msg: LiveMessage): void;
  /** sessionId: also listen to that session's (send-restricted) caption channel */
  onLive(cb: (msg: LiveMessage) => void, sessionId?: string): () => void;

  // ---- files ----
  upload(file: File): Promise<string>;
  resolveUrl(url: string): Promise<string>;

  // ---- live stage ----
  liveKitToken(sessionId: string): Promise<{ url: string; token: string } | null>;
  liveKitSetMic(sessionId: string, userId: string, granted: boolean): Promise<void>;
  translate(text: string, from: string, to: string): Promise<string>;
}
