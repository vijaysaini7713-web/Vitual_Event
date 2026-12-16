import {
  Bookmark, BookmarkCheck, Briefcase, CalendarDays, CalendarPlus, Check, ClipboardList, Contact, Download, Globe, HelpCircle, Image as ImageIcon,
  MessageCircle, Mic2, Search, Sparkles, Store, ThumbsUp, UserCircle2, UserPlus, Users, X, Clock, Share2, Camera, Briefcase as BriefcaseIcon, PlayCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { backend } from '../../lib/backend';
import { useApp, useCollection } from '../../lib/hooks';
import { track } from '../../lib/tracker';
import type { Booth, Card, Connection, MediaItem, Meeting, Quiz, Session } from '../../lib/types';
import { downloadBlob, downloadCsv, fmtTime, nowIso, uid } from '../../lib/util';
import { Chat } from '../../components/Chat';
import { MediaThumb } from '../../components/MediaPicker';
import { Avatar, Badge, Button, cx, Empty, Field, inputCls, Modal, Tabs, toast } from '../../components/ui';

export type HubSection = 'agenda' | 'speakers' | 'people' | 'exhibitors' | 'briefcase' | 'meetings' | 'quiz' | 'posters' | 'help' | 'profile';

export const HUB_ITEMS: { id: HubSection; label: string; icon: typeof Users }[] = [
  { id: 'agenda', label: 'Agenda', icon: CalendarDays },
  { id: 'speakers', label: 'Speakers', icon: Mic2 },
  { id: 'people', label: 'Attendees & AI match', icon: Users },
  { id: 'exhibitors', label: 'Exhibitor finder', icon: Store },
  { id: 'briefcase', label: 'Briefcase', icon: Briefcase },
  { id: 'meetings', label: 'My meetings', icon: Clock },
  { id: 'quiz', label: 'Quiz & feedback', icon: ClipboardList },
  { id: 'posters', label: 'E-poster gallery', icon: ImageIcon },
  { id: 'help', label: 'Help & FAQ', icon: HelpCircle },
  { id: 'profile', label: 'My profile', icon: UserCircle2 },
];

// ---------------- helpers ----------------
export const dmRoom = (a: string, b: string) => `dm:${[a, b].sort().join(':')}`;

export function icsDownload(title: string, startIso: string, minutes: number, description = '') {
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const s = new Date(startIso);
  const e = new Date(s.getTime() + minutes * 60000);
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//VirtualEvent//EN', 'BEGIN:VEVENT',
    `UID:${uid()}@virtual-event`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(s)}`, `DTEND:${f(e)}`,
    `SUMMARY:${title.replace(/\n/g, ' ')}`, `DESCRIPTION:${description.replace(/\n/g, ' ')} ${location.origin}`, 'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  downloadBlob(`${title.replace(/\W+/g, '-').slice(0, 40)}.ics`, new Blob([ics], { type: 'text/calendar' }));
}

export function useMyCard() {
  const { me } = useApp();
  useEffect(() => {
    if (!me) return;
    backend.get('cards', me.id).then((c) => {
      if (!c)
        backend
          .put('cards', { id: me.id, name: me.name, company: me.company, designation: me.designation, city: me.city, interests: [], role: me.role, visible: true, updatedAt: nowIso() })
          .catch(() => {});
    });
  }, [me?.id]);
}

function useSaved(kind: 'media' | 'session') {
  const { me } = useApp();
  const [saved] = useCollection('saved');
  const mine = saved.filter((s) => s.userId === me?.id && s.kind === kind);
  const has = (id: string) => mine.some((s) => s.targetId === id);
  const toggle = async (id: string) => {
    if (!me) return;
    const key = `${me.id}_${kind}_${id}`;
    if (has(id)) await backend.remove('saved', key);
    else {
      await backend.put('saved', { id: key, userId: me.id, kind, targetId: id, createdAt: nowIso() });
      toast(kind === 'media' ? 'Saved to your briefcase' : 'Added to My Agenda', 'success');
    }
  };
  return { mine, has, toggle };
}

export function SaveButton({ mediaId, dark }: { mediaId: string; dark?: boolean }) {
  const { has, toggle } = useSaved('media');
  const on = has(mediaId);
  return (
    <button onClick={() => toggle(mediaId)} className={cx('flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm', dark ? 'bg-white/10 text-white hover:bg-white/20' : 'border hover:bg-neutral-50')}>
      {on ? <BookmarkCheck size={15} className="text-brand" /> : <Bookmark size={15} />} {on ? 'In briefcase' : 'Save to briefcase'}
    </button>
  );
}

// ---------------- hub shell ----------------
export function HubRail({ onOpen, badges }: { onOpen: (s: HubSection) => void; badges: Partial<Record<HubSection, number>> }) {
  return (
    <div className="glass absolute left-3 top-1/2 z-10 hidden -translate-y-1/2 flex-col gap-1 rounded-2xl p-1.5 shadow-2xl sm:flex">
      {HUB_ITEMS.map((i) => (
        <button key={i.id} onClick={() => onOpen(i.id)} className="shine group relative rounded-xl p-2.5 text-white/80 transition duration-300 hover:scale-110 hover:bg-white/15 hover:text-white" title={i.label}>
          <i.icon size={18} />
          {badges[i.id] ? <span className="absolute right-1 top-1 min-w-[16px] rounded-full bg-red-600 px-1 text-[10px] font-bold leading-4">{badges[i.id]}</span> : null}
          <span className="pointer-events-none absolute left-12 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg bg-black/80 px-2.5 py-1 text-xs opacity-0 transition group-hover:opacity-100">{i.label}</span>
        </button>
      ))}
    </div>
  );
}

export function HubPanel({
  section,
  onSection,
  onClose,
  onOpenMedia,
  onOpenBooth,
  onJoinSession,
  onHelpChat,
}: {
  section: HubSection | null;
  onSection: (s: HubSection) => void;
  onClose: () => void;
  onOpenMedia: (m: MediaItem, list?: MediaItem[]) => void;
  onOpenBooth: (id: string) => void;
  onJoinSession: (id: string) => void;
  onHelpChat: () => void;
}) {
  if (!section) return null;
  const item = HUB_ITEMS.find((i) => i.id === section)!;
  return (
    <div className="fixed inset-0 z-40 flex bg-black/30" onMouseDown={onClose}>
      <div onMouseDown={(e) => e.stopPropagation()} className="flex h-full w-full max-w-xl animate-fadeup flex-col bg-white shadow-2xl sm:ml-0">
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <item.icon size={18} className="text-brand" />
          <div className="flex-1 font-semibold">{item.label}</div>
          <button onClick={onClose} className="rounded-full p-1 hover:bg-neutral-100" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="flex gap-1 overflow-x-auto border-b px-2 py-1.5 scrollbar-none">
          {HUB_ITEMS.map((i) => (
            <button key={i.id} onClick={() => onSection(i.id)} className={cx('flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs', i.id === section ? 'bg-brand text-white' : 'text-neutral-600 hover:bg-neutral-100')}>
              <i.icon size={13} /> {i.label}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          {section === 'agenda' && <AgendaSection onJoin={onJoinSession} />}
          {section === 'speakers' && <SpeakersSection onJoin={onJoinSession} />}
          {section === 'people' && <PeopleSection />}
          {section === 'exhibitors' && <ExhibitorFinder onOpenBooth={onOpenBooth} />}
          {section === 'briefcase' && <BriefcaseSection onOpen={onOpenMedia} />}
          {section === 'meetings' && <MeetingsSection />}
          {section === 'quiz' && <QuizSection />}
          {section === 'posters' && <PosterSection onOpen={onOpenMedia} />}
          {section === 'help' && <HelpSection onHelpChat={onHelpChat} />}
          {section === 'profile' && <ProfileSection />}
        </div>
      </div>
    </div>
  );
}

// ---------------- agenda ----------------
function AgendaSection({ onJoin }: { onJoin: (id: string) => void }) {
  const [sessions] = useCollection('sessions');
  const [cards] = useCollection('cards');
  const { has, toggle } = useSaved('session');
  const [mineOnly, setMineOnly] = useState(false);
  const list = [...sessions]
    .filter((s) => !mineOnly || has(s.id))
    .sort((a, b) => (a.status === 'live' ? -1 : b.status === 'live' ? 1 : (a.startsAt ?? '').localeCompare(b.startsAt ?? '')));
  return (
    <div className="space-y-3 p-4">
      <Tabs value={mineOnly ? 'mine' : 'all'} onChange={(v) => setMineOnly(v === 'mine')} tabs={[{ id: 'all', label: 'Full agenda' }, { id: 'mine', label: 'My agenda' }]} />
      {!list.length && <Empty>{mineOnly ? 'Bookmark sessions to build your agenda.' : 'No sessions yet.'}</Empty>}
      {list.map((s) => (
        <div key={s.id} className={cx('rounded-2xl border p-4', s.status === 'live' ? 'border-red-200 bg-red-50' : 'border-neutral-200')}>
          <div className="flex items-center gap-2 text-xs">
            {s.status === 'live' ? <Badge color="red">● LIVE</Badge> : s.status === 'ended' ? <Badge>Ended</Badge> : <Badge color="blue">Upcoming</Badge>}
            {s.startsAt && <span className="text-neutral-500">{fmtTime(s.startsAt)}</span>}
            <div className="flex-1" />
            <button onClick={() => toggle(s.id)} title="My agenda" className="rounded p-1 hover:bg-black/5">{has(s.id) ? <BookmarkCheck size={16} className="text-brand" /> : <Bookmark size={16} />}</button>
          </div>
          <div className="mt-2 font-semibold">{s.title}</div>
          {s.description && <p className="mt-1 text-sm text-neutral-600">{s.description}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {s.speakerIds.map((id) => cards.find((c) => c.id === id)).filter(Boolean).map((c) => (
              <span key={c!.id} className="flex items-center gap-1.5 rounded-full bg-neutral-100 py-0.5 pl-0.5 pr-2 text-xs"><Avatar name={c!.name} id={c!.id} size={20} /> {c!.name}</span>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <Button size="sm" variant={s.status === 'live' ? 'danger' : 'outline'} onClick={() => onJoin(s.id)}>{s.status === 'live' ? 'Join now' : 'Open stage'}</Button>
            {s.startsAt && s.status !== 'ended' && (
              <Button size="sm" variant="ghost" onClick={() => icsDownload(s.title, s.startsAt!, 60, s.description)}><CalendarPlus size={14} /> Add to calendar</Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------- speakers ----------------
function SpeakersSection({ onJoin }: { onJoin: (id: string) => void }) {
  const [sessions] = useCollection('sessions');
  const [cards] = useCollection('cards');
  const ids = Array.from(new Set(sessions.flatMap((s) => s.speakerIds)));
  const speakers = ids.map((id) => cards.find((c) => c.id === id)).filter(Boolean) as Card[];
  if (!speakers.length) return <Empty>Speakers will appear here.</Empty>;
  return (
    <div className="grid gap-3 p-4">
      {speakers.map((c) => (
        <div key={c.id} className="flex gap-4 rounded-2xl border p-4">
          <Avatar name={c.name} id={c.id} size={64} />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{c.name}</div>
            <div className="text-sm text-neutral-500">{[c.designation, c.company].filter(Boolean).join(' · ')}</div>
            {c.bio && <p className="mt-2 text-sm text-neutral-700">{c.bio}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              {sessions.filter((s) => s.speakerIds.includes(c.id)).map((s) => (
                <Button key={s.id} size="sm" variant="outline" onClick={() => onJoin(s.id)}><Mic2 size={13} /> {s.title}</Button>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------- attendees, AI match, business cards ----------------
function matchScore(me: Card | undefined, other: Card) {
  if (!me) return { score: 0, why: [] as string[] };
  const shared = other.interests.filter((i) => me.interests.includes(i));
  let score = shared.length * 3;
  const why = shared.length ? [`${shared.length} shared interest${shared.length > 1 ? 's' : ''}: ${shared.join(', ')}`] : [];
  const look = (me.lookingFor ?? '').toLowerCase();
  const theirs = `${other.designation ?? ''} ${other.company ?? ''} ${other.bio ?? ''} ${other.interests.join(' ')}`.toLowerCase();
  const hits = look.split(/[\s,]+/).filter((w) => w.length > 3 && theirs.includes(w));
  if (hits.length) {
    score += hits.length * 2;
    why.push(`matches what you are looking for (${hits.slice(0, 3).join(', ')})`);
  }
  if (me.city && other.city && me.city.toLowerCase() === other.city.toLowerCase()) {
    score += 1;
    why.push(`also in ${other.city}`);
  }
  if (other.role === 'exhibitor' || other.role === 'speaker') score += 0.5;
  return { score, why };
}

function PeopleSection() {
  const { me } = useApp();
  const [cards] = useCollection('cards');
  const [conns] = useCollection('connections');
  const [tab, setTab] = useState<'ai' | 'all' | 'requests' | 'cards'>('ai');
  const [q, setQ] = useState('');
  const [view, setView] = useState<Card | null>(null);
  const [dm, setDm] = useState<Card | null>(null);
  const myCard = cards.find((c) => c.id === me?.id);
  const others = cards.filter((c) => c.id !== me?.id && c.visible);
  const connOf = (id: string) => conns.find((c) => (c.from === me?.id && c.to === id) || (c.to === me?.id && c.from === id));
  const received = conns.filter((c) => c.to === me?.id && c.status === 'pending');
  const sent = conns.filter((c) => c.from === me?.id && c.status === 'pending');
  const accepted = conns.filter((c) => c.status === 'accepted' && (c.from === me?.id || c.to === me?.id));

  const ranked = useMemo(
    () => others.map((c) => ({ c, ...matchScore(myCard, c) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 20),
    [others, myCard],
  );
  const filtered = others.filter((c) => `${c.name} ${c.company ?? ''} ${c.designation ?? ''} ${c.city ?? ''} ${c.interests.join(' ')}`.toLowerCase().includes(q.toLowerCase()));

  const sendCard = async (c: Card) => {
    if (!me) return;
    await backend.put('connections', {
      id: `${me.id}_${c.id}`, from: me.id, to: c.id, status: 'pending', createdAt: nowIso(),
      fromContact: { name: me.name, email: me.email, phone: me.phone, company: me.company },
    });
    track('connect', { targetId: c.id });
    toast(`Business card sent to ${c.name}`, 'success');
  };
  const answer = async (c: Connection, ok: boolean) => {
    if (!me) return;
    await backend.put('connections', { ...c, status: ok ? 'accepted' : 'declined', toContact: ok ? { name: me.name, email: me.email, phone: me.phone, company: me.company } : undefined });
    if (ok) track('connect', { targetId: c.from });
  };
  const contactOf = (c: Connection) => (c.from === me?.id ? c.toContact : c.fromContact);
  const otherId = (c: Connection) => (c.from === me?.id ? c.to : c.from);

  const PersonRow = ({ c, why }: { c: Card; why?: string[] }) => {
    const conn = connOf(c.id);
    return (
      <div className="flex gap-3 rounded-2xl border p-3">
        <button onClick={() => setView(c)}><Avatar name={c.name} id={c.id} size={44} /></button>
        <div className="min-w-0 flex-1">
          <button onClick={() => setView(c)} className="text-left font-semibold hover:underline">{c.name}</button>
          <div className="truncate text-xs text-neutral-500">{[c.designation, c.company, c.city].filter(Boolean).join(' · ')}</div>
          {why?.length ? <div className="mt-1 flex items-start gap-1 text-xs text-violet-700"><Sparkles size={12} className="mt-0.5 shrink-0" /> {why.join(' · ')}</div> : null}
          <div className="mt-1 flex flex-wrap gap-1">{c.interests.slice(0, 4).map((i) => <Badge key={i}>{i}</Badge>)}</div>
        </div>
        <div className="flex flex-col items-end gap-1">
          {c.role !== 'attendee' && <Badge color="purple">{c.role}</Badge>}
          {!conn ? (
            <Button size="sm" variant="outline" onClick={() => sendCard(c)}><UserPlus size={13} /> Send card</Button>
          ) : conn.status === 'accepted' ? (
            <Button size="sm" variant="outline" onClick={() => setDm(c)}><MessageCircle size={13} /> Message</Button>
          ) : conn.status === 'pending' ? (
            <Badge color="yellow">{conn.from === me?.id ? 'Request sent' : 'Wants to connect'}</Badge>
          ) : <Badge>Declined</Badge>}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3 p-4">
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'ai', label: <span className="flex items-center justify-center gap-1"><Sparkles size={12} /> AI room</span> },
          { id: 'all', label: 'Attendees' },
          { id: 'requests', label: `Requests${received.length ? ` (${received.length})` : ''}` },
          { id: 'cards', label: `My cards (${accepted.length})` },
        ]}
      />
      {tab === 'ai' && (
        <>
          <div className="rounded-xl bg-violet-50 p-3 text-xs text-violet-800">
            People suggested for you from your interests and what you are looking for. Add interests in <b>My profile</b> for better matches.
          </div>
          {!ranked.length ? <Empty>No matches yet – add your interests in My profile.</Empty> : ranked.map((x) => <PersonRow key={x.c.id} c={x.c} why={x.why} />)}
        </>
      )}
      {tab === 'all' && (
        <>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-2.5 text-neutral-400" />
            <input className={cx(inputCls, 'pl-9')} placeholder="Search name, company, city, interest…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {!filtered.length ? <Empty>No attendees found.</Empty> : filtered.map((c) => <PersonRow key={c.id} c={c} />)}
        </>
      )}
      {tab === 'requests' && (
        <>
          <div className="text-xs font-semibold uppercase text-neutral-400">Received</div>
          {!received.length && <Empty>No pending requests.</Empty>}
          {received.map((c) => (
            <div key={c.id} className="flex items-center gap-3 rounded-2xl border p-3">
              <Avatar name={c.fromContact.name} id={c.from} size={40} />
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{c.fromContact.name}</div>
                <div className="text-xs text-neutral-500">{c.fromContact.company} wants to exchange business cards</div>
              </div>
              <Button size="sm" variant="success" onClick={() => answer(c, true)}><Check size={14} /> Accept</Button>
              <Button size="sm" variant="ghost" onClick={() => answer(c, false)}>Decline</Button>
            </div>
          ))}
          <div className="pt-2 text-xs font-semibold uppercase text-neutral-400">Sent</div>
          {!sent.length ? <Empty>No pending sent requests.</Empty> : sent.map((c) => <div key={c.id} className="rounded-xl bg-neutral-50 px-3 py-2 text-sm">{cards.find((x) => x.id === c.to)?.name ?? 'Someone'} · waiting</div>)}
        </>
      )}
      {tab === 'cards' && (
        <>
          {!!accepted.length && (
            <Button size="sm" variant="outline" onClick={() => downloadCsv('my-business-cards.csv', accepted.map((c) => ({ ...contactOf(c) })))}><Download size={14} /> Export contacts</Button>
          )}
          {!accepted.length ? <Empty>Exchanged business cards appear here with contact details.</Empty> : accepted.map((c) => {
            const k = contactOf(c);
            const card = cards.find((x) => x.id === otherId(c));
            return (
              <div key={c.id} className="flex items-center gap-3 rounded-2xl border p-3">
                <Avatar name={k?.name ?? '?'} id={otherId(c)} size={44} />
                <div className="min-w-0 flex-1 text-sm">
                  <div className="font-semibold">{k?.name}</div>
                  <div className="text-xs text-neutral-500">{k?.company}</div>
                  <div className="text-xs">{k?.email} {k?.phone && `· ${k.phone}`}</div>
                </div>
                {card && <Button size="sm" variant="outline" onClick={() => setDm(card)}><MessageCircle size={13} /></Button>}
              </div>
            );
          })}
        </>
      )}
      <Modal open={!!view} onClose={() => setView(null)} title={view?.name}>
        {view && (
          <div className="space-y-3 p-5">
            <div className="flex items-center gap-3">
              <Avatar name={view.name} id={view.id} size={64} />
              <div>
                <div className="text-lg font-semibold">{view.name}</div>
                <div className="text-sm text-neutral-500">{[view.designation, view.company, view.city].filter(Boolean).join(' · ')}</div>
              </div>
            </div>
            {view.bio && <p className="text-sm">{view.bio}</p>}
            {view.lookingFor && <p className="text-sm"><b>Looking for:</b> {view.lookingFor}</p>}
            <div className="flex flex-wrap gap-1">{view.interests.map((i) => <Badge key={i}>{i}</Badge>)}</div>
            {view.linkedin && <a className="text-sm text-sky-600 underline" href={view.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>}
            {!connOf(view.id) && <Button onClick={() => { sendCard(view); setView(null); }}><UserPlus size={15} /> Send business card</Button>}
          </div>
        )}
      </Modal>
      <Modal open={!!dm} onClose={() => setDm(null)} title={dm ? `Chat with ${dm.name}` : ''}>
        {dm && me && <div className="h-[60vh]"><Chat room={dmRoom(me.id, dm.id)} emptyText="Say hello 👋" /></div>}
      </Modal>
    </div>
  );
}

// ---------------- exhibitor finder ----------------
function ExhibitorFinder({ onOpenBooth }: { onOpenBooth: (id: string) => void }) {
  const [booths] = useCollection('booths');
  const [q, setQ] = useState('');
  const list = booths.filter((b) => `${b.name} ${b.tagline ?? ''} ${b.description ?? ''} ${b.products.map((p) => p.name).join(' ')}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-3 p-4">
      <div className="relative">
        <Search size={15} className="absolute left-3 top-2.5 text-neutral-400" />
        <input className={cx(inputCls, 'pl-9')} placeholder="Search exhibitors, products, regions…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </div>
      {!list.length && <Empty>No exhibitors match “{q}”.</Empty>}
      {list.map((b) => (
        <button key={b.id} onClick={() => onOpenBooth(b.id)} className="flex w-full gap-3 rounded-2xl border p-3 text-left hover:border-brand hover:shadow">
          <Avatar name={b.name} id={b.id} size={44} />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{b.name}</div>
            <div className="text-xs text-neutral-500">{b.tagline}</div>
            <div className="mt-1 line-clamp-2 text-xs text-neutral-600">{b.description}</div>
            <div className="mt-1 flex flex-wrap gap-1">
              {!!b.products.length && <Badge color="yellow">{b.products.length} products</Badge>}
              {!!b.brochureIds.length && <Badge color="blue">{b.brochureIds.length} brochures</Badge>}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}

// ---------------- briefcase ----------------
function BriefcaseSection({ onOpen }: { onOpen: (m: MediaItem, list?: MediaItem[]) => void }) {
  const { mine, toggle } = useSaved('media');
  const [media] = useCollection('media');
  const items = mine.map((s) => media.find((m) => m.id === s.targetId)).filter(Boolean) as MediaItem[];
  if (!items.length) return <Empty>Tap “Save to briefcase” on any brochure or video to keep it here – then download everything after the event.</Empty>;
  return (
    <div className="space-y-2 p-4">
      {items.map((m) => (
        <div key={m.id} className="flex items-center gap-3 rounded-xl border p-2">
          <button onClick={() => onOpen(m, items)}><MediaThumb item={m} className="h-12 w-20 rounded-lg" /></button>
          <button onClick={() => onOpen(m, items)} className="min-w-0 flex-1 truncate text-left text-sm font-medium">{m.name}</button>
          <Badge color="blue">{m.kind}</Badge>
          <button onClick={() => toggle(m.id)} className="rounded p-1.5 text-neutral-400 hover:bg-red-50 hover:text-red-600" title="Remove"><X size={15} /></button>
        </div>
      ))}
    </div>
  );
}

// ---------------- meetings ----------------
export function slotsFor(days = 3) {
  const out: Date[] = [];
  const now = new Date();
  for (let d = 0; d < days; d++) {
    for (let h = 10; h < 18; h++) {
      for (const m of [0, 30]) {
        const t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, h, m);
        if (t.getTime() > now.getTime() + 15 * 60000) out.push(t);
      }
    }
  }
  return out;
}

export function BookMeeting({ booth, person, onDone }: { booth?: Booth; person?: Card; onDone: () => void }) {
  const { me } = useApp();
  const [meetings] = useCollection('meetings');
  const [slot, setSlot] = useState('');
  const [note, setNote] = useState('');
  const taken = new Set(meetings.filter((m) => (booth ? m.boothId === booth.id : m.withUserId === person?.id) && m.status !== 'declined' && m.status !== 'cancelled').map((m) => m.start));
  const slots = slotsFor();
  const days = Array.from(new Set(slots.map((s) => s.toDateString())));
  const book = async () => {
    if (!me || !slot) return toast('Pick a time slot', 'error');
    const m: Meeting = { id: uid('mt_'), requesterId: me.id, requesterName: me.name, boothId: booth?.id, withUserId: person?.id, start: slot, minutes: 30, note, status: 'requested', createdAt: nowIso() };
    await backend.put('meetings', m);
    track('meeting_request', { targetId: booth?.id ?? person?.id });
    toast('Meeting requested – you will be notified when it is confirmed', 'success');
    onDone();
  };
  return (
    <div className="space-y-3 p-5">
      <div className="text-sm text-neutral-600">30-minute video/chat meeting with <b>{booth?.name ?? person?.name}</b>.</div>
      {days.map((d) => (
        <div key={d}>
          <div className="mb-1 text-xs font-semibold text-neutral-500">{new Date(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
          <div className="flex flex-wrap gap-1.5">
            {slots.filter((s) => s.toDateString() === d).map((s) => {
              const iso = s.toISOString();
              const busy = taken.has(iso);
              return (
                <button key={iso} disabled={busy} onClick={() => setSlot(iso)} className={cx('rounded-lg border px-2.5 py-1 text-xs', slot === iso ? 'border-brand bg-brand text-white' : busy ? 'cursor-not-allowed bg-neutral-100 text-neutral-300 line-through' : 'hover:border-brand')}>
                  {s.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <Field label="What would you like to discuss?"><textarea className={inputCls} rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <Button className="w-full" onClick={book} disabled={!slot}><CalendarPlus size={15} /> Request meeting</Button>
    </div>
  );
}

function MeetingsSection() {
  const { me } = useApp();
  const [meetings] = useCollection('meetings');
  const [booths] = useCollection('booths');
  const [cards] = useCollection('cards');
  const mine = meetings.filter((m) => m.requesterId === me?.id || m.withUserId === me?.id).sort((a, b) => a.start.localeCompare(b.start));
  const [chat, setChat] = useState<Meeting | null>(null);
  const title = (m: Meeting) => (m.boothId ? booths.find((b) => b.id === m.boothId)?.name : m.requesterId === me?.id ? cards.find((c) => c.id === m.withUserId)?.name : m.requesterName) ?? 'Meeting';
  const room = (m: Meeting) => (m.boothId ? `booth:${m.boothId}:${m.requesterId}` : dmRoom(m.requesterId, m.withUserId!));
  if (!mine.length) return <Empty>Book a meeting from any booth (“Book a meeting”) or from an attendee’s profile.</Empty>;
  return (
    <div className="space-y-2 p-4">
      {mine.map((m) => {
        const incoming = m.withUserId === me?.id && m.status === 'requested';
        return (
          <div key={m.id} className="rounded-2xl border p-3">
            <div className="flex items-center gap-2">
              <div className="flex-1 font-semibold">{title(m)}</div>
              <Badge color={m.status === 'confirmed' ? 'green' : m.status === 'requested' ? 'yellow' : 'neutral'}>{m.status}</Badge>
            </div>
            <div className="text-sm text-neutral-600">{fmtTime(m.start)} · {m.minutes} min</div>
            {m.note && <div className="mt-1 text-xs text-neutral-500">“{m.note}”</div>}
            <div className="mt-2 flex flex-wrap gap-2">
              {incoming && (
                <>
                  <Button size="sm" variant="success" onClick={() => backend.put('meetings', { ...m, status: 'confirmed' })}>Accept</Button>
                  <Button size="sm" variant="ghost" onClick={() => backend.put('meetings', { ...m, status: 'declined' })}>Decline</Button>
                </>
              )}
              {m.status === 'confirmed' && <Button size="sm" variant="outline" onClick={() => setChat(m)}><MessageCircle size={13} /> Open meeting chat</Button>}
              <Button size="sm" variant="ghost" onClick={() => icsDownload(`Meeting: ${title(m)}`, m.start, m.minutes, m.note)}><CalendarPlus size={13} /> Calendar</Button>
              {m.requesterId === me?.id && m.status !== 'cancelled' && <Button size="sm" variant="ghost" onClick={() => backend.put('meetings', { ...m, status: 'cancelled' })}>Cancel</Button>}
            </div>
          </div>
        );
      })}
      <Modal open={!!chat} onClose={() => setChat(null)} title={chat ? title(chat) : ''}>
        {chat && <div className="h-[60vh]"><Chat room={room(chat)} /></div>}
      </Modal>
    </div>
  );
}

// ---------------- quiz & feedback ----------------
function QuizSection() {
  const { me } = useApp();
  const [quizzes] = useCollection('quizzes');
  const [responses] = useCollection('quizResponses');
  const [active, setActive] = useState<Quiz | null>(null);
  const open = quizzes.filter((q) => q.status === 'open');
  const myResp = (id: string) => responses.find((r) => r.quizId === id && r.userId === me?.id);
  if (active) return <TakeQuiz quiz={active} onDone={() => setActive(null)} />;
  return (
    <div className="space-y-2 p-4">
      {!open.length && <Empty>No active quiz or feedback right now.</Empty>}
      {open.map((q) => {
        const r = myResp(q.id);
        return (
          <div key={q.id} className="flex items-center gap-3 rounded-2xl border p-3">
            <div className={cx('rounded-xl p-2', q.kind === 'quiz' ? 'bg-amber-100 text-amber-700' : 'bg-sky-100 text-sky-700')}>{q.kind === 'quiz' ? <Sparkles size={18} /> : <ThumbsUp size={18} />}</div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{q.title}</div>
              <div className="text-xs text-neutral-500">{q.kind === 'quiz' ? 'Quiz' : 'Feedback'} · {q.questions.length} questions</div>
            </div>
            {r ? <Badge color="green">{q.kind === 'quiz' ? `Score ${r.score}/${q.questions.filter((x) => x.type === 'choice').length}` : 'Thanks!'}</Badge> : <Button size="sm" onClick={() => setActive(q)}>Start</Button>}
          </div>
        );
      })}
    </div>
  );
}

function TakeQuiz({ quiz, onDone }: { quiz: Quiz; onDone: () => void }) {
  const { me } = useApp();
  const [ans, setAns] = useState<(number | string)[]>(quiz.questions.map((q) => (q.type === 'text' ? '' : -1)));
  const submit = async () => {
    if (!me) return;
    if (quiz.questions.some((q, i) => q.type !== 'text' && ans[i] === -1)) return toast('Please answer every question', 'error');
    const score = quiz.kind === 'quiz' ? quiz.questions.reduce((s, q, i) => s + (q.type === 'choice' && q.correct === ans[i] ? 1 : 0), 0) : undefined;
    await backend.put('quizResponses', { id: `${quiz.id}_${me.id}`, quizId: quiz.id, userId: me.id, name: me.name, answers: ans, score, createdAt: nowIso() });
    track(quiz.kind === 'quiz' ? 'quiz_submit' : 'feedback_submit', { targetId: quiz.id, meta: score != null ? { score } : undefined });
    toast(quiz.kind === 'quiz' ? `You scored ${score}/${quiz.questions.length} 🎉` : 'Thank you for your feedback!', 'success');
    onDone();
  };
  return (
    <div className="space-y-4 p-4">
      <div className="text-lg font-semibold">{quiz.title}</div>
      {quiz.questions.map((q, i) => (
        <div key={i} className="rounded-2xl border p-3">
          <div className="mb-2 text-sm font-medium">{i + 1}. {q.q}</div>
          {q.type === 'choice' && (
            <div className="grid gap-1.5">
              {q.options!.map((o, j) => (
                <button key={j} onClick={() => setAns(ans.map((a, k) => (k === i ? j : a)))} className={cx('rounded-lg border px-3 py-2 text-left text-sm', ans[i] === j ? 'border-brand bg-brand/10' : 'hover:bg-neutral-50')}>{o}</button>
              ))}
            </div>
          )}
          {q.type === 'rating' && (
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => setAns(ans.map((a, k) => (k === i ? n : a)))} className={cx('text-3xl transition', Number(ans[i]) >= n ? 'text-amber-400' : 'text-neutral-200')}>★</button>
              ))}
            </div>
          )}
          {q.type === 'text' && <textarea className={inputCls} rows={2} value={String(ans[i])} onChange={(e) => setAns(ans.map((a, k) => (k === i ? e.target.value : a)))} />}
        </div>
      ))}
      <div className="flex gap-2">
        <Button variant="outline" onClick={onDone}>Back</Button>
        <Button className="flex-1" onClick={submit}>Submit</Button>
      </div>
    </div>
  );
}

// ---------------- e-posters ----------------
function PosterSection({ onOpen }: { onOpen: (m: MediaItem, list?: MediaItem[]) => void }) {
  const { me } = useApp();
  const [media] = useCollection('media');
  const [votes] = useCollection('posterVotes');
  const posters = media.filter((m) => m.tags.includes('poster'));
  const count = (id: string) => votes.filter((v) => v.mediaId === id).length;
  const mine = (id: string) => votes.some((v) => v.mediaId === id && v.userId === me?.id);
  const vote = async (m: MediaItem) => {
    if (!me) return;
    const id = `${m.id}_${me.id}`;
    if (mine(m.id)) await backend.remove('posterVotes', id);
    else {
      await backend.put('posterVotes', { id, mediaId: m.id, userId: me.id });
      track('poster_vote', { targetId: m.id });
    }
  };
  const sortedPosters = [...posters].sort((a, b) => count(b.id) - count(a.id));
  if (!posters.length) return <Empty>No e-posters yet. Organisers add them in the media library with the tag “poster”.</Empty>;
  return (
    <div className="grid grid-cols-2 gap-3 p-4">
      {sortedPosters.map((m, i) => (
        <div key={m.id} className="overflow-hidden rounded-2xl border">
          <button onClick={() => onOpen(m, sortedPosters)} className="relative block w-full">
            <MediaThumb item={m} className="aspect-[3/4] w-full" />
            {i < 3 && count(m.id) > 0 && <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-xs text-white">{['🥇', '🥈', '🥉'][i]} Top voted</span>}
          </button>
          <div className="flex items-center gap-2 p-2">
            <div className="min-w-0 flex-1 truncate text-xs font-medium">{m.name}</div>
            <button onClick={() => vote(m)} className={cx('flex items-center gap-1 rounded-full px-2 py-1 text-xs', mine(m.id) ? 'bg-brand text-white' : 'bg-neutral-100')}>
              <ThumbsUp size={12} /> {count(m.id)}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------- help ----------------
function HelpSection({ onHelpChat }: { onHelpChat: () => void }) {
  const { settings } = useApp();
  const [open, setOpen] = useState<number | null>(0);
  const faqs = settings?.faqs ?? [];
  const links = settings?.socialLinks ?? {};
  const icons = { website: Globe, facebook: Share2, instagram: Camera, linkedin: BriefcaseIcon, youtube: PlayCircle, x: Share2 } as const;
  return (
    <div className="space-y-3 p-4">
      <Button className="w-full" onClick={onHelpChat}><MessageCircle size={15} /> Chat with the help desk</Button>
      <div className="text-xs font-semibold uppercase text-neutral-400">Frequently asked questions</div>
      {!faqs.length && <Empty>No FAQs yet.</Empty>}
      {faqs.map((f, i) => (
        <div key={i} className="rounded-xl border">
          <button onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm font-medium">
            {f.q} <span className="text-neutral-400">{open === i ? '−' : '+'}</span>
          </button>
          {open === i && <div className="border-t px-3 py-2.5 text-sm text-neutral-600">{f.a}</div>}
        </div>
      ))}
      {Object.values(links).some(Boolean) && (
        <>
          <div className="pt-2 text-xs font-semibold uppercase text-neutral-400">Follow us</div>
          <div className="flex flex-wrap gap-2">
            {(Object.entries(links) as [keyof typeof icons, string][]).filter(([, v]) => v).map(([k, v]) => {
              const I = icons[k] ?? Globe;
              return <a key={k} href={v} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm capitalize hover:bg-neutral-50"><I size={14} /> {k}</a>;
            })}
          </div>
        </>
      )}
    </div>
  );
}

// ---------------- profile (networking / AI profile) ----------------
function ProfileSection() {
  const { me, settings } = useApp();
  const [cards] = useCollection('cards');
  const card = cards.find((c) => c.id === me?.id);
  const [c, setC] = useState<Card | null>(null);
  useEffect(() => {
    if (card && !c) setC(card);
  }, [card]);
  if (!c) return <Empty>Loading profile…</Empty>;
  const options = settings?.interestOptions?.length ? settings.interestOptions : ['Handloom', 'Exports', 'Retail', 'Design', 'Sustainability', 'E-commerce', 'Investment', 'Government schemes'];
  const save = async () => {
    await backend.put('cards', { ...c, updatedAt: nowIso() });
    toast('Profile saved – your AI matches are updated', 'success');
  };
  return (
    <div className="space-y-3 p-4">
      <div className="flex items-center gap-3">
        <Avatar name={c.name} id={c.id} size={56} />
        <div>
          <div className="font-semibold">{c.name}</div>
          <div className="text-xs text-neutral-500">This is your public business card.</div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Company"><input className={inputCls} value={c.company ?? ''} onChange={(e) => setC({ ...c, company: e.target.value })} /></Field>
        <Field label="Designation"><input className={inputCls} value={c.designation ?? ''} onChange={(e) => setC({ ...c, designation: e.target.value })} /></Field>
        <Field label="City"><input className={inputCls} value={c.city ?? ''} onChange={(e) => setC({ ...c, city: e.target.value })} /></Field>
        <Field label="LinkedIn"><input className={inputCls} value={c.linkedin ?? ''} onChange={(e) => setC({ ...c, linkedin: e.target.value })} /></Field>
      </div>
      <Field label="About you"><textarea className={inputCls} rows={2} value={c.bio ?? ''} onChange={(e) => setC({ ...c, bio: e.target.value })} /></Field>
      <Field label="Looking for (used for AI matching)"><input className={inputCls} placeholder="e.g. silk suppliers, export buyers, retail partners" value={c.lookingFor ?? ''} onChange={(e) => setC({ ...c, lookingFor: e.target.value })} /></Field>
      <Field label="Interests">
        <div className="flex flex-wrap gap-1.5">
          {options.map((o) => {
            const on = c.interests.includes(o);
            return (
              <button key={o} onClick={() => setC({ ...c, interests: on ? c.interests.filter((x) => x !== o) : [...c.interests, o] })} className={cx('rounded-full border px-3 py-1 text-xs', on ? 'border-brand bg-brand text-white' : 'hover:border-brand')}>
                {o}
              </button>
            );
          })}
        </div>
      </Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.visible} onChange={(e) => setC({ ...c, visible: e.target.checked })} /> Show me in the attendee list and AI room</label>
      <Button className="w-full" onClick={save}><Contact size={15} /> Save profile</Button>
    </div>
  );
}

export type { Session };
