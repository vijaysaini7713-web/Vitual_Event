/* Speaker-side live captions using the browser's speech recognition (Chrome/Edge).
   Upgrade path: stream LiveKit audio to a server STT (Deepgram / Google / Sarvam) for all browsers. */
type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: any) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: any) => void) | null;
};

export const speechSupported = () =>
  typeof window !== 'undefined' && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

export function startRecognition(locale: string, onText: (text: string, final: boolean) => void, onError?: (msg: string) => void) {
  const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!Ctor) {
    onError?.('Speech recognition is not supported in this browser. Use Chrome or Edge on desktop.');
    return () => {};
  }
  let active = true;
  const rec: Rec = new Ctor();
  rec.lang = locale;
  rec.continuous = true;
  rec.interimResults = true;
  rec.onresult = (e: any) => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      onText(r[0].transcript.trim(), r.isFinal);
    }
  };
  rec.onerror = (e: any) => {
    if (e.error === 'not-allowed') {
      active = false;
      onError?.('Microphone permission denied for captions.');
    }
  };
  rec.onend = () => {
    if (active) setTimeout(() => active && rec.start(), 250);
  };
  rec.start();
  return () => {
    active = false;
    rec.stop();
  };
}

export function speak(text: string, locale: string) {
  if (!('speechSynthesis' in window) || !text) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = locale;
  const v = speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith(locale.slice(0, 2).toLowerCase()));
  if (v) u.voice = v;
  u.rate = 1.05;
  // keep the dubbed track close to live: drop the backlog if we fall behind
  if (speechSynthesis.pending) speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

export function beep() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.55);
  } catch {
    /* ignore */
  }
}
