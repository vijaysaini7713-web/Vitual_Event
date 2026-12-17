import { useEffect, useRef, useState } from 'react';
import { embedUrl, useResolvedUrl } from '../lib/hooks';
import { cx } from './ui';

const FADE_MS = 900;
export const clampSeconds = (s?: number) => Math.min(15, Math.max(3, Math.round(s || 12)));

/**
 * Full-screen transition video: plays up to `seconds` (max 15), then fades out.
 * `onReveal` runs when the fade starts, so whatever the click opens is already
 * underneath and appears as the video fades away. `onClose` runs after the fade.
 */
export function TransitionVideo({ url, seconds, onReveal, onClose }: { url: string; seconds?: number; onReveal?: () => void; onClose: () => void }) {
  const src = useResolvedUrl(url);
  const embed = src ? embedUrl(src, { autoplay: true, muted: true }) : null;
  const limit = clampSeconds(seconds);
  const [fading, setFading] = useState(false);
  const done = useRef(false);
  const reveal = useRef(onReveal);
  const close = useRef(onClose);
  reveal.current = onReveal;
  close.current = onClose;

  const finish = () => {
    if (done.current) return;
    done.current = true;
    reveal.current?.();
    setFading(true);
    setTimeout(() => close.current(), FADE_MS);
  };

  // safety net: never keep the visitor waiting much longer than the limit (slow network, blocked autoplay)
  useEffect(() => {
    const t = setTimeout(finish, (limit + (embed ? 0 : 6)) * 1000);
    return () => clearTimeout(t);
  }, [limit, embed]);

  return (
    <div
      className={cx('fixed inset-0 z-[70] bg-black transition-opacity ease-out', fading && 'pointer-events-none opacity-0')}
      style={{ transitionDuration: `${FADE_MS}ms` }}
    >
      {embed ? (
        <iframe src={embed} className="pointer-events-none h-full w-full" allow="autoplay" title="transition" />
      ) : src ? (
        <video
          src={src}
          className="h-full w-full object-cover"
          autoPlay
          muted
          playsInline
          onTimeUpdate={(e) => e.currentTarget.currentTime >= limit - FADE_MS / 1000 && finish()}
          onEnded={finish}
          onError={finish}
        />
      ) : null}
      {!fading && (
        <button onClick={finish} className="absolute bottom-6 right-6 rounded-full bg-black/50 px-5 py-2 text-sm font-semibold text-white ring-1 ring-white/30 backdrop-blur hover:bg-black/70">
          Skip ›
        </button>
      )}
    </div>
  );
}
