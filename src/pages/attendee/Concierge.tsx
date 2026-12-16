import { Bot, Send, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { askConcierge, recommendBooths, type ConciergeAction, type EventKnowledge } from '../../lib/ai';
import { useApp, useCollection } from '../../lib/hooks';
import { track } from '../../lib/tracker';
import type { Booth, HotspotAction, Scene } from '../../lib/types';
import { cx } from '../../components/ui';

interface Msg {
  role: 'user' | 'assistant';
  content: string;
  actions?: ConciergeAction[];
  source?: 'ai' | 'event';
}

const SUGGESTIONS = ['What is live right now?', 'Where can I find silk sarees?', 'Take me to networking', 'Kota Doria kahan milega?'];

/** “Ask AI” – a concierge that knows the venue, booths, products, agenda and FAQs, and can take you there. */
export function Concierge({ scenes, booths, onAction }: { scenes: Scene[]; booths: Booth[]; onAction: (a: HotspotAction, label: string) => void }) {
  const { me, settings } = useApp();
  const [sessions] = useCollection('sessions');
  const [profiles] = useCollection('profiles');
  const [cards] = useCollection('cards');
  const [events] = useCollection('events');
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'ask' | 'for-you'>('ask');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  const k: EventKnowledge = useMemo(
    () => ({ settings, scenes, booths, sessions, speakers: new Map(profiles.map((p) => [p.id, p.name])) }),
    [settings, scenes, booths, sessions, profiles],
  );
  const myCard = cards.find((c) => c.id === me?.id);
  const visited = useMemo(() => new Set(events.filter((e) => e.userId === me?.id && e.type === 'open_booth').map((e) => e.targetId ?? '')), [events, me?.id]);
  const picks = useMemo(() => (open && tab === 'for-you' ? recommendBooths(myCard, booths, visited) : []), [open, tab, myCard, booths, visited]);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, busy]);

  if (settings?.ai?.concierge === false) return null;

  const ask = async (q: string) => {
    if (!q.trim() || busy) return;
    const history = msgs.map(({ role, content }) => ({ role, content }));
    setMsgs((m) => [...m, { role: 'user', content: q.trim() }]);
    setText('');
    setBusy(true);
    track('ai_ask');
    try {
      const r = await askConcierge(q.trim(), history, k);
      setMsgs((m) => [...m, { role: 'assistant', content: r.text, actions: r.actions, source: r.source }]);
    } finally {
      setBusy(false);
    }
  };
  const go = (a: ConciergeAction) => {
    setOpen(false);
    onAction(a.action, a.label);
  };

  return (
    <>
      <div className={cx('fixed bottom-[148px] right-3 z-40 sm:bottom-6 sm:right-5', open && 'pointer-events-none opacity-0')}>
      <button
        onClick={() => setOpen(!open)}
        className="glass-btn shine flex items-center gap-2 rounded-full p-1.5 text-sm font-semibold sm:py-2 sm:pl-2 sm:pr-4"
        aria-label="Ask AI"
      >
        <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-amber-400">
          <span className="absolute inset-0 animate-pulsering rounded-full bg-fuchsia-400/60" />
          <Sparkles size={16} className="relative" />
        </span>
        <span className="hidden sm:inline">Ask AI</span>
      </button>
      </div>
      {open && (
        <div className="glass pointer-events-auto fixed inset-x-2 bottom-2 z-50 flex max-h-[78svh] animate-fadeup flex-col overflow-hidden rounded-3xl text-white shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[380px]">
          <div className="flex items-center gap-3 border-b border-white/10 p-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-amber-400"><Bot size={18} /></span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">Event concierge</div>
              <div className="text-[11px] text-white/60">Booths, products, agenda & directions</div>
            </div>
            <button onClick={() => setOpen(false)} className="rounded-full p-1.5 hover:bg-white/10" aria-label="Close"><X size={18} /></button>
          </div>
          <div className="grid grid-cols-2 gap-1 p-2 text-sm">
            {(['ask', 'for-you'] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)} className={cx('rounded-xl py-1.5', tab === t ? 'bg-white/20 font-semibold' : 'text-white/60 hover:bg-white/10')}>
                {t === 'ask' ? 'Ask' : 'Picked for you'}
              </button>
            ))}
          </div>
          {tab === 'ask' ? (
            <>
              <div ref={list} className="min-h-[160px] flex-1 space-y-3 overflow-y-auto px-3 pb-3">
                {!msgs.length && (
                  <div className="space-y-2 pt-1">
                    <p className="text-sm text-white/80">Hi {me?.name.split(' ')[0]}! Ask me anything about {settings?.name ?? 'the event'}.</p>
                    <div className="flex flex-wrap gap-1.5">
                      {SUGGESTIONS.map((s) => (
                        <button key={s} onClick={() => ask(s)} className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs hover:bg-white/20">{s}</button>
                      ))}
                    </div>
                  </div>
                )}
                {msgs.map((m, i) => (
                  <div key={i} className={cx('flex', m.role === 'user' && 'justify-end')}>
                    <div className={cx('max-w-[88%] whitespace-pre-line rounded-2xl px-3 py-2 text-sm', m.role === 'user' ? 'bg-brand text-white' : 'bg-white/12 bg-white/10')}>
                      {m.content}
                      {m.actions && m.actions.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {m.actions.map((a) => (
                            <button key={a.label} onClick={() => go(a)} className="glass-btn rounded-full px-3 py-1 text-xs font-semibold hover:bg-brand/70">{a.label} →</button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {busy && <div className="flex gap-1 px-2 py-1"><span className="h-2 w-2 animate-bounce rounded-full bg-white/70" /><span className="h-2 w-2 animate-bounce rounded-full bg-white/70 [animation-delay:.15s]" /><span className="h-2 w-2 animate-bounce rounded-full bg-white/70 [animation-delay:.3s]" /></div>}
              </div>
              <form className="flex gap-2 border-t border-white/10 p-2" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type in English or Hindi…" className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/30" />
                <button className="flex h-10 w-10 items-center justify-center rounded-full bg-brand disabled:opacity-40" disabled={!text.trim() || busy} aria-label="Send"><Send size={16} /></button>
              </form>
            </>
          ) : (
            <div className="space-y-2 overflow-y-auto px-3 pb-3">
              {!myCard?.interests.length && <p className="rounded-xl bg-white/10 p-3 text-xs text-white/80">Add your interests in My profile to get sharper picks.</p>}
              {picks.map(({ b, why }) => (
                <button key={b.id} onClick={() => go({ label: b.name, action: { type: 'booth', boothId: b.id } })} className="flex w-full items-center gap-3 rounded-2xl bg-white/10 p-3 text-left hover:bg-white/20">
                  <span className="h-10 w-10 shrink-0 rounded-xl" style={{ background: b.color ?? 'rgb(var(--brand))' }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{b.name}</span>
                    <span className="block truncate text-xs text-white/60">{why}</span>
                  </span>
                  <span className="text-xs font-semibold">Visit →</span>
                </button>
              ))}
              <button onClick={() => go({ label: 'People', action: { type: 'hub', section: 'people' } })} className="w-full rounded-2xl border border-white/15 p-3 text-sm hover:bg-white/10">People you should meet (AI match) →</button>
            </div>
          )}
          <div className="border-t border-white/10 px-3 py-1.5 text-[10px] text-white/45">
            {msgs.some((m) => m.source === 'ai') ? 'Answers by AI from event information.' : 'Answers come from this event’s booths, agenda and FAQs.'}
          </div>
        </div>
      )}
    </>
  );
}
