import { backend } from './backend';
import type { ActivityType } from './types';
import { nowIso, uid } from './util';

let currentUser: string | null = null;
export const setTrackerUser = (id: string | null) => (currentUser = id);

export function track(type: ActivityType, extra: { sceneId?: string; targetId?: string; meta?: Record<string, unknown> } = {}) {
  if (!currentUser) return;
  backend
    .put('events', { id: uid('e_'), userId: currentUser, type, at: nowIso(), ...extra })
    .catch((e) => console.warn('track failed', e));
}
