import type {
  Change,
  CollectionName,
  Collections,
  LiveMessage,
  PresenceState,
  Profile,
} from '../types';

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
  company?: string;
  designation?: string;
  city?: string;
  phone?: string;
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

  // ---- auth ----
  getSessionUserId(): Promise<string | null>;
  signIn(email: string, password: string): Promise<Profile>;
  signUp(input: SignUpInput): Promise<Profile>;
  signOut(): Promise<void>;
  /** demo only: list of quick-login accounts */
  demoAccounts?(): Promise<Profile[]>;
  demoLogin?(userId: string): Promise<Profile>;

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
