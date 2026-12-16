import { LogOut, Mic, MicOff, Users, Video, VideoOff } from 'lucide-react';
import { useEffect } from 'react';
import { useApp, usePresence } from '../../lib/hooks';
import { track } from '../../lib/tracker';
import { Chat } from '../../components/Chat';
import { Avatar, Button, cx, Modal, toast } from '../../components/ui';
import { useLiveKit } from '../../stage/useLiveKit';
import { VideoTile } from '../../stage/parts';

const TOPICS = ['Handloom & textiles', 'Exports & buyers', 'Retail & e-commerce', 'Design & trends', 'Funding & schemes', 'Open table', 'Open table', 'Open table', 'Open table', 'Open table', 'Open table', 'Open table'];

/** Round networking tables in the lounge – sit down to talk (audio/video via LiveKit) and chat. */
export function TablesPanel({ onClose, onJoin }: { onClose: () => void; onJoin: (n: number) => void }) {
  const { settings } = useApp();
  const presence = usePresence();
  const n = settings?.loungeTables ?? 8;
  const seats = settings?.tableSeats ?? 6;
  return (
    <Modal open onClose={onClose} title={<span className="flex items-center gap-2"><Users size={18} /> Networking tables</span>} wide>
      <p className="px-5 pt-4 text-sm text-neutral-500">Pick a table and sit down – talk with camera/mic or chat with everyone at that table.</p>
      <div className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
        {Array.from({ length: n }, (_, i) => i + 1).map((t) => {
          const at = presence.filter((p) => p.location === `table:${t}`);
          const full = at.length >= seats;
          return (
            <button
              key={t}
              disabled={full}
              onClick={() => onJoin(t)}
              className={cx('group flex flex-col items-center gap-2 rounded-2xl border p-3 transition', full ? 'opacity-50' : 'hover:border-brand hover:shadow-lg')}
            >
              <div className="relative h-28 w-28">
                <div className="absolute inset-5 flex items-center justify-center rounded-full bg-gradient-to-br from-amber-700 to-amber-900 text-xs font-semibold text-white shadow-inner">T{t}</div>
                {Array.from({ length: seats }, (_, s) => {
                  const a = (s / seats) * Math.PI * 2 - Math.PI / 2;
                  const p = at[s];
                  const style = { left: `${50 + Math.cos(a) * 42}%`, top: `${50 + Math.sin(a) * 42}%` };
                  return (
                    <span key={s} className="absolute -translate-x-1/2 -translate-y-1/2" style={style} title={p?.name}>
                      {p ? <Avatar name={p.name} id={p.userId} size={26} /> : <span className="block h-[22px] w-[22px] rounded-full border-2 border-dashed border-neutral-300 bg-white transition group-hover:border-brand" />}
                    </span>
                  );
                })}
              </div>
              <div className="text-xs font-medium">{TOPICS[(t - 1) % TOPICS.length]}</div>
              <div className="text-[11px] text-neutral-400">{at.length}/{seats} seated</div>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

export function TableRoom({ table, onLeave }: { table: number; onLeave: () => void }) {
  const { me } = useApp();
  const presence = usePresence();
  const at = presence.filter((p) => p.location === `table:${table}`);
  const lk = useLiveKit(`table:${table}`, true);
  useEffect(() => {
    track('table_join', { targetId: String(table) });
  }, [table]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm">
      <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-neutral-950 text-white shadow-2xl lg:flex-row">
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
            <div className="flex-1">
              <div className="font-semibold">Table {table} · {TOPICS[(table - 1) % TOPICS.length]}</div>
              <div className="text-xs text-white/50">{at.length} seated</div>
            </div>
            <Button variant="danger" size="sm" onClick={onLeave}><LogOut size={14} /> Leave table</Button>
          </div>
          <div className="min-h-0 flex-1 p-3">
            {lk.status === 'connected' && lk.videos.length ? (
              <div className="grid h-full grid-cols-2 gap-2">
                {lk.videos.map((v) => <VideoTile key={v.key} track={v.track} name={v.name} mirror={v.isLocal} speaking={lk.speaking.includes(v.identity)} />)}
              </div>
            ) : (
              <div className="flex h-full flex-wrap content-center items-center justify-center gap-6">
                {at.map((p) => (
                  <div key={p.userId} className="flex flex-col items-center gap-2">
                    <div className={cx('rounded-full p-1', lk.speaking.includes(p.userId) ? 'bg-emerald-400' : 'bg-white/10')}><Avatar name={p.name} id={p.userId} size={84} /></div>
                    <div className="text-sm">{p.name}{p.userId === me?.id ? ' (you)' : ''}</div>
                    <div className="text-xs text-white/40">{p.company}</div>
                  </div>
                ))}
                {lk.status === 'unavailable' && <p className="w-full text-center text-xs text-white/40">Demo mode: table chat works. Connect LiveKit for face-to-face audio/video at tables.</p>}
              </div>
            )}
          </div>
          {lk.status === 'connected' && (
            <div className="flex justify-center gap-2 border-t border-white/10 p-2">
              <Button variant={lk.micOn ? 'success' : 'dark'} onClick={() => lk.setMic(!lk.micOn).then((ok) => !ok && toast('Microphone blocked', 'error'))}>{lk.micOn ? <Mic size={16} /> : <MicOff size={16} />} Mic</Button>
              <Button variant={lk.camOn ? 'success' : 'dark'} onClick={() => lk.setCam(!lk.camOn)}>{lk.camOn ? <Video size={16} /> : <VideoOff size={16} />} Camera</Button>
            </div>
          )}
        </div>
        <div className="flex h-72 flex-col border-t border-white/10 lg:h-auto lg:w-80 lg:border-l lg:border-t-0">
          <div className="border-b border-white/10 px-3 py-2 text-sm font-semibold">Table chat</div>
          <div className="min-h-0 flex-1"><Chat room={`table:${table}`} dark /></div>
        </div>
      </div>
    </div>
  );
}
