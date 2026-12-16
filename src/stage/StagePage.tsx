import { ArrowLeft, Captions, Hand, Languages, Mic, MicOff, MonitorUp, Radio, Square, Users, Video, VideoOff, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { backend } from '../lib/backend';
import { embedUrl, useApp, useCollection, useInterval, usePresence } from '../lib/hooks';
import { track } from '../lib/tracker';
import { prepareTranslator, translateText } from '../lib/translate';
import { speak, speechSupported, startRecognition } from '../lib/speech';
import type { Attendance, Command, PresenceState, Session } from '../lib/types';
import { isStaff, LANGS, nowIso, SPEECH_LOCALE, uid } from '../lib/util';
import { Chat } from '../components/Chat';
import { SeatMap } from '../components/SeatMap';
import { Avatar, Badge, Button, cx, Tabs, toast } from '../components/ui';
import { AttentionOverlay, useRuntime } from '../pages/attendee/runtime';
import { useLiveKit } from './useLiveKit';
import { HandQueue, PollsPanel, QAPanel, seatLabel, VideoTile } from './parts';

const REACTIONS = ['👏', '❤️', '😂', '🎉', '👍', '🔥'];
const beats = (a: PresenceState, b: PresenceState) => a.joinedAt < b.joinedAt || (a.joinedAt === b.joinedAt && a.userId < b.userId);

export default function StagePage() {
  const { sessionId = '' } = useParams();
  const { me, settings } = useApp();
  const nav = useNavigate();
  const [sessions, loading] = useCollection('sessions');
  const session = sessions.find((s) => s.id === sessionId);
  if (loading) return <div className="flex h-full items-center justify-center bg-neutral-950 text-white/60">Loading session…</div>;
  if (!session || !me || !settings)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-neutral-950 text-white">
        Session not found. <Button onClick={() => nav('/event')}>Back to event</Button>
      </div>
    );
  return <Stage key={session.id} session={session} />;
}

function Stage({ session }: { session: Session }) {
  const { me: meMaybe, settings: settingsMaybe } = useApp();
  const me = meMaybe!;
  const settings = settingsMaybe!;
  const nav = useNavigate();
  const id = session.id;
  const isSpeaker = session.speakerIds.includes(me.id) || isStaff(me.role);
  const isHost = isSpeaker; // speakers + staff can run the session
  const presenceAll = usePresence();
  const stageStates = useMemo(() => presenceAll.filter((p) => p.location === `stage:${id}`), [presenceAll, id]);
  const audience = useMemo(
    () => stageStates.filter((s) => !session.speakerIds.includes(s.userId) && s.role !== 'superadmin' && s.role !== 'moderator'),
    [stageStates, session.speakerIds],
  );
  const mine = audience.find((s) => s.userId === me.id);
  const speakersHere = stageStates.filter((s) => session.speakerIds.includes(s.userId));

  const [hand, setHand] = useState(false);
  const [micGranted, setMicGranted] = useState(false);
  const [talking, setTalking] = useState(false);
  const [tab, setTab] = useState<'qa' | 'polls' | 'chat' | 'seats' | 'hands'>(isHost ? 'hands' : 'qa');
  const [lang, setLang] = useState(() => localStorage.getItem('ve:lang') || session.sourceLanguage);
  const [voice, setVoice] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [interim, setInterim] = useState('');
  const [capOn, setCapOn] = useState(false);
  const [manualCap, setManualCap] = useState('');
  const [floating, setFloating] = useState<{ id: string; emoji: string; left: number }[]>([]);

  const live = session.status === 'live';
  const useLk = session.streamMode === 'livekit' && (live || isHost);
  const lk = useLiveKit(id, useLk);
  const lkRef = useRef(lk);
  lkRef.current = lk;

  const onCommand = useCallback((cmd: Command) => {
    if (cmd.type === 'mic' && cmd.payload.sessionId === id) {
      const granted = !!cmd.payload.granted;
      setMicGranted(granted);
      if (granted) {
        setHand(false);
        runtimeRef.current?.presence.current?.update({ hand: false });
        toast('🎤 The speaker gave you the mic. Hold SPACE (or tap “Speak”) and talk.', 'success');
      } else {
        lkRef.current.setMic(false);
        setTalking(false);
        runtimeRef.current?.presence.current?.update({ mic: false });
        toast('Your mic was turned off by the host.');
      }
    }
    if (cmd.type === 'lower_hand') {
      setHand(false);
      runtimeRef.current?.presence.current?.update({ hand: false });
    }
  }, [id]);

  const runtime = useRuntime({
    location: `stage:${id}`,
    sessionId: id,
    strict: !!session.strictAttendance || settings.attention.strictLogout,
    onCommand,
  });
  const runtimeRef = useRef(runtime);
  runtimeRef.current = runtime;
  const presence = runtime.presence;
  const attention = runtime.attention;

  // ---------- seat assignment ----------
  useEffect(() => {
    if (isSpeaker || !mine) return;
    const total = session.seatRows * session.seatCols;
    const taken = new Map<number, PresenceState>();
    audience.forEach((s) => s.userId !== me.id && s.seat != null && taken.set(s.seat, s));
    const conflict = mine.seat != null && taken.has(mine.seat) && beats(taken.get(mine.seat)!, mine);
    if (mine.seat != null && !conflict && mine.seat < total) return;
    const pref = Number(sessionStorage.getItem(`ve:seat:${id}`));
    let seat: number | undefined = Number.isInteger(pref) && pref >= 0 && pref < total && !taken.has(pref) ? pref : undefined;
    if (seat == null) for (let i = 0; i < total; i++) if (!taken.has(i)) { seat = i; break; }
    if (seat != null) presence.current?.update({ seat });
  }, [audience, mine?.seat, mine?.joinedAt, isSpeaker]);

  const pickSeat = (seat: number) => {
    sessionStorage.setItem(`ve:seat:${id}`, String(seat));
    presence.current?.update({ seat });
  };

  // ---------- attendance accounting ----------
  const acc = useRef<Attendance | null>(null);
  const flush = useCallback(() => {
    if (acc.current) backend.put('attendance', { ...acc.current, lastSeen: nowIso() }).catch(() => {});
  }, []);
  useEffect(() => {
    track('stage_join', { targetId: id });
    if (!isSpeaker)
      backend.get('attendance', `${id}_${me.id}`).then((a) => {
        acc.current = a ?? { id: `${id}_${me.id}`, sessionId: id, userId: me.id, name: me.name, activeSeconds: 0, awaySeconds: 0, pingsSent: 0, pingsAnswered: 0, firstJoin: nowIso(), lastSeen: nowIso() };
      });
    return () => {
      flush();
      track('stage_leave', { targetId: id });
    };
  }, [id]);
  useInterval(() => {
    if (!acc.current || !live) return;
    if (attention.phase === 'active') acc.current.activeSeconds += 5;
    else acc.current.awaySeconds += 5;
  }, 5000);
  useInterval(flush, 30000);
  const prevAtt = useRef({ phase: attention.phase, level: attention.level });
  useEffect(() => {
    const p = prevAtt.current;
    if (acc.current) {
      if (attention.phase === 'ping' && attention.level > (p.phase === 'ping' ? p.level : 0)) acc.current.pingsSent++;
      if (p.phase === 'ping' && attention.phase === 'active') acc.current.pingsAnswered++;
    }
    prevAtt.current = { phase: attention.phase, level: attention.level };
  }, [attention.phase, attention.level]);

  // ---------- speak (mic) ----------
  const canSpeak = isSpeaker || micGranted;
  const setTalk = useCallback(
    async (on: boolean) => {
      if (on && !canSpeak) return;
      if (lkRef.current.status === 'connected') {
        const ok = await lkRef.current.setMic(on);
        if (!ok && on) return toast('Could not turn on the mic. Check browser permission.', 'error');
      }
      setTalking(on);
      if (!isSpeaker) presence.current?.update({ mic: on });
    },
    [canSpeak, isSpeaker],
  );
  useEffect(() => {
    if (!canSpeak) return;
    let ptt = false;
    const typing = (e: KeyboardEvent) => ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName);
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || typing(e)) return;
      e.preventDefault();
      if (!talking) {
        ptt = true;
        setTalk(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || typing(e)) return;
      if (ptt) {
        ptt = false;
        setTalk(false);
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [canSpeak, talking, setTalk]);

  const toggleHand = () => {
    const next = !hand;
    setHand(next);
    presence.current?.update({ hand: next, handAt: Date.now() });
    if (next) {
      track('hand_raise', { targetId: id });
      toast('✋ Hand raised – the speaker can see your name and give you the mic.');
    }
  };

  // ---------- captions + reactions ----------
  useEffect(() => {
    return backend.onLive(async (msg) => {
      if (msg.sessionId !== id) return;
      if (msg.t === 'reaction') {
        const f = { id: uid(), emoji: msg.emoji, left: 10 + Math.random() * 80 };
        setFloating((l) => [...l.slice(-25), f]);
        setTimeout(() => setFloating((l) => l.filter((x) => x.id !== f.id)), 2500);
        return;
      }
      if (!msg.final) {
        setInterim(msg.lang === lang ? msg.text : msg.text);
        return;
      }
      setInterim('');
      const out = await translateText(msg.text, msg.lang, lang);
      setLines((l) => [...l.slice(-1), out]);
      if (voice && lang !== msg.lang) speak(out, SPEECH_LOCALE[lang] ?? lang);
    }, id);
  }, [id, lang, voice]);

  useEffect(() => {
    lk.setVolume(voice ? 0.2 : 1);
  }, [voice]);

  useEffect(() => {
    if (!capOn) return;
    let seq = Date.now();
    let last = 0;
    return startRecognition(
      SPEECH_LOCALE[session.sourceLanguage] ?? 'en-IN',
      (text, final) => {
        const now = Date.now();
        if (!final && now - last < 350) return;
        last = now;
        backend.sendLive({ t: 'caption', sessionId: id, seq: final ? ++seq : seq, text, final, lang: session.sourceLanguage });
      },
      (err) => {
        toast(err, 'error');
        setCapOn(false);
      },
    );
  }, [capOn, id, session.sourceLanguage]);

  const sendManualCaption = () => {
    if (!manualCap.trim()) return;
    backend.sendLive({ t: 'caption', sessionId: id, seq: Date.now(), text: manualCap.trim(), final: true, lang: session.sourceLanguage });
    setManualCap('');
  };

  const chooseLang = async (l: string) => {
    setLang(l);
    localStorage.setItem('ve:lang', l);
    setLines([]);
    const how = await prepareTranslator(session.sourceLanguage, l);
    if (how === 'device') toast(`Translating to ${LANGS[l] ?? l} on your device`, 'success');
  };

  const react = (emoji: string) => backend.sendLive({ t: 'reaction', sessionId: id, emoji, from: me.id });

  // ---------- host controls ----------
  const goLive = async () => {
    await backend.put('sessions', { ...session, status: 'live', startsAt: nowIso(), endsAt: undefined });
    await backend.put('notices', { id: uid('n_'), text: `🔴 "${session.title}" is live now`, sessionId: id, createdAt: nowIso() });
    await backend.put('commands', { id: uid('cmd_'), to: 'all', type: 'goto', payload: { sessionId: id, label: session.title }, by: me.id, createdAt: nowIso() });
  };
  const endSession = async () => {
    if (!confirm('End this session for everyone?')) return;
    await backend.put('sessions', { ...session, status: 'ended', endsAt: nowIso() });
    setCapOn(false);
    lk.setMic(false);
  };

  // ---------- render ----------
  const speakingAudience = audience.filter((s) => s.mic);
  const embed = session.embedUrl ? embedUrl(session.embedUrl, { autoplay: true }) ?? session.embedUrl : null;
  const showEmbed = session.streamMode === 'embed' || (session.status === 'ended' && !!session.embedUrl);
  const waiting = !live && !isHost && !(session.status === 'ended' && session.embedUrl);
  const langs = Array.from(new Set([session.sourceLanguage, ...settings.translationLanguages]));
  const sideTabs = [
    ...(isHost ? [{ id: 'hands' as const, label: <span className="flex items-center justify-center gap-1"><Hand size={13} />{audience.filter((a) => a.hand).length}</span> }] : []),
    { id: 'qa' as const, label: 'Q&A' },
    { id: 'polls' as const, label: 'Polls' },
    { id: 'chat' as const, label: 'Chat' },
    { id: 'seats' as const, label: 'Seats' },
  ];

  return (
    <div className="flex h-full flex-col bg-neutral-950 text-white">
      {/* header */}
      <header className="relative z-10 flex flex-wrap items-center gap-2 border-b border-white/10 bg-neutral-950/80 px-3 py-2 backdrop-blur">
        <button onClick={() => nav(isStaff(me.role) && !session.speakerIds.includes(me.id) ? '/admin/sessions' : '/event/auditorium')} className="rounded-lg p-1.5 hover:bg-white/10" title="Leave">
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{session.title}</div>
          <div className="flex items-center gap-2 text-xs text-white/50">
            {live ? <span className="flex items-center gap-1 font-bold text-red-400"><Radio size={12} className="animate-pulse" /> LIVE</span> : <span className="uppercase">{session.status}</span>}
            <span className="flex items-center gap-1"><Users size={12} /> {stageStates.length} in session</span>
            {mine?.seat != null && <span>· Your seat {seatLabel(session, mine.seat)}</span>}
          </div>
        </div>
        <label className="flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs" title="Caption / translation language">
          <Languages size={14} />
          <select value={lang} onChange={(e) => chooseLang(e.target.value)} className="bg-transparent outline-none">
            {langs.map((l) => (
              <option key={l} value={l} className="text-black">{LANGS[l] ?? l}{l === session.sourceLanguage ? ' (original)' : ''}</option>
            ))}
          </select>
        </label>
        {lang !== session.sourceLanguage && (
          <button onClick={() => setVoice(!voice)} className={cx('flex items-center gap-1 rounded-lg px-2 py-1 text-xs', voice ? 'bg-brand' : 'bg-white/10')} title="Hear the translation as AI voice">
            {voice ? <Volume2 size={14} /> : <VolumeX size={14} />} {LANGS[lang]} voice
          </button>
        )}
        {isHost && !live && session.status !== 'ended' && <Button size="sm" variant="danger" onClick={goLive}><Radio size={14} /> Go live</Button>}
        {isHost && live && <Button size="sm" variant="outline" onClick={endSession}><Square size={14} /> End session</Button>}
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* main stage */}
        <main className="relative flex min-h-[40vh] flex-1 items-center justify-center overflow-hidden p-3">
          <img src="/demo/scenes/auditorium.jpg" alt="" className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-md" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-neutral-950/40 via-neutral-950/60 to-neutral-950" />
          {waiting ? (
            <div className="relative max-w-lg animate-fadeup text-center">
              <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.25em] text-white/70">Starting soon</span>
              <h2 className="font-display text-4xl">{session.title}</h2>
              {session.description && <p className="mt-2 text-white/60">{session.description}</p>}
              <p className="mt-6 text-sm text-white/50">Stay on this page – it switches to live automatically. Pick your seat and send questions in advance.</p>
            </div>
          ) : showEmbed && embed ? (
            <iframe src={embed} className="h-full w-full rounded-xl" allow="autoplay; fullscreen; encrypted-media" title="stream" />
          ) : lk.status === 'connected' && lk.videos.length ? (
            <div className={cx('grid h-full w-full gap-2', lk.videos.length > 1 && 'grid-cols-1 md:grid-cols-2')}>
              {lk.videos.slice(0, 4).map((v) => (
                <VideoTile key={v.key} track={v.track} name={v.isScreen ? `${v.name} (screen)` : v.name} mirror={v.isLocal && !v.isScreen} speaking={lk.speaking.includes(v.identity)} />
              ))}
            </div>
          ) : (
            <div className="relative flex max-w-2xl animate-fadeup flex-col items-center text-center">
              <div className="flex flex-wrap justify-center gap-6">
                {(speakersHere.length ? speakersHere : [{ userId: 'none', name: 'Speaker', company: 'joining soon' } as PresenceState]).map((sp) => {
                  const on = lk.speaking.includes(sp.userId) || (sp.userId === me.id && talking);
                  return (
                    <div key={sp.userId} className="flex flex-col items-center">
                      <div className={cx('relative rounded-full p-1.5 transition', on ? 'bg-gradient-to-tr from-brand to-amber-400 shadow-[0_0_60px_rgba(225,29,116,.55)]' : 'bg-white/10')}>
                        <div className="rounded-full ring-4 ring-neutral-950"><Avatar name={sp.name} id={sp.userId} size={112} /></div>
                        {live && <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold">LIVE</span>}
                      </div>
                      <div className="mt-4 text-lg font-semibold">{sp.name}</div>
                      <div className="text-sm text-white/50">{sp.company}</div>
                      <div className="mt-3 flex h-6 items-end gap-1">
                        {[0, 1, 2, 3, 4].map((i) => (
                          <span key={i} className={cx('w-1.5 origin-bottom rounded-full bg-white/80', on ? 'animate-eq' : 'h-1.5 opacity-40')} style={on ? { height: 24, animationDelay: `${i * 0.12}s` } : undefined} />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-6 max-w-md text-sm text-white/50">
                {lk.status === 'unavailable'
                  ? 'Demo mode: hands, seats, pings, Q&A, polls, captions and translation work across tabs. Connect LiveKit for real audio/video – no Zoom link needed.'
                  : lk.status === 'connecting'
                    ? 'Connecting to the live stage…'
                    : lk.status === 'error'
                      ? `Could not connect: ${lk.error}`
                      : isHost
                        ? 'Turn on your camera, share your screen, or just speak.'
                        : 'Audio stage – you are listening live.'}
              </div>
            </div>
          )}

          {speakingAudience.map((s) => (
            <div key={s.userId} className="absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-2 rounded-full bg-red-600 px-4 py-2 text-sm font-semibold shadow-xl">
              <Mic size={16} className="animate-pulse" /> {s.name}{s.company ? ` (${s.company})` : ''} is speaking
            </div>
          ))}

          {lk.needsAudioClick && (
            <button onClick={lk.startAudio} className="absolute inset-x-0 top-14 mx-auto w-max rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-black shadow-lg">
              🔊 Click to enable audio
            </button>
          )}

          {(lines.length > 0 || interim) && (
            <div className="pointer-events-none absolute inset-x-4 bottom-4 mx-auto max-w-3xl rounded-xl bg-black/80 px-4 py-2 text-center text-lg leading-snug">
              {lines.map((l, i) => (
                <div key={i} className={i < lines.length - 1 ? 'text-white/50 text-base' : ''}>{l}</div>
              ))}
              {interim && <div className="text-base italic text-white/50">{interim}</div>}
            </div>
          )}

          {floating.map((f) => (
            <span key={f.id} className="pointer-events-none absolute bottom-16 animate-floatup text-4xl" style={{ left: `${f.left}%` }}>
              {f.emoji}
            </span>
          ))}
        </main>

        {/* side panel */}
        <aside className="flex h-[45vh] w-full flex-col border-t border-white/10 lg:h-auto lg:w-[380px] lg:border-l lg:border-t-0">
          <div className="p-2">
            <Tabs dark value={tab} onChange={setTab} tabs={sideTabs} />
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            {tab === 'hands' && <HandQueue session={session} states={audience} dark />}
            {tab === 'qa' && <QAPanel session={session} dark />}
            {tab === 'polls' && <PollsPanel session={session} dark />}
            {tab === 'chat' && <Chat room={`session:${id}`} dark />}
            {tab === 'seats' && (
              <div className="p-3">
                <SeatMap session={session} states={audience} meId={me.id} onPick={isSpeaker ? undefined : pickSeat} />
                {!isSpeaker && <p className="mt-3 text-center text-xs text-white/40">Tap a free seat to move.</p>}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* controls */}
      <footer className="flex flex-wrap items-center justify-center gap-2 border-t border-white/10 px-3 py-2">
        {!isSpeaker && (
          <Button variant={hand ? 'primary' : 'dark'} onClick={toggleHand} disabled={micGranted} title="Raise your hand to ask by voice">
            <Hand size={16} /> {hand ? 'Lower hand' : 'Raise hand'}
          </Button>
        )}
        {canSpeak && (
          <Button
            variant={talking ? 'danger' : micGranted ? 'success' : 'dark'}
            onClick={() => setTalk(!talking)}
            title="Click to toggle, or hold SPACE to talk"
          >
            {talking ? <Mic size={16} className="animate-pulse" /> : <MicOff size={16} />} {talking ? 'Speaking… (click to mute)' : 'Speak now'}
            <kbd className="ml-1 rounded bg-white/20 px-1 text-[10px]">Space</kbd>
          </Button>
        )}
        {isHost && lk.status === 'connected' && lk.canPublish && (
          <>
            <Button variant="dark" onClick={() => lk.setCam(!lk.camOn)}>{lk.camOn ? <Video size={16} /> : <VideoOff size={16} />} Camera</Button>
            <Button variant="dark" onClick={() => lk.setScreen(!lk.screenOn)}><MonitorUp size={16} /> {lk.screenOn ? 'Stop share' : 'Share screen'}</Button>
          </>
        )}
        {isHost && (
          <>
            <Button variant={capOn ? 'primary' : 'dark'} onClick={() => setCapOn(!capOn)} disabled={!speechSupported()} title={speechSupported() ? 'Live captions from your voice' : 'Captions need Chrome or Edge'}>
              <Captions size={16} /> {capOn ? 'Captions on' : 'Live captions'}
            </Button>
            <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); sendManualCaption(); }}>
              <input value={manualCap} onChange={(e) => setManualCap(e.target.value)} placeholder="Type a caption line…" className="w-48 rounded-lg bg-white/10 px-2 py-1.5 text-sm outline-none placeholder:text-white/40" />
            </form>
          </>
        )}
        <div className="flex gap-1 rounded-lg bg-white/5 p-1">
          {REACTIONS.map((r) => (
            <button key={r} onClick={() => react(r)} className="rounded px-1.5 text-xl hover:bg-white/10">{r}</button>
          ))}
        </div>
        {micGranted && <Badge color="green">🎤 You have the mic</Badge>}
      </footer>
      <AttentionOverlay attention={attention} max={settings.attention.maxPings} />
    </div>
  );
}
