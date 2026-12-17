import { useEffect, useRef, useState } from 'react';
import { ImageUp, Wand2, X } from 'lucide-react';
import { NAV_ICONS, zoneIcon } from '../lib/zone';
import { useResolvedUrl } from '../lib/hooks';
import { backend } from '../lib/backend';
import type { Scene } from '../lib/types';
import { cx, toast } from './ui';

type IconScene = Pick<Scene, 'id' | 'name' | 'navIcon' | 'navIconUrl'>;

/** A zone's menu icon: the organiser's uploaded picture, a chosen icon, or one picked from the name. */
export function NavIcon({ scene, size = 17, className }: { scene: IconScene; size?: number; className?: string }) {
  const url = useResolvedUrl(scene.navIconUrl);
  if (scene.navIconUrl && url) return <img src={url} alt="" style={{ width: size, height: size }} className={cx('shrink-0 object-contain', className)} />;
  const Icon = zoneIcon(scene);
  return <Icon size={size} className={className} />;
}

/** Small icon button that opens a picker: built-in icons, automatic, or upload your own. */
export function NavIconPicker({ scene, onChange, className }: { scene: IconScene; onChange: (p: { navIcon?: string; navIconUrl?: string }) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const pick = (p: { navIcon?: string; navIconUrl?: string }) => {
    onChange(p);
    setOpen(false);
  };

  return (
    <div ref={box} className={cx('relative', className)}>
      <button
        type="button"
        title="Change icon"
        onClick={() => setOpen(!open)}
        className={cx('flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-900 text-white ring-offset-1 hover:ring-2 hover:ring-brand', open && 'ring-2 ring-brand')}
      >
        <NavIcon scene={scene} size={16} />
      </button>
      {open && (
        <div className="absolute left-0 top-10 z-50 w-64 rounded-xl border bg-white p-2 shadow-xl">
          <div className="grid grid-cols-6 gap-1">
            <button type="button" title="Automatic (from the name)" onClick={() => pick({})} className={cx('flex h-9 items-center justify-center rounded-lg hover:bg-neutral-100', !scene.navIcon && !scene.navIconUrl && 'bg-brand/10 text-brand')}>
              <Wand2 size={16} />
            </button>
            {Object.entries(NAV_ICONS).map(([k, v]) => (
              <button key={k} type="button" title={v.label} onClick={() => pick({ navIcon: k })} className={cx('flex h-9 items-center justify-center rounded-lg hover:bg-neutral-100', scene.navIcon === k && !scene.navIconUrl && 'bg-brand/10 text-brand')}>
                <v.icon size={16} />
              </button>
            ))}
          </div>
          <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed px-2 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50">
            <ImageUp size={14} /> {busy ? 'Uploading…' : 'Upload your own icon'}
            <input
              type="file"
              accept="image/png,image/svg+xml,image/webp,image/jpeg,image/gif"
              className="hidden"
              disabled={busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                if (file.size > 1024 * 1024) return toast('Please use an icon under 1 MB (a small PNG or SVG works best).', 'error');
                setBusy(true);
                try {
                  const url = await backend.upload(file);
                  pick({ navIcon: scene.navIcon, navIconUrl: url });
                } catch (err) {
                  toast(`Upload failed: ${(err as Error).message}`, 'error');
                } finally {
                  setBusy(false);
                }
              }}
            />
          </label>
          {scene.navIconUrl && (
            <button type="button" onClick={() => pick({ navIcon: scene.navIcon })} className="mt-1 flex w-full items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs text-red-600 hover:bg-red-50">
              <X size={12} /> Remove uploaded icon
            </button>
          )}
          <p className="mt-1 px-1 text-[11px] leading-snug text-neutral-400">Tip: a square PNG or SVG with a transparent background, light colour, about 64×64 px.</p>
        </div>
      )}
    </div>
  );
}
