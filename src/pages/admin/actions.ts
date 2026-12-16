import { backend } from '../../lib/backend';
import type { CommandType } from '../../lib/types';
import { nowIso, uid } from '../../lib/util';

export function sendCommand(by: string, to: string, type: CommandType, payload: Record<string, unknown> = {}) {
  return backend.put('commands', { id: uid('cmd_'), to, type, payload, by, createdAt: nowIso() });
}

export async function announce(by: string, text: string, target?: { sceneId?: string; sessionId?: string; label?: string; force?: boolean }) {
  await backend.put('notices', { id: uid('n_'), text, sceneId: target?.sceneId, sessionId: target?.sessionId, force: target?.force, createdAt: nowIso() });
  if (target?.sceneId || target?.sessionId) await sendCommand(by, 'all', 'goto', { ...target, label: target.label ?? text });
  else await sendCommand(by, 'all', 'notice', { text });
}
