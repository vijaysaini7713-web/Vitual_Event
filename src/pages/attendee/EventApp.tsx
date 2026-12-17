import { Award, Bell, CalendarDays, ChevronLeft, ChevronRight, LayoutDashboard, LogOut, Radio, Sparkles, Store, Trophy, Users, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { backend } from '../../lib/backend';
import { SceneCanvas } from '../../components/SceneCanvas';
import { MediaViewer } from '../../components/MediaViewer';
import { Chat } from '../../components/Chat';
import { Avatar, Badge, Button, Drawer, Modal, cx, toast, Empty } from '../../components/ui';
import { zoneIcon } from '../../lib/zone';
import type { Booth, BoothTab, PresenceState, Session } from '../../lib/types';
import { hallPages, orderedBooths, placeBooths } from '../../lib/hall';
import { boothColor, boothPanelItem } from '../../lib/boothArt';
import { embedUrl, useApp, useCollection, useMediaMap, usePresence, useResolvedUrl } from '../../lib/hooks';
import { track } from '../../lib/tracker';
import type { Hotspot, HotspotAction, MediaItem } from '../../lib/types';
import { TransitionVideo } from '../../components/TransitionVideo';
import { fmtTime, isStaff } from '../../lib/util';
import { AttentionOverlay, useRuntime } from './runtime';
import { BoothPanel, LeaderboardPanel, LibraryPanel } from './Panels';
import { HubPanel, HubRail, useMyCard, type HubSection } from './Hub';
import { TableRoom, TablesPanel } from './Tables';
import { Concierge } from './Concierge';
import { LayoutGrid, Volume2, VolumeX } from 'lucide-react';

function FullVideo({ url, onDone, label = 'Skip' }: { url: string; onDone: () => void; label?: string }) {
  const src = useResolvedUrl(url);
  const e = embedUrl(src, { autoplay: true, muted: true });
  return (
    <div className="fixed inset-0 z-[60] bg-black">
      {e ? (
        <iframe src={e} className="h-full w-full" allow="autoplay" title="intro" />
      ) : (
        <video src={src} className="h-full w-full object-cover" autoPlay muted playsInline onEnded={onDone} onError={onDone} />
      )}
      <button onClick={onDone} className="absolute bottom-6 right-6 rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white shadow-lg">
        {label} ›
      </button>
    </div>
  );
}

export default function EventApp() {
  const { me, settings, logout } = useApp();
  const nav = useNavigate();
  const { sceneId: routeScene, boothId: routeBooth } = useParams();
  const [scenes, scenesLoading] = useCollection('scenes');
  const [rawBooths] = useCollection('booths');
  const [sessions] = useCollection('sessions');
  const [notices] = useCollection('notices');
  const media = useMediaMap();
  const presence = usePresence();

  // preload every zone so switching feels instant
  useEffect(() => {
    scenes.forEach((s) => {
      if (s.backgroundKind === 'image' && s.backgroundUrl && !s.backgroundUrl.startsWith('idb:')) {
        const img = new Image();
        img.src = s.backgroundUrl;
      }
    });
  }, [scenes.length]);
  const navScenes = useMemo(() => scenes.filter((s) => s.inNav).sort((a, b) => a.navOrder - b.navOrder), [scenes]);
  const hallScene = scenes.find((s) => s.boothLayout);
  // one booth order everywhere: hall layout order (Admin → Booths → Hall layout)
  const booths = useMemo(() => orderedBooths(rawBooths, hallScene?.boothLayout), [rawBooths, hallScene?.boothLayout]);
  const viewBooth = routeBooth ? booths.find((b) => b.id === routeBooth) : undefined;
  const boothIndex = viewBooth ? booths.findIndex((b) => b.id === viewBooth.id) : -1;
  const sceneId = viewBooth ? viewBooth.sceneId ?? 'booth_template' : routeScene ?? settings?.startSceneId ?? navScenes[0]?.id;
  const scene = scenes.find((s) => s.id === sceneId) ?? (viewBooth ? scenes.find((s) => s.id === 'booth_template') : undefined) ?? navScenes[0];
  // which zone a booth belongs to (for the dock + back button)
  const boothHall = viewBooth
    ? hallScene?.id ?? scenes.find((s) => s.hotspots.some((h) => h.action.type === 'booth' && h.action.boothId === viewBooth.id))?.id ?? 'hall'
    : undefined;
  // exhibition hall pages (when there are more booths than fit in one view)
  const [hallPage, setHallPageState] = useState(() => Number(sessionStorage.getItem('ve:hallPage') || 0));
  const setHallPage = (n: number) => {
    sessionStorage.setItem('ve:hallPage', String(n));
    setHallPageState(n);
  };
  const hallProps = useMemo(() => {
    if (!scene?.boothLayout || viewBooth) return undefined;
    const pages = hallPages(booths, scene.boothLayout);
    const page = Math.min(hallPage, pages - 1);
    return {
      placements: placeBooths(booths, scene.boothLayout, page, (b, i) => boothColor(b, i)),
      page,
      pages,
      screenItem: (b: Booth) => boothPanelItem(b, 'brand', media, booths.indexOf(b)),
    };
  }, [scene, viewBooth, booths, hallPage, media]);
  const liveSession = sessions.find((s) => s.status === 'live');

  const [viewer, setViewerState] = useState<{ item: MediaItem; list?: MediaItem[] } | null>(null);
  const setViewer = (m: MediaItem | null, list?: MediaItem[]) => setViewerState(m ? { item: m, list } : null);
  const openMedia = (m: MediaItem, list?: MediaItem[]) => {
    setViewer(m, list);
    track('open_media', { targetId: m.id, sceneId: scene?.id });
  };
  const [booth, setBooth] = useState<string | null>(null);
  const [boothTab, setBoothTab] = useState<BoothTab | undefined>();
  const [library, setLibrary] = useState<{ tag?: string; title?: string } | null>(null);
  const [chat, setChat] = useState<null | 'lounge' | 'helpdesk'>(null);
  const [board, setBoard] = useState(false);
  const [bell, setBell] = useState(false);
  const [menu, setMenu] = useState(false);
  const [agenda, setAgenda] = useState(false);
  const [hub, setHub] = useState<HubSection | null>(null);
  const [tablesOpen, setTablesOpen] = useState(false);
  const [table, setTable] = useState<number | null>(null);
  const [music, setMusic] = useState(false);
  const musicRef = useRef<HTMLAudioElement>(null);
  const [connections] = useCollection('connections');
  const [meetings] = useCollection('meetings');
  const [quizzes] = useCollection('quizzes');
  const [quizResponses] = useCollection('quizResponses');
  useMyCard();
  useEffect(() => {
    if (!me) return;
    const since = new Date().toISOString();
    const u1 = backend.subscribe('connections', (c) => {
      if (c.kind !== 'upsert') return;
      const x = c.item;
      if (x.to === me.id && x.status === 'pending' && x.createdAt > since) toast(`🤝 ${x.fromContact.name} wants to exchange business cards`, 'info', { label: 'View', onClick: () => setHub('people') });
      if (x.from === me.id && x.status === 'accepted') toast(`✅ ${x.toContact?.name ?? 'Your contact'} accepted your business card`, 'success');
    });
    const u2 = backend.subscribe('meetings', (c) => {
      if (c.kind !== 'upsert') return;
      const m = c.item;
      if (m.requesterId === me.id && m.status === 'confirmed') toast(`📅 Your meeting on ${fmtTime(m.start)} is confirmed`, 'success', { label: 'Open', onClick: () => setHub('meetings') });
      if (m.withUserId === me.id && m.status === 'requested' && m.createdAt > since) toast(`📅 ${m.requesterName} requested a meeting`, 'info', { label: 'View', onClick: () => setHub('meetings') });
    });
    const u3 = backend.subscribe('quizzes', (c) => {
      if (c.kind === 'upsert' && c.item.status === 'open') toast(`📝 New ${c.item.kind}: ${c.item.title}`, 'info', { label: 'Take it', onClick: () => setHub('quiz') });
    });
    const u4 = backend.subscribe('chat', (c) => {
      if (c.kind !== 'upsert') return;
      const m = c.item;
      if (m.userId === me.id || m.createdAt < since) return;
      if (m.room.startsWith('booth:') && m.room.endsWith(`:${me.id}`)) {
        const bid = m.room.split(':')[1];
        toast(`💬 ${m.name}: ${m.text.slice(0, 60)}`, 'info', { label: 'Reply', onClick: () => { setBoothTab('chat'); setBooth(bid); } });
      } else if (m.room.startsWith('dm:') && m.room.includes(me.id)) {
        toast(`💬 ${m.name}: ${m.text.slice(0, 60)}`, 'info', { label: 'Open', onClick: () => setHub('people') });
      } else if (m.room === `helpdesk:${me.id}`) {
        toast(`🛟 Help desk: ${m.text.slice(0, 60)}`, 'info', { label: 'Open', onClick: () => setChat('helpdesk') });
      }
    });
    return () => { u1(); u2(); u3(); u4(); };
  }, [me?.id]);
  const [people, setPeople] = useState(false);
  const [welcome, setWelcome] = useState(() => !sessionStorage.getItem('ve:welcomed'));
  const [seenNotices, setSeenNotices] = useState(() => Number(localStorage.getItem('ve:noticesSeen') || 0));
  const [intro, setIntro] = useState(() => !!settings?.introVideoUrl && !sessionStorage.getItem('ve:introSeen'));
  const [transition, setTransition] = useState<{ url: string; seconds?: number; then?: () => void } | null>(null);
  const lastScene = useRef<{ id: string; at: number } | null>(null);
  // a touch point's own video already played, so skip the next zone's entry video
  const skipEntry = useRef(false);


  const { attention } = useRuntime({ location: table ? `table:${table}` : booth ? `booth:${booth}` : viewBooth ? `booth:${viewBooth.id}` : scene?.id ?? 'lobby' });
  useEffect(() => {
    if (viewBooth) track('open_booth', { targetId: viewBooth.id });
  }, [viewBooth?.id]);

  // track scene enter / leave (dwell time) + play transition video
  useEffect(() => {
    if (!scene) return;
    const prev = lastScene.current;
    if (prev && prev.id !== scene.id) track('scene_leave', { sceneId: prev.id, meta: { seconds: Math.round((Date.now() - prev.at) / 1000) } });
    if (!prev || prev.id !== scene.id) {
      track('scene_enter', { sceneId: scene.id });
      if (skipEntry.current) skipEntry.current = false;
      else if (prev && scene.entryVideoUrl && scene.entryVideoOn !== false) setTransition({ url: scene.entryVideoUrl, seconds: scene.entryVideoSeconds });
    }
    lastScene.current = { id: scene.id, at: Date.now() };
  }, [scene?.id]);
  useEffect(
    () => () => {
      const p = lastScene.current;
      if (p) track('scene_leave', { sceneId: p.id, meta: { seconds: Math.round((Date.now() - p.at) / 1000) } });
    },
    [],
  );

  const goStage = (sessionId?: string) => {
    const target = sessions.find((s) => s.id === sessionId) ?? liveSession ?? sessions.find((s) => s.status === 'scheduled');
    if (!target) return toast('No sessions are scheduled yet.');
    if (target.status !== 'live' && !isStaff(me?.role) && !target.speakerIds.includes(me!.id) && !target.embedUrl)
      return toast(`"${target.title}" has not started yet. We will notify you when it goes live.`);
    nav(`/stage/${target.id}`);
  };

  const onAction = (a: HotspotAction) => {
    switch (a.type) {
      case 'scene':
        return nav(`/event/${a.sceneId}`);
      case 'media': {
        const m = media.get(a.mediaId);
        if (m) {
          setViewer(m);
          track('open_media', { targetId: m.id, sceneId: scene?.id });
        }
        return;
      }
      case 'link':
        return window.open(a.url, '_blank', 'noopener');
      case 'booth':
        return nav(`/event/booth/${a.boothId}`);
      case 'boothTab': {
        if (!viewBooth) return;
        const b = viewBooth;
        if (a.tab === 'videos') {
          const vids = b.videoIds.map((id) => media.get(id)).filter(Boolean) as MediaItem[];
          if (vids.length) return openMedia(vids[0], vids);
          return toast(`${b.name} has not added videos yet.`);
        }
        if (a.tab === 'brochures' && !b.brochureIds.length) return toast(`${b.name} has not added brochures yet – ask in chat!`);
        if (a.tab === 'products' && !b.products.length) return toast(`${b.name} has not listed products yet.`);
        setBoothTab(a.tab);
        return setBooth(b.id);
      }
      case 'stage':
        return goStage(a.sessionId);
      case 'chat':
        return setChat(a.room);
      case 'library':
        return setLibrary({ tag: a.tag, title: a.title });
      case 'leaderboard':
        return settings?.leaderboardEnabled ? setBoard(true) : undefined;
      case 'hub':
        return setHub(a.section);
      case 'tables':
        return setTablesOpen(true);
    }
  };

  // touch point with its own video: play it first, then fade into what the click opens
  const onHotspot = (a: HotspotAction, _label?: string, h?: Hotspot) => {
    const v = h?.clickVideo;
    if (!v?.on || !v.url || a.type === 'none') return onAction(a);
    setTransition({
      url: v.url,
      seconds: v.seconds,
      then: () => {
        if (a.type === 'scene' || a.type === 'booth') skipEntry.current = true;
        onAction(a);
      },
    });
  };

  // live counts per hotspot target (e.g. "Auditorium · 34 here")
  const counts = useMemo(() => {
    const byLoc = new Map<string, number>();
    presence.forEach((p) => byLoc.set(p.location, (byLoc.get(p.location) ?? 0) + 1));
    const out: Record<string, number> = {};
    scene?.hotspots.forEach((h) => {
      if (h.action.type === 'scene') out[h.id] = byLoc.get(h.action.sceneId) ?? 0;
      if (h.action.type === 'stage') out[h.id] = [...byLoc.entries()].filter(([k]) => k.startsWith('stage:')).reduce((a, [, v]) => a + v, 0);
      if (h.action.type === 'booth') out[h.id] = byLoc.get(`booth:${h.action.boothId}`) ?? 0;
    });
    hallProps?.placements.forEach((pl) => (out[`hall_${pl.booth.id}`] = byLoc.get(`booth:${pl.booth.id}`) ?? 0));
    return out;
  }, [presence, scene, hallProps]);

  const sortedNotices = [...notices].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const unread = sortedNotices.filter((n) => new Date(n.createdAt).getTime() > seenNotices).length;
  const logo = useResolvedUrl(settings?.logoUrl);
  const openBooth = booths.find((b) => b.id === booth);

  if (!scene)
    return <div className="flex h-full items-center justify-center bg-neutral-950 text-white/60">{scenesLoading ? 'Loading venue…' : 'No scenes yet. Ask the admin to add one.'}</div>;

  const here = presence.filter((p) => p.location === scene.id && p.userId !== me?.id);
  const zoneCount = (id: string) => presence.filter((p) => p.location === id).length;
  const ZoneIcon = zoneIcon(scene);
  const closeWelcome = () => {
    sessionStorage.setItem('ve:welcomed', '1');
    setWelcome(false);
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-black">
      <div key={viewBooth?.id ?? scene.id} className="h-full w-full animate-scenein">
        <div className="h-full w-full motion-safe:animate-ambient">
          <SceneCanvas
            scene={scene}
            media={media}
            onAction={onHotspot}
            counts={counts}
            hall={hallProps && { ...hallProps, onPage: setHallPage }}
            slotItem={viewBooth ? (sl) => (sl.bind ? boothPanelItem(viewBooth, sl.bind, media, boothIndex) : undefined) : undefined}
          />
        </div>
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/55 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/60 to-transparent" />

      {/* top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 sm:p-4">
        <div className="pointer-events-auto flex min-w-0 items-center gap-2">
          <div className="glass flex min-w-0 items-center gap-3 rounded-2xl px-3 py-2 text-white shadow-xl">
            {logo ? <img src={logo} alt="" className="h-8 w-auto rounded bg-white/90 p-0.5" /> : (
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand"><Sparkles size={16} /></span>
            )}
            <div className="min-w-0 leading-tight">
              <div className="truncate text-sm font-semibold">{settings?.name}</div>
              <div className="flex items-center gap-1 text-[11px] text-white/60">
                <ZoneIcon size={11} /> {viewBooth ? `Exhibition · ${viewBooth.name}` : scene.name}
              </div>
            </div>
          </div>
          {((routeScene && routeScene !== settings?.startSceneId) || viewBooth) && (
            <button onClick={() => (viewBooth ? nav(`/event/${boothHall}`) : nav(-1))} className="glass-btn shine flex items-center gap-1 rounded-xl px-3 py-2.5 text-sm font-medium">
              <ChevronLeft size={16} /> <span className="hidden sm:inline">{viewBooth ? 'All booths' : 'Back'}</span>
            </button>
          )}
        </div>
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          {liveSession && (
            <button onClick={() => goStage(liveSession.id)} className="flex items-center gap-2 rounded-full bg-red-600 py-1.5 pl-2 pr-3 text-xs font-bold text-white shadow-[0_0_30px_rgba(220,38,38,.6)] hover:bg-red-500">
              <span className="relative flex h-2.5 w-2.5"><span className="absolute h-full w-full animate-ping rounded-full bg-white" /><span className="relative h-2.5 w-2.5 rounded-full bg-white" /></span>
              LIVE <span className="hidden max-w-[180px] truncate font-medium md:inline">{liveSession.title}</span>
            </button>
          )}
          <button onClick={() => setHub('agenda')} className="glass-btn shine rounded-xl p-2.5 sm:hidden" title="Menu">
            <LayoutGrid size={18} />
          </button>
          {[
            { icon: CalendarDays, title: 'Agenda', onClick: () => setHub('agenda') },
            ...(settings?.leaderboardEnabled ? [{ icon: Trophy, title: 'Leaderboard', onClick: () => setBoard(true) }] : []),
          ].map((b) => (
            <button key={b.title} onClick={b.onClick} className="glass-btn shine rounded-xl p-2.5" title={b.title}>
              <b.icon size={18} />
            </button>
          ))}
          {settings?.bgMusicUrl && (
            <button
              onClick={() => {
                const a = musicRef.current;
                if (!a) return;
                if (music) a.pause();
                else a.play().catch(() => {});
                setMusic(!music);
              }}
              className="glass-btn shine rounded-xl p-2.5"
              title={music ? 'Mute music' : 'Play music'}
            >
              {music ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
          )}
          <button
            onClick={() => {
              setBell(true);
              const n = Date.now();
              setSeenNotices(n);
              localStorage.setItem('ve:noticesSeen', String(n));
            }}
            className="glass-btn shine relative rounded-xl p-2.5"
            title="Announcements"
          >
            <Bell size={18} />
            {unread > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 text-[10px] font-bold">{unread}</span>}
          </button>
          <div className="relative">
            <button onClick={() => setMenu(!menu)} className="rounded-xl ring-2 ring-white/40 transition hover:ring-white" title={me?.name}>
              <Avatar name={me?.name ?? '?'} id={me?.id ?? 'x'} size={38} />
            </button>
            {menu && (
              <div className="absolute right-0 top-12 w-64 animate-fadeup overflow-hidden rounded-2xl bg-white text-sm shadow-2xl" onMouseLeave={() => setMenu(false)}>
                <div className="flex items-center gap-3 border-b bg-neutral-50 px-4 py-3">
                  <Avatar name={me?.name ?? '?'} id={me?.id ?? 'x'} size={36} />
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{me?.name}</div>
                    <div className="truncate text-xs text-neutral-500">{me?.company || me?.email}</div>
                  </div>
                </div>
                {sessions.filter((s) => s.status === 'ended').map((s) => (
                  <button key={s.id} onClick={() => nav(`/certificate/${s.id}`)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left hover:bg-neutral-50">
                    <Award size={15} className="text-amber-500" /> <span className="truncate">Certificate · {s.title}</span>
                  </button>
                ))}
                {(isStaff(me?.role) || me?.role === 'exhibitor') && (
                  <button onClick={() => nav('/admin')} className="flex w-full items-center gap-2 px-4 py-2.5 text-left hover:bg-neutral-50">
                    <LayoutDashboard size={15} /> {me?.role === 'exhibitor' ? 'My booth dashboard' : 'Admin dashboard'}
                  </button>
                )}
                <button onClick={() => logout()} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-red-600 hover:bg-red-50">
                  <LogOut size={15} /> Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* people in this zone */}
      {here.length > 0 && (
        <button onClick={() => setPeople(true)} className="glass absolute bottom-24 left-3 flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3 text-xs text-white shadow-xl hover:bg-white/20 sm:bottom-5 sm:left-4">
          <span className="flex -space-x-2">
            {here.slice(0, 4).map((p) => (
              <span key={p.userId} className="rounded-full ring-2 ring-black/40"><Avatar name={p.name} id={p.userId} size={26} /></span>
            ))}
          </span>
          <Users size={13} /> {here.length} here
        </button>
      )}

      <Concierge scenes={scenes} booths={booths} onAction={onAction} />
      {viewBooth && <BoothBar booth={viewBooth} index={boothIndex} total={booths.length} presence={presence}
        onPrev={() => nav(`/event/booth/${booths[(boothIndex - 1 + booths.length) % booths.length].id}`)}
        onNext={() => nav(`/event/booth/${booths[(boothIndex + 1) % booths.length].id}`)}
        onTab={(t) => onAction({ type: 'boothTab', tab: t })} />}

      {/* bottom dock */}
      <div className="absolute inset-x-0 bottom-0 flex justify-center px-2 pb-3 sm:pb-4">
        <nav className="glass flex max-w-full gap-1 overflow-x-auto rounded-2xl p-1.5 shadow-2xl scrollbar-none">
          {navScenes.map((s) => {
            const Icon = zoneIcon(s);
            const active = s.id === (boothHall ?? scene.id);
            const n = zoneCount(s.id);
            return (
              <button
                key={s.id}
                onClick={() => nav(`/event/${s.id}`)}
                className={cx(
                  'shine relative flex min-w-[64px] flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[11px] font-medium transition duration-300 hover:-translate-y-0.5 sm:min-w-[84px] sm:flex-row sm:gap-2 sm:text-sm',
                  active ? 'bg-brand text-white shadow-lg shadow-brand/40' : 'text-white/75 hover:bg-white/10 hover:text-white',
                )}
              >
                <Icon size={17} />
                <span className="max-w-[58px] truncate whitespace-nowrap sm:max-w-none">{s.navLabel || s.name}</span>
                {n > 0 && !active && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-400" />}
              </button>
            );
          })}
        </nav>
      </div>

      {/* welcome card */}
      {welcome && !intro && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]">
          <div className="glass w-full max-w-lg animate-fadeup rounded-3xl p-6 text-white shadow-2xl sm:p-8">
            <button onClick={closeWelcome} className="float-right rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white"><X size={18} /></button>
            <div className="text-xs font-semibold uppercase tracking-[0.3em] text-white/50">Welcome</div>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl">Namaste, {me?.name.split(' ')[0]} 👋</h2>
            <p className="mt-2 text-white/70">{settings?.tagline}</p>
            <div className="mt-6 grid gap-2 sm:grid-cols-3">
              <button onClick={() => { closeWelcome(); liveSession ? goStage(liveSession.id) : nav('/event/auditorium'); }} className="glass-btn shine flex flex-col items-start gap-2 rounded-2xl p-3 text-left text-sm">
                <Radio size={18} className={liveSession ? 'text-red-400' : 'text-white/80'} />
                <span className="font-semibold">{liveSession ? 'Join live now' : 'Auditorium'}</span>
              </button>
              <button onClick={() => { closeWelcome(); nav('/event/hall'); }} className="glass-btn shine flex flex-col items-start gap-2 rounded-2xl p-3 text-left text-sm">
                <Store size={18} /> <span className="font-semibold">Explore booths</span>
              </button>
              <button onClick={() => { closeWelcome(); setHub('agenda'); }} className="glass-btn shine flex flex-col items-start gap-2 rounded-2xl p-3 text-left text-sm">
                <CalendarDays size={18} /> <span className="font-semibold">See agenda</span>
              </button>
            </div>
            <Button className="mt-5 w-full" size="lg" onClick={() => { closeWelcome(); if (settings?.bgMusicUrl) { setMusic(true); musicRef.current?.play().catch(() => {}); } }}>Start exploring</Button>
          </div>
        </div>
      )}

      <HubRail
        onOpen={setHub}
        badges={{
          people: connections.filter((c) => c.to === me?.id && c.status === 'pending').length,
          meetings: meetings.filter((m) => m.withUserId === me?.id && m.status === 'requested').length,
          quiz: quizzes.filter((q) => q.status === 'open' && !quizResponses.some((r) => r.quizId === q.id && r.userId === me?.id)).length,
        }}
      />
      <HubPanel
        section={hub}
        onSection={setHub}
        onClose={() => setHub(null)}
        onOpenMedia={openMedia}
        onOpenBooth={(id) => { setHub(null); nav(`/event/booth/${id}`); }}
        onJoinSession={(id) => { setHub(null); goStage(id); }}
        onHelpChat={() => { setHub(null); setChat('helpdesk'); }}
      />
      {tablesOpen && <TablesPanel onClose={() => setTablesOpen(false)} onJoin={(n) => { setTablesOpen(false); setTable(n); }} />}
      {table && <TableRoom table={table} onLeave={() => setTable(null)} />}
      {settings?.bgMusicUrl && <MusicTrack ref={musicRef} url={settings.bgMusicUrl} />}
      <AgendaDrawer open={agenda} onClose={() => setAgenda(false)} sessions={sessions} presence={presence} onJoin={(id) => { setAgenda(false); goStage(id); }} />
      <Drawer open={people} onClose={() => setPeople(false)} title={`In ${scene.name} now`}>
        <ul className="divide-y">
          {here.map((p) => (
            <li key={p.userId} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={p.name} id={p.userId} size={34} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{p.name}</div>
                <div className="truncate text-xs text-neutral-500">{p.company}</div>
              </div>
              {p.role !== 'attendee' && <Badge color="purple">{p.role}</Badge>}
            </li>
          ))}
        </ul>
        <div className="p-4"><Button variant="outline" className="w-full" onClick={() => { setPeople(false); setChat('lounge'); }}><Users size={15} /> Say hi in group chat</Button></div>
      </Drawer>
      {intro && settings?.introVideoUrl && (
        <FullVideo
          url={settings.introVideoUrl}
          onDone={() => {
            sessionStorage.setItem('ve:introSeen', '1');
            setIntro(false);
          }}
        />
      )}
      {transition && <TransitionVideo key={transition.url} url={transition.url} seconds={transition.seconds} onReveal={transition.then} onClose={() => setTransition(null)} />}
      
      {openBooth && <BoothPanel key={openBooth.id + (boothTab ?? '')} booth={openBooth} initialTab={boothTab} onClose={() => { setBooth(null); setBoothTab(undefined); }} onOpen={openMedia} />}
      {library && <LibraryPanel {...library} onClose={() => setLibrary(null)} onOpen={openMedia} />}
      {board && <LeaderboardPanel onClose={() => setBoard(false)} />}
      <Drawer open={!!chat} onClose={() => setChat(null)} title={chat === 'lounge' ? 'Networking Lounge – Group chat' : 'Help Desk'}>
        {chat && me && <Chat room={chat === 'lounge' ? 'lounge' : `helpdesk:${me.id}`} emptyText={chat === 'helpdesk' ? 'Ask us anything – the organiser team will reply here.' : undefined} />}
      </Drawer>
      <Modal open={bell} onClose={() => setBell(false)} title="Announcements">
        {!sortedNotices.length ? <Empty>No announcements yet.</Empty> : (
          <ul className="divide-y">
            {sortedNotices.map((n) => (
              <li key={n.id} className="p-4">
                <div className="text-sm">{n.text}</div>
                <div className="mt-1 text-xs text-neutral-400">{fmtTime(n.createdAt)}</div>
              </li>
            ))}
          </ul>
        )}
      </Modal>
      <MediaViewer item={viewer?.item ?? null} items={viewer?.list} onClose={() => setViewer(null)} />
      <AttentionOverlay attention={attention} max={settings?.attention.maxPings ?? 3} />
    </div>
  );
}

function AgendaDrawer({ open, onClose, sessions, presence, onJoin }: { open: boolean; onClose: () => void; sessions: Session[]; presence: PresenceState[]; onJoin: (id: string) => void }) {
  const sorted = [...sessions].sort((a, b) => (a.status === 'live' ? -1 : b.status === 'live' ? 1 : (a.startsAt ?? '').localeCompare(b.startsAt ?? '')));
  return (
    <Drawer open={open} onClose={onClose} title={<span className="flex items-center gap-2"><CalendarDays size={18} /> Agenda</span>}>
      {!sorted.length ? <Empty>No sessions yet.</Empty> : (
        <ul className="space-y-3 p-4">
          {sorted.map((s) => {
            const n = presence.filter((p) => p.location === `stage:${s.id}`).length;
            return (
              <li key={s.id} className={cx('rounded-2xl border p-4', s.status === 'live' ? 'border-red-200 bg-red-50' : 'border-neutral-200')}>
                <div className="flex items-center gap-2 text-xs">
                  {s.status === 'live' ? <Badge color="red">● LIVE</Badge> : s.status === 'ended' ? <Badge>Ended</Badge> : <Badge color="blue">Upcoming</Badge>}
                  {s.startsAt && <span className="text-neutral-500">{fmtTime(s.startsAt)}</span>}
                  {n > 0 && <span className="text-neutral-500">· {n} watching</span>}
                </div>
                <div className="mt-2 font-semibold">{s.title}</div>
                {s.description && <p className="mt-1 text-sm text-neutral-600">{s.description}</p>}
                <Button size="sm" className="mt-3" variant={s.status === 'live' ? 'danger' : 'outline'} onClick={() => onJoin(s.id)}>
                  {s.status === 'live' ? 'Join now' : s.status === 'ended' ? 'Watch / certificate' : 'Open stage'}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Drawer>
  );
}

import { forwardRef } from 'react';
const MusicTrack = forwardRef<HTMLAudioElement, { url: string }>(function MusicTrack({ url }, ref) {
  const src = useResolvedUrl(url);
  return <audio ref={ref} src={src} loop preload="none" style={{ display: 'none' }} onPlay={(e) => ((e.target as HTMLAudioElement).volume = 0.35)} />;
});

function BoothBar({ booth, index, total, presence, onPrev, onNext, onTab }: {
  booth: import('../../lib/types').Booth; index: number; total: number; presence: PresenceState[];
  onPrev: () => void; onNext: () => void; onTab: (t: BoothTab) => void;
}) {
  const reps = presence.filter((p) => p.boothId === booth.id);
  const here = presence.filter((p) => p.location === `booth:${booth.id}`).length;
  const col = boothColor(booth, index);
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-[84px] flex justify-center px-3 sm:bottom-auto sm:top-[76px] xl:inset-x-auto xl:left-[440px] xl:top-3 xl:px-0">
      <div className="glass pointer-events-auto flex max-w-full animate-fadeup items-center gap-2 rounded-2xl p-2 text-white shadow-2xl">
        <button onClick={onPrev} className="glass-btn shine rounded-xl p-2" title="Previous booth"><ChevronLeft size={18} /></button>
        <div className="flex min-w-0 items-center gap-2.5 px-1">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold shadow-lg" style={{ background: col }}>
            {booth.name.split(' ').slice(0, 2).map((w) => w[0]).join('')}
          </span>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-sm font-semibold">{booth.name}</div>
            <div className="flex items-center gap-2 text-[11px] text-white/70">
              {reps.length ? <span className="flex items-center gap-1 text-emerald-300"><i className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />{reps[0].name.split(' ')[0]} online</span> : <span>Rep offline</span>}
              {here > 1 && <span>· {here} visiting</span>}
              <span className="hidden sm:inline">· Booth {index + 1} of {total}</span>
            </div>
          </div>
        </div>
        <div className="hidden gap-1.5 md:flex">
          <button onClick={() => onTab('chat')} className="glass-btn shine rounded-xl px-3 py-2 text-xs font-semibold">Chat</button>
          <button onClick={() => onTab('meet')} className="glass-btn shine rounded-xl px-3 py-2 text-xs font-semibold">Book meeting</button>
          <button onClick={() => onTab('lead')} className="shine rounded-xl bg-brand px-3 py-2 text-xs font-semibold shadow-lg shadow-brand/40 transition hover:-translate-y-0.5">Enquire</button>
        </div>
        <button onClick={onNext} className="glass-btn shine rounded-xl p-2" title="Next booth"><ChevronRight size={18} /></button>
      </div>
    </div>
  );
}
