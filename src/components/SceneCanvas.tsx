import { useEffect, useMemo, useRef, useState, type PointerEvent as RPE } from 'react';
import type { Hotspot, HotspotAction, MediaItem, Pt, Scene, ScreenSlot } from '../lib/types';
import { cornersToPx, quadToMatrix3d } from '../lib/perspective';
import { embedUrl, useResolvedUrl } from '../lib/hooks';
import { cx } from './ui';
import { actionIcon } from '../lib/zone';

export type CanvasFit = 'cover' | 'contain' | 'auto';

interface Props {
  scene: Scene;
  media: Map<string, MediaItem>;
  fit?: CanvasFit;
  onAction?: (a: HotspotAction, label: string) => void;
  // editor
  editable?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onChange?: (s: Scene) => void;
  onCanvasClick?: (pt: Pt) => void;
  liveBadge?: boolean;
  counts?: Record<string, number>; // optional live counts per hotspot target
  /** resolve what a screen shows (booth templates fill bound panels per booth) */
  slotItem?: (slot: ScreenSlot) => MediaItem | undefined;
}

export function MediaFill({ item, fit = 'cover', muted = true, interactive = false }: { item?: MediaItem; fit?: 'cover' | 'contain'; muted?: boolean; interactive?: boolean }) {
  const url = useResolvedUrl(item?.url);
  if (!item || !url) return <div className="h-full w-full bg-black/80" />;
  const obj = fit === 'cover' ? 'object-cover' : 'object-contain';
  if (item.kind === 'video') {
    const e = embedUrl(url, { autoplay: true, muted, loop: true });
    if (e)
      return (
        <iframe
          src={e}
          className={cx('h-full w-full border-0', !interactive && 'pointer-events-none')}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          title={item.name}
        />
      );
    return <video src={url} className={cx('h-full w-full bg-black', obj)} autoPlay muted={muted} loop playsInline />;
  }
  if (item.kind === 'image') return <img src={url} className={cx('h-full w-full', obj)} alt={item.name} draggable={false} />;
  return (
    <div className="flex h-full w-full items-center justify-center bg-neutral-900 p-2 text-center text-xs text-white">
      {item.kind === 'pdf' ? '📄 ' : '🔗 '}
      {item.name}
    </div>
  );
}

function Slot({
  slot,
  W,
  H,
  item,
  editable,
  selected,
  onClick,
}: {
  slot: ScreenSlot;
  W: number;
  H: number;
  item?: MediaItem;
  editable?: boolean;
  selected?: boolean;
  onClick?: () => void;
}) {
  const px = cornersToPx(slot.corners, W, H);
  const w = Math.max(40, Math.hypot(px[1][0] - px[0][0], px[1][1] - px[0][1]));
  const h = Math.max(30, Math.hypot(px[3][0] - px[0][0], px[3][1] - px[0][1]));
  const transform = quadToMatrix3d(w, h, px);
  return (
    <div
      className={cx('absolute left-0 top-0 origin-top-left overflow-hidden', (onClick || editable) && 'cursor-pointer', selected && 'outline outline-4 outline-sky-400')}
      style={{ width: w, height: h, transform }}
      onClick={onClick}
    >
      <MediaFill item={item} fit={slot.fit} />
      {editable && !item && (
        <div className="absolute inset-0 flex items-center justify-center border-2 border-dashed border-sky-300 bg-sky-500/20 text-sm font-semibold text-white">
          {slot.label}
        </div>
      )}
    </div>
  );
}

export function SceneCanvas(p: Props) {
  const { scene, media, fit = 'auto', editable } = p;
  const wrap = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const bg = useResolvedUrl(scene.backgroundUrl);
  const [drag, setDrag] = useState<null | { kind: 'hs' | 'hsResize' | 'corner'; id: string; idx?: number }>(null);
  const [draft, setDraft] = useState<Scene | null>(null);
  const [panX, setPanX] = useState(0);
  const panRef = useRef<{ x: number; start: number } | null>(null);
  const dragged = useRef(false);
  const s = draft ?? scene;

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setBox({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const { W, H, pan } = useMemo(() => {
    const ar = 16 / 9;
    if (!box.w || !box.h) return { W: 0, H: 0, pan: false };
    const viewAr = box.w / box.h;
    // phones / portrait: fill the height and let people swipe left-right to look around
    const mode = fit === 'auto' ? (viewAr < 2.4 ? 'cover' : 'contain') : fit;
    const panMode = fit === 'auto' && !editable && viewAr < 1.25;
    if ((mode === 'cover') === viewAr > ar) return { W: box.w, H: box.w / ar, pan: false };
    return { W: box.h * ar, H: box.h, pan: panMode };
  }, [box, fit, editable]);
  const maxPan = pan ? Math.max(0, (W - box.w) / 2) : 0;
  useEffect(() => setPanX(0), [scene.id]);

  const toPct = (e: { clientX: number; clientY: number }): Pt => {
    const r = frame.current!.getBoundingClientRect();
    return {
      x: Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)),
      y: Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100)),
    };
  };

  const onMove = (e: RPE) => {
    if (!drag || !editable) return;
    const pt = toPct(e);
    const base = draft ?? scene;
    if (drag.kind === 'hs') {
      setDraft({ ...base, hotspots: base.hotspots.map((h) => (h.id === drag.id ? { ...h, x: +pt.x.toFixed(2), y: +pt.y.toFixed(2) } : h)) });
    } else if (drag.kind === 'hsResize') {
      setDraft({
        ...base,
        hotspots: base.hotspots.map((h) => {
          if (h.id !== drag.id) return h;
          const left = h.x - (h.w ?? 10) / 2;
          const top = h.y - (h.h ?? 10) / 2;
          const w = Math.max(2, pt.x - left);
          const hh = Math.max(2, pt.y - top);
          return { ...h, w: +w.toFixed(2), h: +hh.toFixed(2), x: +(left + w / 2).toFixed(2), y: +(top + hh / 2).toFixed(2) };
        }),
      });
    } else if (drag.kind === 'corner') {
      setDraft({
        ...base,
        slots: base.slots.map((sl) => {
          if (sl.id !== drag.id) return sl;
          const c = [...sl.corners] as ScreenSlot['corners'];
          c[drag.idx!] = { x: +pt.x.toFixed(2), y: +pt.y.toFixed(2) };
          return { ...sl, corners: c };
        }),
      });
    }
  };
  const endDrag = () => {
    if (drag && draft) p.onChange?.(draft);
    setDrag(null);
    setDraft(null);
  };

  const clickHotspot = (h: Hotspot) => {
    if (editable) return p.onSelect?.(h.id);
    p.onAction?.(h.action, h.label);
  };

  return (
    <div
      ref={wrap}
      className="relative h-full w-full select-none overflow-hidden bg-black"
      onPointerMove={(e) => {
        if (panRef.current && pan) {
          if (Math.abs(e.clientX - panRef.current.start) > 6) dragged.current = true;
          setPanX(Math.max(-maxPan, Math.min(maxPan, panRef.current.x + (e.clientX - panRef.current.start))));
          return;
        }
        onMove(e);
      }}
      onPointerUp={() => {
        panRef.current = null;
        endDrag();
      }}
      onPointerLeave={() => {
        panRef.current = null;
        endDrag();
      }}
      onPointerDown={(e) => {
        dragged.current = false;
        if (pan && !editable) panRef.current = { x: panX, start: e.clientX };
      }}
      onClickCapture={(e) => {
        // a swipe to look around must not click the screen/touch point under the finger
        if (dragged.current) {
          e.preventDefault();
          e.stopPropagation();
          dragged.current = false;
        }
      }}
      style={pan ? { touchAction: 'pan-y' } : undefined}
    >
      <div
        ref={frame}
        className="absolute left-1/2 top-1/2"
        style={{ width: W, height: H, transform: `translate(calc(-50% + ${panX}px),-50%)`, transition: panRef.current ? 'none' : 'transform .25s ease-out' }}
        onPointerDown={(e) => {
          if (editable && e.target === e.currentTarget) {
            p.onSelect?.(null);
            p.onCanvasClick?.(toPct(e));
          }
        }}
      >
        {bg &&
          (s.backgroundKind === 'video' ? (
            <video src={bg} className="pointer-events-none absolute inset-0 h-full w-full object-cover" autoPlay muted loop playsInline />
          ) : (
            <img src={bg} className="pointer-events-none absolute inset-0 h-full w-full object-cover" alt="" draggable={false} />
          ))}
        {W > 0 &&
          s.slots.map((sl) => (
            <Slot
              key={sl.id}
              slot={sl}
              W={W}
              H={H}
              item={p.slotItem?.(sl) ?? (sl.mediaId ? media.get(sl.mediaId) : undefined)}
              editable={editable}
              selected={editable && p.selectedId === sl.id}
              onClick={
                editable
                  ? () => p.onSelect?.(sl.id)
                  : sl.clickAction
                    ? () => p.onAction?.(sl.clickAction!, sl.label)
                    : sl.mediaId && media.get(sl.mediaId)?.kind === 'video'
                      ? () => p.onAction?.({ type: 'media', mediaId: sl.mediaId! }, sl.label)
                      : undefined
              }
            />
          ))}
        {/* editable corner handles */}
        {editable &&
          s.slots
            .filter((sl) => sl.id === p.selectedId)
            .flatMap((sl) =>
              sl.corners.map((c, i) => (
                <div
                  key={sl.id + i}
                  className="absolute z-30 h-4 w-4 -translate-x-1/2 -translate-y-1/2 cursor-move rounded-full border-2 border-white bg-sky-500 shadow"
                  style={{ left: `${c.x}%`, top: `${c.y}%` }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
                    setDrag({ kind: 'corner', id: sl.id, idx: i });
                  }}
                  title={['Top-left', 'Top-right', 'Bottom-right', 'Bottom-left'][i]}
                />
              )),
            )}
        {s.hotspots.map((h, idx) => {
          const sel = editable && p.selectedId === h.id;
          const count = p.counts?.[h.id];
          const startDrag = (e: RPE) => {
            if (!editable) return;
            e.stopPropagation();
            p.onSelect?.(h.id);
            setDrag({ kind: 'hs', id: h.id });
          };
          if (h.style === 'area' || (h.style === 'hidden' && h.w)) {
            return (
              <div
                key={h.id}
                className={cx(
                  'group absolute z-20 rounded-xl transition duration-300',
                  editable ? 'border-2 border-dashed border-amber-300 bg-amber-400/15' : 'cursor-pointer hover:bg-white/10 hover:shadow-[0_0_0_3px_rgba(255,255,255,.75),0_0_40px_rgba(255,255,255,.35)]',
                  sel && 'ring-4 ring-sky-400',
                )}
                style={{ left: `${h.x - (h.w ?? 10) / 2}%`, top: `${h.y - (h.h ?? 10) / 2}%`, width: `${h.w ?? 10}%`, height: `${h.h ?? 10}%` }}
                onPointerDown={startDrag}
                onClick={() => clickHotspot(h)}
              >
                {h.style !== 'hidden' && !editable && (
                  <span className="pointer-events-none absolute -top-11 left-1/2 -translate-x-1/2">
                    <span
                      className="glass-btn shine flex animate-pop items-center gap-2 whitespace-nowrap rounded-full py-1.5 pl-1.5 pr-3.5 text-xs font-semibold transition group-hover:-translate-y-1 group-hover:bg-brand/80 sm:text-sm"
                      style={{ animationDelay: `${idx * 90}ms` }}
                    >
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand">
                        {(() => { const I = actionIcon(h.action); return I ? <I size={12} /> : null; })()}
                      </span>
                      {h.label}
                      {count ? <span className="rounded-full bg-emerald-500/90 px-1.5 text-[10px]">{count} here</span> : null}
                    </span>
                  </span>
                )}
                {editable && <span className="pointer-events-none absolute -top-6 left-0 rounded bg-amber-400 px-1.5 text-[10px] font-semibold text-black">{h.label}</span>}
                {editable && (
                  <div
                    className="absolute -bottom-2 -right-2 h-4 w-4 cursor-se-resize rounded bg-amber-400"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      p.onSelect?.(h.id);
                      setDrag({ kind: 'hsResize', id: h.id });
                    }}
                  />
                )}
              </div>
            );
          }
          if (h.style === 'hidden' && !editable) {
            return <button key={h.id} className="absolute z-20 h-10 w-10 -translate-x-1/2 -translate-y-1/2" style={{ left: `${h.x}%`, top: `${h.y}%` }} onClick={() => clickHotspot(h)} aria-label={h.label} />;
          }
          return (
            <button
              key={h.id}
              className={cx('group absolute z-20 -translate-x-1/2 -translate-y-1/2', sel && 'rounded-full ring-4 ring-sky-400')}
              style={{ left: `${h.x}%`, top: `${h.y}%` }}
              onPointerDown={startDrag}
              onClick={() => clickHotspot(h)}
            >
              {(() => {
                const Icon = actionIcon(h.action);
                return h.style === 'pill' ? (
                  <span
                    className="glass-btn shine flex animate-pop items-center gap-2 rounded-full py-1.5 pl-1.5 pr-4 text-xs font-semibold hover:bg-brand/80 sm:text-sm"
                    style={{ animationDelay: `${idx * 90}ms` }}
                  >
                    <span className="relative flex h-7 w-7 items-center justify-center rounded-full bg-brand">
                      <span className="absolute inline-flex h-full w-full animate-pulsering rounded-full bg-brand" />
                      {Icon ? <Icon size={14} className="relative" /> : <span className="relative h-2 w-2 rounded-full bg-white" />}
                    </span>
                    {h.label}
                    {count ? <span className="rounded-full bg-white/20 px-1.5 text-[10px] font-medium">{count} here</span> : null}
                  </span>
                ) : (
                  <span className="relative flex h-11 w-11 animate-pop items-center justify-center" style={{ animationDelay: `${idx * 90}ms` }}>
                    <span className="absolute inline-flex h-full w-full animate-pulsering rounded-full bg-white/60" />
                    <span className="relative flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-brand text-white shadow-lg transition group-hover:scale-110">
                      {Icon ? <Icon size={14} /> : <span className="h-2 w-2 rounded-full bg-white" />}
                    </span>
                    <span className="pointer-events-none absolute top-12 whitespace-nowrap rounded-full bg-black/75 px-3 py-1 text-xs font-medium text-white opacity-0 backdrop-blur transition group-hover:opacity-100">
                      {h.label}
                    </span>
                  </span>
                );
              })()}
            </button>
          );
        })}
        {editable && s.hotspots.length + s.slots.length === 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-6 text-center text-sm text-white/80">Use “Add touch point” or “Add screen” above.</div>
        )}
      </div>
      {pan && maxPan > 20 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-24 z-10 flex justify-center">
          <span className="animate-pulse rounded-full bg-black/60 px-3 py-1 text-xs text-white/90 backdrop-blur">← Swipe to look around →</span>
        </div>
      )}
    </div>
  );
}
