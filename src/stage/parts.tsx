import { Check, ChevronUp, EyeOff, Hand, Mic, MicOff, Plus, Sparkles, X } from 'lucide-react';
import { groupQuestions, summariseQuestions } from '../lib/ai';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Track } from 'livekit-client';
import { backend } from '../lib/backend';
import { useApp, useCollection } from '../lib/hooks';
import { track as trackEvent } from '../lib/tracker';
import type { PresenceState, Session } from '../lib/types';
import { canModerate, nowIso, uid } from '../lib/util';
import { Avatar, Button, cx, Empty, inputCls, toast } from '../components/ui';

export function VideoTile({ track, name, mirror, speaking }: { track: Track; name: string; mirror?: boolean; speaking?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [track]);
  return (
    <div className={cx('relative h-full w-full overflow-hidden rounded-xl bg-black', speaking && 'ring-4 ring-emerald-400')}>
      <video ref={ref} className={cx('h-full w-full object-contain', mirror && '-scale-x-100')} autoPlay playsInline muted />
      <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-2 py-0.5 text-xs text-white">{name}</span>
    </div>
  );
}

// ---------- mic grants ----------
export async function grantMic(session: Session, userId: string, granted: boolean, by: string) {
  await backend.liveKitSetMic(session.id, userId, granted).catch((e) => toast(`LiveKit: ${e.message}`, 'error'));
  await backend.put('commands', { id: uid('cmd_'), to: userId, type: 'mic', payload: { granted, sessionId: session.id }, by, createdAt: nowIso() });
}
export async function lowerHand(userId: string, by: string) {
  await backend.put('commands', { id: uid('cmd_'), to: userId, type: 'lower_hand', payload: {}, by, createdAt: nowIso() });
}

export function seatLabel(session: Session, seat?: number) {
  if (seat == null) return '';
  return `${String.fromCharCode(65 + (Math.floor(seat / session.seatCols) % 26))}${(seat % session.seatCols) + 1}`;
}

/** Raised hands, oldest first – the speaker calls the name and clicks “Allow to speak”. */
export function HandQueue({ session, states, dark }: { session: Session; states: PresenceState[]; dark?: boolean }) {
  const { me } = useApp();
  const hands = states.filter((s) => s.hand).sort((a, b) => (a.handAt ?? 0) - (b.handAt ?? 0));
  const talking = states.filter((s) => s.mic);
  return (
    <div className="space-y-3 p-3">
      {talking.map((s) => (
        <div key={s.userId} className="flex items-center gap-3 rounded-xl bg-red-500/15 p-3 ring-2 ring-red-500">
          <Mic className="animate-pulse text-red-500" size={20} />
          <div className="min-w-0 flex-1">
            <div className={cx('truncate font-semibold', dark && 'text-white')}>{s.name} is speaking</div>
            <div className={cx('truncate text-xs', dark ? 'text-white/60' : 'text-neutral-500')}>{s.company} {seatLabel(session, s.seat) && `· Seat ${seatLabel(session, s.seat)}`}</div>
          </div>
          <Button size="sm" variant="danger" onClick={() => grantMic(session, s.userId, false, me!.id)}>
            <MicOff size={14} /> End
          </Button>
        </div>
      ))}
      {!hands.length && !talking.length && <Empty>No raised hands right now.</Empty>}
      {hands.map((s, i) => (
        <div key={s.userId} className={cx('flex items-center gap-3 rounded-xl p-3', dark ? 'bg-white/5' : 'bg-neutral-50', i === 0 && 'ring-2 ring-sky-400')}>
          <Hand className={cx('text-sky-400', i === 0 && 'animate-bounce')} size={20} />
          <Avatar name={s.name} id={s.userId} size={32} />
          <div className="min-w-0 flex-1">
            <div className={cx('truncate text-sm font-semibold', dark && 'text-white')}>{s.name}</div>
            <div className={cx('truncate text-xs', dark ? 'text-white/60' : 'text-neutral-500')}>
              {s.company} {seatLabel(session, s.seat) && `· Seat ${seatLabel(session, s.seat)}`}
            </div>
          </div>
          <Button size="sm" variant="success" onClick={() => grantMic(session, s.userId, true, me!.id)} title="Give this person the mic">
            <Mic size={14} /> Allow
          </Button>
          <button className={cx('rounded p-1', dark ? 'text-white/60 hover:bg-white/10' : 'hover:bg-neutral-200')} onClick={() => lowerHand(s.userId, me!.id)} title="Lower hand">
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function QAPanel({ session, dark }: { session: Session; dark?: boolean }) {
  const { me } = useApp();
  const [all] = useCollection('questions');
  const [text, setText] = useState('');
  const mod = canModerate(me?.role) || session.speakerIds.includes(me?.id ?? '');
  const qs = useMemo(
    () =>
      all
        .filter((q) => q.sessionId === session.id && (q.status !== 'hidden' || mod))
        .sort((a, b) => Number(a.status === 'answered') - Number(b.status === 'answered') || b.upvotes.length - a.upvotes.length),
    [all, session.id, mod],
  );
  const [grouped, setGrouped] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const groups = useMemo(() => (grouped ? groupQuestions(qs.filter((q) => q.status === 'open')) : []), [grouped, qs]);
  const ask = async () => {
    if (!text.trim() || !me) return;
    await backend.put('questions', { id: uid('q_'), sessionId: session.id, userId: me.id, name: me.name, text: text.trim().slice(0, 500), upvotes: [], status: 'open', createdAt: nowIso() });
    trackEvent('question', { targetId: session.id });
    setText('');
  };
  return (
    <div className="flex h-full flex-col">
      <form className={cx('flex gap-2 border-b p-2', dark ? 'border-white/10' : '')} onSubmit={(e) => { e.preventDefault(); ask(); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask the speaker a question…" className={cx(inputCls, dark && 'border-white/10 bg-white/10 text-white placeholder:text-white/40')} />
        <Button>Ask</Button>
      </form>
      {mod && qs.length > 1 && (
        <div className={cx('flex flex-wrap items-center gap-1.5 border-b px-2 py-1.5 text-xs', dark ? 'border-white/10 text-white' : '')}>
          <Sparkles size={13} className="text-fuchsia-400" />
          <button className={cx('rounded-full px-2.5 py-1', grouped ? 'bg-brand text-white' : dark ? 'bg-white/10' : 'bg-neutral-100')} onClick={() => setGrouped(!grouped)}>
            {grouped ? 'Show all' : 'Group similar'}
          </button>
          <button
            className={cx('rounded-full px-2.5 py-1', dark ? 'bg-white/10' : 'bg-neutral-100')}
            onClick={async () => {
              setSummary('…');
              setSummary(await summariseQuestions(qs.filter((q) => q.status !== 'hidden')));
            }}
          >
            AI summary
          </button>
        </div>
      )}
      {summary && (
        <div className={cx('relative whitespace-pre-line border-b p-3 pr-8 text-xs leading-5', dark ? 'border-white/10 bg-fuchsia-500/10 text-white' : 'bg-fuchsia-50')}>
          {summary}
          <button className="absolute right-2 top-2 opacity-60 hover:opacity-100" onClick={() => setSummary(null)} aria-label="Close summary"><X size={13} /></button>
        </div>
      )}
      <div className="min-h-0 flex-1 space-y-2 overflow-auto p-2">
        {!qs.length && <Empty>No questions yet.</Empty>}
        {grouped &&
          groups.map((g) => (
            <div key={g.lead.id} className={cx('rounded-xl p-3', dark ? 'bg-white/5 text-white' : 'bg-neutral-50')}>
              <div className="flex items-center gap-2 text-[11px] opacity-70">
                <span className="rounded-full bg-brand px-1.5 font-semibold text-white">{g.items.length}×</span>
                asked · {g.votes} votes
              </div>
              <div className="mt-1 text-sm font-medium">{g.lead.text}</div>
              {g.items.length > 1 && (
                <ul className="mt-1 space-y-0.5 text-xs opacity-70">
                  {g.items.slice(1).map((q) => <li key={q.id}>• {q.text} <span className="opacity-60">– {q.name}</span></li>)}
                </ul>
              )}
              <button
                className="mt-2 flex items-center gap-1 rounded-lg px-2 py-1 text-xs hover:bg-emerald-500/20"
                onClick={() => g.items.forEach((q) => backend.put('questions', { ...q, status: 'answered' }))}
              >
                <Check size={13} /> Mark group answered
              </button>
            </div>
          ))}
        {!grouped && qs.map((q) => {
          const voted = q.upvotes.includes(me?.id ?? '');
          return (
            <div key={q.id} className={cx('flex gap-2 rounded-xl p-3', dark ? 'bg-white/5 text-white' : 'bg-neutral-50', q.status === 'answered' && 'opacity-60', q.status === 'hidden' && 'border border-dashed border-red-400')}>
              <button onClick={() => backend.toggleQuestionVote(q.id, me!.id)} className={cx('flex flex-col items-center rounded-lg px-2 py-1 text-xs', voted ? 'bg-brand text-white' : dark ? 'bg-white/10' : 'bg-white')}>
                <ChevronUp size={14} />
                {q.upvotes.length}
              </button>
              <div className="min-w-0 flex-1">
                <div className="text-sm">{q.text}</div>
                <div className={cx('mt-1 text-[11px]', dark ? 'text-white/50' : 'text-neutral-400')}>
                  {q.name} {q.status === 'answered' && '· ✓ answered'} {q.status === 'hidden' && '· hidden'}
                </div>
              </div>
              {mod && (
                <div className="flex flex-col gap-1">
                  <button title="Mark answered" className="rounded p-1 hover:bg-emerald-500/20" onClick={() => backend.put('questions', { ...q, status: q.status === 'answered' ? 'open' : 'answered' })}>
                    <Check size={14} />
                  </button>
                  <button title="Hide" className="rounded p-1 hover:bg-red-500/20" onClick={() => backend.put('questions', { ...q, status: q.status === 'hidden' ? 'open' : 'hidden' })}>
                    <EyeOff size={14} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PollsPanel({ session, dark }: { session: Session; dark?: boolean }) {
  const { me } = useApp();
  const [polls] = useCollection('polls');
  const [votes] = useCollection('pollVotes');
  const mod = canModerate(me?.role) || session.speakerIds.includes(me?.id ?? '');
  const [draft, setDraft] = useState<{ q: string; opts: string[] } | null>(null);
  const list = polls.filter((p) => p.sessionId === session.id && (p.status !== 'draft' || mod)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const vote = async (pollId: string, option: number) => {
    await backend.put('pollVotes', { id: `${pollId}_${me!.id}`, pollId, userId: me!.id, option });
    trackEvent('poll_vote', { targetId: pollId });
  };
  const save = async () => {
    if (!draft) return;
    const opts = draft.opts.map((o) => o.trim()).filter(Boolean);
    if (!draft.q.trim() || opts.length < 2) return toast('Question and at least 2 options needed', 'error');
    await backend.put('polls', { id: uid('poll_'), sessionId: session.id, question: draft.q.trim(), options: opts, status: 'open', createdAt: nowIso() });
    setDraft(null);
  };
  const box = dark ? 'bg-white/5 text-white' : 'bg-neutral-50';
  return (
    <div className="space-y-3 p-3">
      {mod && !draft && (
        <Button variant={dark ? 'dark' : 'outline'} className="w-full" onClick={() => setDraft({ q: '', opts: ['', ''] })}>
          <Plus size={15} /> New poll
        </Button>
      )}
      {draft && (
        <div className={cx('space-y-2 rounded-xl p-3', box)}>
          <input className={inputCls} placeholder="Poll question" value={draft.q} onChange={(e) => setDraft({ ...draft, q: e.target.value })} />
          {draft.opts.map((o, i) => (
            <input key={i} className={inputCls} placeholder={`Option ${i + 1}`} value={o} onChange={(e) => setDraft({ ...draft, opts: draft.opts.map((x, j) => (j === i ? e.target.value : x)) })} />
          ))}
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setDraft({ ...draft, opts: [...draft.opts, ''] })}>+ Option</Button>
            <div className="flex-1" />
            <Button size="sm" variant="ghost" className={dark ? 'text-white' : ''} onClick={() => setDraft(null)}>Cancel</Button>
            <Button size="sm" onClick={save}>Launch</Button>
          </div>
        </div>
      )}
      {!list.length && !draft && <Empty>No polls yet.</Empty>}
      {list.map((p) => {
      const pv = votes.filter((v) => v.pollId === p.id);
        const mine = pv.find((v) => v.userId === me?.id);
        const showResults = !!mine || p.status === 'closed' || mod;
        return (
          <div key={p.id} className={cx('space-y-2 rounded-xl p-3', box)}>
            <div className="flex items-start justify-between gap-2">
              <div className="text-sm font-semibold">{p.question}</div>
              {mod && (
                <button className="shrink-0 rounded-md bg-black/10 px-2 py-0.5 text-[11px]" onClick={() => backend.put('polls', { ...p, status: p.status === 'open' ? 'closed' : 'open' })}>
                  {p.status === 'open' ? 'Close' : 'Reopen'}
                </button>
              )}
            </div>
            {p.options.map((o, i) => {
              const n = pv.filter((v) => v.option === i).length;
              const pct = pv.length ? Math.round((n / pv.length) * 100) : 0;
              return (
                <button
                  key={i}
                  disabled={p.status !== 'open'}
                  onClick={() => vote(p.id, i)}
                  className={cx('relative block w-full overflow-hidden rounded-lg border px-3 py-2 text-left text-sm', dark ? 'border-white/15' : 'border-neutral-200 bg-white', mine?.option === i && 'border-brand ring-1 ring-brand')}
                >
                  {showResults && <span className="absolute inset-y-0 left-0 bg-brand/25" style={{ width: `${pct}%` }} />}
                  <span className="relative flex justify-between">
                    <span>{o}</span>
                    {showResults && <span className="font-semibold">{pct}%</span>}
                  </span>
                </button>
              );
            })}
            <div className={cx('text-[11px]', dark ? 'text-white/50' : 'text-neutral-400')}>
              {pv.length} votes · {p.status}
            </div>
          </div>
        );
      })}
    </div>
  );
}
