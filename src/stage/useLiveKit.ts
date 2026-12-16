import { useCallback, useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track, type RemoteTrack, type Participant } from 'livekit-client';
import { backend } from '../lib/backend';

export interface VideoItem {
  key: string;
  identity: string;
  name: string;
  isLocal: boolean;
  isScreen: boolean;
  track: Track;
}

export type LkStatus = 'idle' | 'connecting' | 'connected' | 'unavailable' | 'error';

/** Live audio/video for a session via LiveKit (WebRTC SFU). */
export function useLiveKit(sessionId: string | undefined, enabled: boolean) {
  const [status, setStatus] = useState<LkStatus>('idle');
  const [error, setError] = useState('');
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [canPublish, setCanPublish] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [speaking, setSpeaking] = useState<string[]>([]);
  const [needsAudioClick, setNeedsAudioClick] = useState(false);
  const roomRef = useRef<Room | null>(null);
  const audioEls = useRef(new Map<string, HTMLMediaElement>());
  const volume = useRef(1);

  const refresh = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;
    const list: VideoItem[] = [];
    const add = (p: Participant, isLocal: boolean) => {
      p.trackPublications.forEach((pub) => {
        if (pub.kind !== Track.Kind.Video || !pub.track) return;
        list.push({
          key: `${p.identity}-${pub.trackSid}`,
          identity: p.identity,
          name: p.name || p.identity,
          isLocal,
          isScreen: pub.source === Track.Source.ScreenShare,
          track: pub.track,
        });
      });
    };
    add(room.localParticipant, true);
    room.remoteParticipants.forEach((p) => add(p, false));
    setVideos(list.sort((a, b) => Number(b.isScreen) - Number(a.isScreen)));
    setCanPublish(!!room.localParticipant.permissions?.canPublish);
    setMicOn(room.localParticipant.isMicrophoneEnabled);
    setCamOn(room.localParticipant.isCameraEnabled);
    setScreenOn(room.localParticipant.isScreenShareEnabled);
  }, []);

  useEffect(() => {
    if (!enabled || !sessionId) return;
    let cancelled = false;
    const room = new Room({ adaptiveStream: true, dynacast: true });
    roomRef.current = room;
    (async () => {
      setStatus('connecting');
      try {
        const cred = await backend.liveKitToken(sessionId);
        if (!cred) {
          if (!cancelled) setStatus('unavailable');
          return;
        }
        room
          .on(RoomEvent.TrackSubscribed, (t: RemoteTrack) => {
            if (t.kind === Track.Kind.Audio) {
              const el = t.attach();
              el.volume = volume.current;
              document.body.appendChild(el);
              audioEls.current.set(t.sid ?? String(Math.random()), el);
            }
            refresh();
          })
          .on(RoomEvent.TrackUnsubscribed, (t: RemoteTrack) => {
            t.detach().forEach((el) => el.remove());
            if (t.sid) audioEls.current.delete(t.sid);
            refresh();
          })
          .on(RoomEvent.LocalTrackPublished, refresh)
          .on(RoomEvent.LocalTrackUnpublished, refresh)
          .on(RoomEvent.TrackMuted, refresh)
          .on(RoomEvent.TrackUnmuted, refresh)
          .on(RoomEvent.ParticipantConnected, refresh)
          .on(RoomEvent.ParticipantDisconnected, refresh)
          .on(RoomEvent.ParticipantPermissionsChanged, () => {
            refresh();
            if (!room.localParticipant.permissions?.canPublish) {
              room.localParticipant.setMicrophoneEnabled(false).catch(() => {});
              room.localParticipant.setCameraEnabled(false).catch(() => {});
            }
          })
          .on(RoomEvent.ActiveSpeakersChanged, (sp: Participant[]) => setSpeaking(sp.map((p) => p.identity)))
          .on(RoomEvent.AudioPlaybackStatusChanged, () => setNeedsAudioClick(!room.canPlaybackAudio))
          .on(RoomEvent.Disconnected, () => !cancelled && setStatus('idle'));
        await room.connect(cred.url, cred.token);
        if (cancelled) return room.disconnect();
        setStatus('connected');
        setNeedsAudioClick(!room.canPlaybackAudio);
        refresh();
      } catch (e) {
        if (!cancelled) {
          setStatus('error');
          setError((e as Error).message);
        }
      }
    })();
    return () => {
      cancelled = true;
      room.disconnect();
      audioEls.current.forEach((el) => el.remove());
      audioEls.current.clear();
      roomRef.current = null;
    };
  }, [sessionId, enabled, refresh]);

  const setMic = useCallback(async (on: boolean) => {
    const room = roomRef.current;
    if (!room || room.state !== 'connected') return false;
    try {
      await room.localParticipant.setMicrophoneEnabled(on);
      setMicOn(on);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, []);
  const setCam = useCallback(async (on: boolean) => {
    const room = roomRef.current;
    if (!room) return;
    await room.localParticipant.setCameraEnabled(on).catch((e) => setError(e.message));
    refresh();
  }, [refresh]);
  const setScreen = useCallback(async (on: boolean) => {
    const room = roomRef.current;
    if (!room) return;
    await room.localParticipant.setScreenShareEnabled(on, { audio: true }).catch((e) => setError(e.message));
    refresh();
  }, [refresh]);
  const startAudio = useCallback(() => roomRef.current?.startAudio().then(() => setNeedsAudioClick(false)), []);
  const setVolume = useCallback((v: number) => {
    volume.current = v;
    audioEls.current.forEach((el) => (el.volume = v));
  }, []);

  return { status, error, videos, canPublish, micOn, camOn, screenOn, speaking, needsAudioClick, setMic, setCam, setScreen, startAudio, setVolume };
}
