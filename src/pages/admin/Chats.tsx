import { useMemo, useState } from 'react';
import { useApp, useCollection } from '../../lib/hooks';
import { fmtTime, isStaff } from '../../lib/util';
import { Chat } from '../../components/Chat';
import { Avatar, Badge, cx, Empty } from '../../components/ui';
import { PageHeader } from './AdminApp';

/** Inbox for help-desk and booth chats. Exhibitors only see their own booth's conversations. */
export default function ChatsPage() {
  const { me } = useApp();
  const [chat] = useCollection('chat');
  const [booths] = useCollection('booths');
  const [room, setRoom] = useState<string | null>(null);

  const threads = useMemo(() => {
    const map = new Map<string, { room: string; last: string; visitor: string; preview: string; kind: string }>();
    chat
      .filter((m) => m.room.startsWith('helpdesk:') || m.room.startsWith('booth:'))
      .filter((m) => isStaff(me?.role) || (me?.boothId && m.room.startsWith(`booth:${me.boothId}:`)))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .forEach((m) => {
        const visitorId = m.room.split(':').pop()!;
        const prev = map.get(m.room);
        const visitor = m.userId === visitorId ? m.name : prev?.visitor ?? 'Visitor';
        const kind = m.room.startsWith('helpdesk:') ? 'Help desk' : booths.find((b) => b.id === m.room.split(':')[1])?.name ?? 'Booth';
        map.set(m.room, { room: m.room, last: m.createdAt, visitor, preview: `${m.name}: ${m.text}`, kind });
      });
    return [...map.values()].sort((a, b) => b.last.localeCompare(a.last));
  }, [chat, me, booths]);

  const current = threads.find((t) => t.room === room) ?? threads[0];
  return (
    <div className="flex h-full flex-col">
      <PageHeader title={isStaff(me?.role) ? 'Help desk & booth chats' : 'Visitor chats'} sub="Reply to visitors in real time." />
      <div className="flex min-h-0 flex-1">
        <div className="w-80 shrink-0 overflow-auto border-r bg-white">
          {!threads.length && <Empty>No conversations yet.</Empty>}
          {threads.map((t) => (
            <button key={t.room} onClick={() => setRoom(t.room)} className={cx('flex w-full gap-3 border-b px-3 py-3 text-left hover:bg-neutral-50', current?.room === t.room && 'bg-brand/5')}>
              <Avatar name={t.visitor} id={t.room} size={34} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-sm font-medium">{t.visitor}</span>
                  <span className="shrink-0 text-[10px] text-neutral-400">{fmtTime(t.last)}</span>
                </div>
                <Badge color={t.kind === 'Help desk' ? 'blue' : 'yellow'}>{t.kind}</Badge>
                <div className="truncate text-xs text-neutral-500">{t.preview}</div>
              </div>
            </button>
          ))}
        </div>
        <div className="min-w-0 flex-1 bg-white">{current ? <Chat key={current.room} room={current.room} /> : <Empty>Select a conversation.</Empty>}</div>
      </div>
    </div>
  );
}
