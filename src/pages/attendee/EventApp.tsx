import { Award, Bell, ChevronLeft, LayoutDashboard, LogOut, Radio, Trophy, User } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { SceneCanvas } from '../../components/SceneCanvas';
import { MediaViewer } from '../../components/MediaViewer';
import { Chat } from '../../components/Chat';
import { Drawer, Modal, cx, toast, Empty } from '../../components/ui';
import { embedUrl, useApp, useCollection, useMediaMap, usePresence, useResolvedUrl } from '../../lib/hooks';
import { track } from '../../lib/tracker';
import type { HotspotAction, MediaItem } from '../../lib/types';
import { fmtTime, isStaff } from '../../lib/util';
import { AttentionOverlay, useRuntime } from './runtime';
import { BoothPanel, LeaderboardPanel, LibraryPanel } from './Panels';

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
  const { sceneId: routeScene } = useParams();
  const [scenes, scenesLoading] = useCollection('scenes');
  const [booths] = useCollection('booths');
  const [sessions] = useCollection('sessions');
  const [notices] = useCollection('notices');
  const media = useMediaMap();
  const presence = usePresence();

  const navScenes = useMemo(() => scenes.filter((s) => s.inNav).sort((a, b) => a.navOrder - b.navOrder), [scenes]);
  const sceneId = routeScene ?? settings?.startSceneId ?? navScenes[0]?.id;
  const scene = scenes.find((s) => s.id === sceneId) ?? navScenes[0];
  const liveSession = sessions.find((s) => s.status === 'live');

  const [viewer, setViewer] = useState<MediaItem | null>(null);
  const [booth, setBooth] = useState<string | null>(null);
  const [library, setLibrary] = useState<{ tag?: string; title?: string } | null>(null);
  const [chat, setChat] = useState<null | 'lounge' | 'helpdesk'>(null);
  const [board, setBoard] = useState(false);
  const [bell, setBell] = useState(false);
  const [menu, setMenu] = useState(false);
  const [seenNotices, setSeenNotices] = useState(() => Number(localStorage.getItem('ve:noticesSeen') || 0));
  const [intro, setIntro] = useState(() => !!settings?.introVideoUrl && !sessionStorage.getItem('ve:introSeen'));
  const [transition, setTransition] = useState<string | null>(null);
  const lastScene = useRef<{ id: string; at: number } | null>(null);

  const { attention } = useRuntime({ location: scene?.id ?? 'lobby' });

  // track scene enter / leave (dwell time) + play transition video
  useEffect(() => {
    if (!scene) return;
    const prev = lastScene.current;
    if (prev && prev.id !== scene.id) track('scene_leave', { sceneId: prev.id, meta: { seconds: Math.round((Date.now() - prev.at) / 1000) } });
    if (!prev || prev.id !== scene.id) {
      track('scene_enter', { sceneId: scene.id });
      if (prev && scene.entryVideoUrl) setTransition(scene.entryVideoUrl);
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
        return setBooth(a.boothId);
      case 'stage':
        return goStage(a.sessionId);
      case 'chat':
        return setChat(a.room);
      case 'library':
        return setLibrary({ tag: a.tag, title: a.title });
      case 'leaderboard':
        return settings?.leaderboardEnabled ? setBoard(true) : undefined;
    }
  };

  // live counts per hotspot target (e.g. "Auditorium · 34 here")
  const counts = useMemo(() => {
    const byLoc = new Map<string, number>();
    presence.forEach((p) => byLoc.set(p.location, (byLoc.get(p.location) ?? 0) + 1));
    const out: Record<string, number> = {};
    scene?.hotspots.forEach((h) => {
      if (h.action.type === 'scene') out[h.id] = byLoc.get(h.action.sceneId) ?? 0;
      if (h.action.type === 'stage') out[h.id] = [...byLoc.entries()].filter(([k]) => k.startsWith('stage:')).reduce((a, [, v]) => a + v, 0);
    });
    return out;
  }, [presence, scene]);

  const sortedNotices = [...notices].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const unread = sortedNotices.filter((n) => new Date(n.createdAt).getTime() > seenNotices).length;
  const logo = useResolvedUrl(settings?.logoUrl);
  const openBooth = booths.find((b) => b.id === booth);

  if (!scene)
    return <div className="flex h-full items-center justify-center bg-neutral-950 text-white/60">{scenesLoading ? 'Loading venue…' : 'No scenes yet. Ask the admin to add one.'}</div>;

  return (
    <div className="relative h-full w-full overflow-hidden bg-black">
      <SceneCanvas scene={scene} media={media} onAction={onAction} counts={counts} />

      {/* top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-3">
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl bg-white/90 px-3 py-1.5 shadow backdrop-blur">
            {logo && <img src={logo} alt="" className="h-7 w-auto" />}
            <span className="hidden text-sm font-semibold text-neutral-800 sm:inline">{settings?.name}</span>
          </div>
          {routeScene && routeScene !== settings?.startSceneId && (
            <button onClick={() => nav(-1)} className="flex items-center gap-1 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white shadow">
              <ChevronLeft size={16} /> Back
            </button>
          )}
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          {liveSession && (
            <button onClick={() => goStage(liveSession.id)} className="flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1.5 text-xs font-bold text-white shadow-lg">
              <Radio size={14} className="animate-pulse" /> LIVE: <span className="max-w-[160px] truncate font-medium">{liveSession.title}</span>
            </button>
          )}
          {settings?.leaderboardEnabled && (
            <button onClick={() => setBoard(true)} className="rounded-full bg-white/90 p-2 shadow" title="Leaderboard">
              <Trophy size={18} className="text-amber-500" />
            </button>
          )}
          <button
            onClick={() => {
              setBell(true);
              const n = Date.now();
              setSeenNotices(n);
              localStorage.setItem('ve:noticesSeen', String(n));
            }}
            className="relative rounded-full bg-white/90 p-2 shadow"
            title="Announcements"
          >
            <Bell size={18} className="text-neutral-700" />
            {unread > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">{unread}</span>}
          </button>
          <div className="relative">
            <button onClick={() => setMenu(!menu)} className="rounded-full bg-brand p-2 text-white shadow" title={me?.name}>
              <User size={18} />
            </button>
            {menu && (
              <div className="absolute right-0 top-11 w-56 overflow-hidden rounded-xl bg-white text-sm shadow-xl" onMouseLeave={() => setMenu(false)}>
                <div className="border-b px-3 py-2">
                  <div className="font-semibold">{me?.name}</div>
                  <div className="text-xs text-neutral-500">{me?.email}</div>
                </div>
                {sessions.filter((s) => s.status === 'ended').map((s) => (
                  <button key={s.id} onClick={() => nav(`/certificate/${s.id}`)} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-neutral-50">
                    <Award size={15} /> Certificate: <span className="truncate">{s.title}</span>
                  </button>
                ))}
                {(isStaff(me?.role) || me?.role === 'exhibitor') && (
                  <button onClick={() => nav('/admin')} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-neutral-50">
                    <LayoutDashboard size={15} /> {me?.role === 'exhibitor' ? 'My booth dashboard' : 'Admin dashboard'}
                  </button>
                )}
                <button onClick={() => logout()} className="flex w-full items-center gap-2 px-3 py-2 text-left text-red-600 hover:bg-red-50">
                  <LogOut size={15} /> Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* bottom nav */}
      <div className="absolute inset-x-0 bottom-0 flex justify-center p-2">
        <nav className="flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-white/95 px-2 py-1.5 shadow-xl backdrop-blur scrollbar-thin">
          {navScenes.map((s) => (
            <button
              key={s.id}
              onClick={() => nav(`/event/${s.id}`)}
              className={cx('whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-medium transition sm:text-sm', s.id === scene.id ? 'bg-brand text-white' : 'text-neutral-600 hover:bg-neutral-100')}
            >
              {s.navLabel || s.name}
            </button>
          ))}
        </nav>
      </div>

      {intro && settings?.introVideoUrl && (
        <FullVideo
          url={settings.introVideoUrl}
          onDone={() => {
            sessionStorage.setItem('ve:introSeen', '1');
            setIntro(false);
          }}
        />
      )}
      {transition && <FullVideo url={transition} onDone={() => setTransition(null)} />}
      <MediaViewer item={viewer} onClose={() => setViewer(null)} />
      {openBooth && <BoothPanel booth={openBooth} onClose={() => setBooth(null)} onOpen={(m) => { setViewer(m); track('open_media', { targetId: m.id }); }} />}
      {library && <LibraryPanel {...library} onClose={() => setLibrary(null)} onOpen={(m) => { setViewer(m); track('open_media', { targetId: m.id }); }} />}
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
      <AttentionOverlay attention={attention} max={settings?.attention.maxPings ?? 3} />
    </div>
  );
}
