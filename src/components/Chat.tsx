import { Send } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { backend } from '../lib/backend';
import { useApp, useCollection } from '../lib/hooks';
import { track } from '../lib/tracker';
import { fmtTime, nowIso, uid } from '../lib/util';
import { Avatar, cx, Empty } from './ui';

export function Chat({ room, dark, placeholder, emptyText }: { room: string; dark?: boolean; placeholder?: string; emptyText?: string }) {
  const { me } = useApp();
  const [all] = useCollection('chat');
  const msgs = useMemo(() => all.filter((m) => m.room === room).sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [all, room]);
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [msgs.length]);

  const send = async () => {
    const t = text.trim();
    if (!t || !me) return;
    setText('');
    await backend.put('chat', { id: uid('c_'), room, userId: me.id, name: me.name, role: me.role, text: t.slice(0, 1000), createdAt: nowIso() });
    track('chat', { targetId: room });
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 space-y-3 overflow-auto p-3">
        {!msgs.length && <Empty>{emptyText ?? 'No messages yet. Say hello 👋'}</Empty>}
        {msgs.map((m) => {
          const mine = m.userId === me?.id;
          return (
            <div key={m.id} className={cx('flex gap-2', mine && 'flex-row-reverse')}>
              <Avatar name={m.name} id={m.userId} size={28} />
              <div className={cx('max-w-[78%] rounded-2xl px-3 py-2 text-sm', mine ? 'bg-brand text-white' : dark ? 'bg-white/10 text-white' : 'bg-neutral-100 text-neutral-900')}>
                <div className={cx('mb-0.5 text-[11px] font-semibold', mine ? 'text-white/80' : dark ? 'text-white/60' : 'text-neutral-500')}>
                  {m.name}
                  {m.role !== 'attendee' && <span className="ml-1 uppercase opacity-80">· {m.role}</span>}
                  <span className="ml-1 font-normal opacity-70">{fmtTime(m.createdAt)}</span>
                </div>
                <div className="whitespace-pre-wrap break-words">{m.text}</div>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <form
        className={cx('flex gap-2 border-t p-2', dark ? 'border-white/10' : 'border-neutral-200')}
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder ?? 'Type a message…'}
          className={cx('flex-1 rounded-full px-4 py-2 text-sm outline-none', dark ? 'bg-white/10 text-white placeholder:text-white/40' : 'bg-neutral-100')}
        />
        <button className="rounded-full bg-brand p-2.5 text-white hover:bg-brand-dark" aria-label="Send">
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}
