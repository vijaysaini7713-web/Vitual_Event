import { CalendarPlus, FileText, MessageCircle, Package, PlayCircle, Send, Trophy } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { backend } from '../../lib/backend';
import type { LeaderRow } from '../../lib/backend/types';
import { useApp, useCollection, usePresence, useResolvedUrl } from '../../lib/hooks';
import { track } from '../../lib/tracker';
import type { Booth, BoothTab, MediaItem } from '../../lib/types';
import { nowIso, uid } from '../../lib/util';
import { Chat } from '../../components/Chat';
import { BookMeeting } from './Hub';
import { POINT_LABELS, POINTS } from '../../lib/util';
import { Avatar, Button, cx, Empty, Field, inputCls, Modal, Tabs, toast } from '../../components/ui';

function Thumb({ item }: { item: MediaItem }) {
  const url = useResolvedUrl(item.url);
  if (item.kind === 'image') return <img src={url} className="h-full w-full object-cover" alt="" />;
  if (item.kind === 'video' && !/youtu|vimeo/.test(url)) return <video src={url} className="h-full w-full object-cover" muted preload="metadata" />;
  return (
    <div className="flex h-full w-full items-center justify-center bg-neutral-100 text-neutral-400">
      {item.kind === 'pdf' ? <FileText size={32} /> : <PlayCircle size={32} />}
    </div>
  );
}

export function MediaGrid({ items, onOpen }: { items: MediaItem[]; onOpen: (m: MediaItem, list?: MediaItem[]) => void }) {
  if (!items.length) return <Empty>Nothing here yet.</Empty>;
  return (
    <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3">
      {items.map((m) => (
        <button key={m.id} onClick={() => onOpen(m, items)} className="group overflow-hidden rounded-xl border border-neutral-200 text-left hover:shadow-lg">
          <div className="relative aspect-video overflow-hidden">
            <Thumb item={m} />
            {m.kind === 'video' && <PlayCircle className="absolute inset-0 m-auto text-white drop-shadow-lg" size={40} />}
          </div>
          <div className="truncate px-2 py-1.5 text-xs font-medium">{m.name}</div>
        </button>
      ))}
    </div>
  );
}

export function LibraryPanel({ tag, title, onClose, onOpen }: { tag?: string; title?: string; onClose: () => void; onOpen: (m: MediaItem, list?: MediaItem[]) => void }) {
  const [media] = useCollection('media');
  const items = useMemo(
    () => media.filter((m) => (tag === 'video' ? m.kind === 'video' : tag === 'brochure' ? m.kind === 'pdf' || m.tags.includes('brochure') : !tag || m.tags.includes(tag))),
    [media, tag],
  );
  return (
    <Modal open onClose={onClose} title={title ?? 'Resources'} wide>
      <MediaGrid items={items} onOpen={onOpen} />
    </Modal>
  );
}

export function BoothPanel({ booth, onClose, onOpen, initialTab }: { booth: Booth; onClose: () => void; onOpen: (m: MediaItem, list?: MediaItem[]) => void; initialTab?: BoothTab }) {
  const { me } = useApp();
  const [media] = useCollection('media');
  const [tab, setTab] = useState<'about' | 'brochures' | 'videos' | 'products' | 'lead' | 'chat' | 'meet'>(initialTab ?? 'about');
  const logo = useResolvedUrl(booth.logoUrl);
  const banner = useResolvedUrl(booth.bannerUrl);
  const presence = usePresence();
  const repsOnline = presence.filter((p) => p.boothId === booth.id);
  const visitors = presence.filter((p) => p.location === `booth:${booth.id}`).length;
  const byId = new Map(media.map((m) => [m.id, m]));
  const brochures = booth.brochureIds.map((i) => byId.get(i)).filter(Boolean) as MediaItem[];
  const videos = booth.videoIds.map((i) => byId.get(i)).filter(Boolean) as MediaItem[];
  const [lead, setLead] = useState({ name: me?.name ?? '', email: me?.email ?? '', phone: me?.phone ?? '', company: me?.company ?? '', product: '', quantity: '', budget: '', message: '' });

  useEffect(() => {
    track('open_booth', { targetId: booth.id });
  }, [booth.id]);

  const [sending, setSending] = useState(false);
  const submitLead = async () => {
    if (!me || sending) return;
    const name = lead.name.trim();
    const email = lead.email.trim();
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast('Enter a name and valid email address', 'error');
    setSending(true);
    try {
      await backend.put('leads', { id: uid('l_'), boothId: booth.id, userId: me.id, ...lead, name, email, createdAt: nowIso() });
      track('lead_submit', { targetId: booth.id });
      toast(backend.mode === 'demo' ? 'Demo enquiry saved in this browser.' : 'Enquiry sent to the exhibitor.', 'success');
      setLead({ ...lead, product: '', quantity: '', budget: '', message: '' });
      setTab('about');
    } catch {
      toast('Could not save your enquiry. Please try again.', 'error');
    } finally {
      setSending(false);
    }
  };

  const tabs = [
    { id: 'about' as const, label: 'About' },
    { id: 'brochures' as const, label: `Brochures (${brochures.length})` },
    { id: 'videos' as const, label: `Videos (${videos.length})` },
    { id: 'products' as const, label: `Products (${booth.products.length})` },
    { id: 'lead' as const, label: 'Enquire' },
    { id: 'chat' as const, label: 'Chat' },
    { id: 'meet' as const, label: 'Book meeting' },
  ].filter((t) => !(t.id === 'brochures' && !brochures.length) && !(t.id === 'videos' && !videos.length) && !(t.id === 'products' && !booth.products.length));

  return (
    <Modal open onClose={onClose} wide title={<span className="text-sm text-neutral-500">Booth</span>}>
      <div className="relative h-40 overflow-hidden bg-neutral-900 sm:h-48">
        {banner && <img src={banner} alt="" className="absolute inset-0 h-full w-full object-cover opacity-90" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/60 to-black/10" />
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end gap-3 p-4 text-white md:flex-nowrap">
          {logo ? <img src={logo} className="h-14 w-14 rounded-xl bg-white object-contain p-1 shadow-lg" alt="" /> : <span className="rounded-xl ring-2 ring-white/60"><Avatar name={booth.name} id={booth.id} size={56} /></span>}
          <div className="min-w-0 flex-1">
            <div className="line-clamp-2 text-base font-semibold leading-tight md:text-xl">{booth.name}</div>
            <div className="truncate text-sm text-white/70">{booth.tagline}</div>
          </div>
          <div className="flex w-full flex-wrap items-start gap-1 text-xs md:w-auto md:flex-col md:items-end">
            {repsOnline.length ? (
              <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/90 px-2.5 py-1 font-semibold"><i className="h-2 w-2 animate-pulse rounded-full bg-white" /> {repsOnline[0].name.split(' ')[0]} is online</span>
            ) : (
              <span className="rounded-full bg-white/15 px-2.5 py-1">Offline · Leave a message</span>
            )}
            {visitors > 1 && <span className="rounded-full bg-white/15 px-2.5 py-1">{visitors} visiting now</span>}
          </div>
        </div>
      </div>
      <div className="sticky top-0 z-10 bg-white p-2 [&>div]:flex-wrap [&_button]:whitespace-nowrap">
        <Tabs value={tab} onChange={setTab} tabs={tabs} />
      </div>
      {tab === 'about' && (
        <div className="space-y-4 p-5">
          <p className="whitespace-pre-wrap text-sm text-neutral-700">{booth.description || 'Welcome to our booth!'}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {([
              ['meet', CalendarPlus, 'Book a meeting', 'Pick a 30-min slot'],
              ['lead', Send, 'Purchase enquiry', 'Get a quote'],
              ['chat', MessageCircle, 'Chat with us', repsOnline.length ? `${repsOnline[0].name.split(' ')[0]} is online` : 'We reply soon'],
              ...(booth.products.length ? [['products', Package, 'Products', `${booth.products.length} items`]] : []),
              ...(brochures.length ? [['brochures', FileText, 'Brochures', `${brochures.length} to download`]] : []),
              ...(videos.length ? [['videos', PlayCircle, 'Videos', `${videos.length} to watch`]] : []),
            ] as [typeof tab, typeof Send, string, string][]).map(([t, Icon, label, sub], i) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className="glass-card shine flex animate-fadeup items-center gap-3 rounded-2xl p-3 text-left"
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-lg" style={{ background: booth.color ?? 'rgb(var(--brand))' }}>
                  <Icon size={18} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="block truncate text-xs text-neutral-500">{sub}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      {tab === 'brochures' && <MediaGrid items={brochures} onOpen={onOpen} />}
      {tab === 'videos' && <MediaGrid items={videos} onOpen={onOpen} />}
      {tab === 'products' && (
        <div className="grid gap-3 p-4 sm:grid-cols-2">
          {booth.products.map((p) => (
            <ProductCard key={p.id} p={p} onEnquire={() => { setLead({ ...lead, product: p.name }); setTab('lead'); }} />
          ))}
        </div>
      )}
      {tab === 'lead' && (
        <form className="grid gap-3 p-5 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); submitLead(); }}>
          {(['name', 'email', 'phone', 'company', 'product', 'quantity', 'budget'] as const).map((k) => (
            <Field key={k} label={k[0].toUpperCase() + k.slice(1) + (k === 'name' || k === 'email' ? ' *' : '')}>
              {k === 'product' && booth.products.length ? (
                <select className={inputCls} value={lead.product} onChange={(e) => setLead({ ...lead, product: e.target.value })}>
                  <option value="">Select a product (optional)</option>
                  {booth.products.map((p) => <option key={p.id}>{p.name}</option>)}
                </select>
              ) : (
                <input className={inputCls} value={lead[k]} onChange={(e) => setLead({ ...lead, [k]: e.target.value })} />
              )}
            </Field>
          ))}
          <div className="sm:col-span-2">
            <Field label="Message">
              <textarea className={inputCls} rows={3} value={lead.message} onChange={(e) => setLead({ ...lead, message: e.target.value })} />
            </Field>
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => setTab('about')}>Cancel</Button>
            <Button disabled={sending}>{sending ? 'Saving…' : 'Submit enquiry'}</Button>
          </div>
        </form>
      )}
      {tab === 'meet' && <BookMeeting booth={booth} onDone={() => setTab('about')} />}
      {tab === 'chat' && me && (
        <div className="h-[55vh]">
          <Chat room={`booth:${booth.id}:${me.id}`} emptyText="Ask the exhibitor anything – a representative will reply here." />
        </div>
      )}
    </Modal>
  );
}

function ProductCard({ p, onEnquire }: { p: Booth['products'][0]; onEnquire: () => void }) {
  const img = useResolvedUrl(p.imageUrl);
  return (
    <div className="overflow-hidden rounded-xl border">
      {img && <img src={img} alt={p.name} className="aspect-[3/2] w-full object-cover" />}
      <div className="space-y-1 p-3">
        <div className="font-semibold">{p.name}</div>
        {p.price && <div className="text-sm font-medium text-brand">{p.price}</div>}
        {p.description && <div className="text-xs text-neutral-500">{p.description}</div>}
        <Button size="sm" variant="outline" className="mt-2" onClick={onEnquire}>Enquire</Button>
      </div>
    </div>
  );
}

export function LeaderboardPanel({ onClose }: { onClose: () => void }) {
  const { me } = useApp();
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  useEffect(() => {
    backend.leaderboard().then(setRows).catch(() => setRows([]));
  }, []);
  const myRank = rows?.findIndex((r) => r.userId === me?.id) ?? -1;
  return (
    <Modal open onClose={onClose} title={<span className="flex items-center gap-2"><Trophy size={18} className="text-amber-500" /> Leaderboard</span>}>
      <div className="p-4">
        <p className="mb-3 text-xs text-neutral-500">Earn points by visiting zones and booths, joining sessions, asking questions, voting in polls and sending enquiries.</p>
        {myRank >= 0 && rows && (
          <div className="mb-3 rounded-lg bg-brand/10 p-3 text-sm">
            You are <b>#{myRank + 1}</b> with <b>{rows[myRank].points}</b> points
          </div>
        )}
        <details className="mb-3 rounded-xl border px-3 py-2 text-sm">
          <summary className="cursor-pointer font-medium">How to earn points</summary>
          <ul className="mt-2 space-y-1 text-xs text-neutral-600">
            {Object.entries(POINT_LABELS).filter(([k]) => POINTS[k as keyof typeof POINTS]).map(([k, label]) => (
              <li key={k} className="flex justify-between"><span>{label}</span><b>+{POINTS[k as keyof typeof POINTS]}</b></li>
            ))}
          </ul>
        </details>
        {!rows ? <Empty>Loading…</Empty> : !rows.length ? <Empty>No points yet – start exploring!</Empty> : (
          <ol className="divide-y">
            {rows.slice(0, 20).map((r, i) => (
              <li key={r.userId} className={cx('flex items-center gap-3 py-2', r.userId === me?.id && 'font-semibold')}>
                <span className={cx('w-7 text-center text-sm', i < 3 ? 'text-lg' : 'text-neutral-400')}>{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
                <Avatar name={r.name} id={r.userId} size={30} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{r.name}</div>
                  {r.company && <div className="truncate text-xs text-neutral-400">{r.company}</div>}
                </div>
                <span className="text-sm font-semibold text-brand">{r.points}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Modal>
  );
}
