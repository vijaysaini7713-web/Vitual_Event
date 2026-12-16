import { Hand, Mic } from 'lucide-react';
import type { PresenceState, Session } from '../lib/types';
import { cx } from './ui';

const statusCls = {
  active: 'bg-emerald-500 text-white border-emerald-300',
  idle: 'bg-amber-400 text-black border-amber-200 animate-pulse',
  away: 'bg-neutral-500/70 text-white/80 border-neutral-400',
};

export function SeatMap({
  session,
  states,
  meId,
  big,
  onPick,
  onSeatClick,
}: {
  session: Session;
  states: PresenceState[];
  meId?: string;
  big?: boolean;
  onPick?: (seat: number) => void;
  onSeatClick?: (s: PresenceState) => void;
}) {
  const bySeat = new Map<number, PresenceState>();
  states.forEach((s) => s.seat != null && bySeat.set(s.seat, s));
  const rows = Array.from({ length: session.seatRows }, (_, r) => r);
  const cols = Array.from({ length: session.seatCols }, (_, c) => c);
  const counts = {
    active: states.filter((s) => s.status === 'active').length,
    idle: states.filter((s) => s.status === 'idle').length,
    away: states.filter((s) => s.status === 'away').length,
    hands: states.filter((s) => s.hand).length,
  };
  const cell = big ? 'h-11 w-14 text-[10px]' : 'h-7 w-7 text-[9px]';
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="w-2/3 rounded-b-3xl border-x-4 border-b-4 border-amber-400/70 py-1.5 text-center text-[11px] font-semibold tracking-[0.3em] text-amber-200">STAGE</div>
      <div className="flex flex-wrap justify-center gap-3 text-[11px] text-white/80">
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Active {counts.active}</span>
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Pinged {counts.idle}</span>
        <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full bg-neutral-500" /> Away {counts.away}</span>
        <span className="flex items-center gap-1"><Hand size={11} /> Hands {counts.hands}</span>
      </div>
      <div className="max-w-full overflow-auto pb-1">
        <div className="inline-flex flex-col gap-1.5">
          {rows.map((r) => (
            <div key={r} className="flex items-center gap-1.5">
              <span className="w-4 text-center text-[10px] text-white/40">{String.fromCharCode(65 + (r % 26))}</span>
              {cols.map((c) => {
                const idx = r * session.seatCols + c;
                const s = bySeat.get(idx);
                const mine = s && s.userId === meId;
                const aisle = c === Math.floor(session.seatCols / 2) ? 'ml-3' : '';
                if (!s)
                  return (
                    <button
                      key={c}
                      disabled={!onPick}
                      onClick={() => onPick?.(idx)}
                      className={cx(cell, aisle, 'rounded-md border border-white/10 bg-white/5 text-white/30 transition', onPick && 'hover:border-white/60 hover:bg-white/20')}
                      title={`Seat ${String.fromCharCode(65 + (r % 26))}${c + 1} – free`}
                    >
                      {big ? c + 1 : ''}
                    </button>
                  );
                return (
                  <button
                    key={c}
                    onClick={() => onSeatClick?.(s)}
                    title={`${s.name}${s.company ? ' · ' + s.company : ''} — ${s.status}${s.hand ? ' — hand raised' : ''}`}
                    className={cx(
                      cell,
                      aisle,
                      'relative overflow-hidden rounded-md border font-semibold leading-tight transition',
                      statusCls[s.status],
                      mine && 'ring-2 ring-white ring-offset-2 ring-offset-neutral-900',
                      s.hand && 'ring-2 ring-sky-400',
                      onSeatClick ? 'cursor-pointer hover:scale-110' : 'cursor-default',
                    )}
                  >
                    {big ? <span className="block truncate px-0.5">{s.name.split(' ')[0]}</span> : s.name.split(' ').map((x) => x[0]).slice(0, 2).join('')}
                    {s.hand && <Hand size={big ? 12 : 9} className="absolute right-0 top-0 rounded-bl bg-sky-500 text-white" />}
                    {s.mic && <Mic size={big ? 12 : 9} className="absolute bottom-0 right-0 rounded-tl bg-red-500 text-white" />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
