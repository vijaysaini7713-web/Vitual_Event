import { FileText, Link2, PlayCircle, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { backend } from '../lib/backend';
import { useCollection, useResolvedUrl } from '../lib/hooks';
import type { MediaItem, MediaKind } from '../lib/types';
import { nowIso, uid } from '../lib/util';
import { Button, cx, Empty, inputCls, Modal, toast } from './ui';

export function kindFromFile(f: File): MediaKind {
  if (f.type.startsWith('image/')) return 'image';
  if (f.type.startsWith('video/')) return 'video';
  if (f.type === 'application/pdf') return 'pdf';
  if (f.type.startsWith('audio/')) return 'other';
  return 'other';
}

export async function uploadToLibrary(files: FileList | File[], tags: string[] = []) {
  const out: MediaItem[] = [];
  for (const f of Array.from(files)) {
    if (f.size > 500 * 1024 * 1024) {
      toast(`${f.name} is larger than 500 MB`, 'error');
      continue;
    }
    try {
      const url = await backend.upload(f);
      const item: MediaItem = { id: uid('m_'), name: f.name.replace(/\.[^.]+$/, ''), kind: kindFromFile(f), url, tags, createdAt: nowIso() };
      await backend.put('media', item);
      out.push(item);
    } catch (e) {
      toast(`Upload failed: ${(e as Error).message}`, 'error');
    }
  }
  return out;
}

export function MediaThumb({ item, className }: { item?: MediaItem; className?: string }) {
  const url = useResolvedUrl(item?.url);
  return (
    <div className={cx('relative flex items-center justify-center overflow-hidden bg-neutral-200 text-neutral-500', className)}>
      {!item ? <span className="text-xs">None</span> : item.kind === 'image' ? (
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : item.kind === 'video' && !/youtu|vimeo/.test(url) ? (
        <>
          <video src={url} className="h-full w-full object-cover" muted preload="metadata" />
          <PlayCircle className="absolute text-white drop-shadow" size={26} />
        </>
      ) : item.kind === 'video' ? (
        <PlayCircle size={26} />
      ) : item.kind === 'pdf' ? (
        <FileText size={26} />
      ) : (
        <Link2 size={26} />
      )}
    </div>
  );
}

export function MediaPicker({
  value,
  onChange,
  kinds,
  label = 'Choose',
  allowNone = true,
  fallbackUrl,
}: {
  value?: string; // media id
  onChange: (item: MediaItem | null) => void;
  /** shown when the value is a raw URL that is not in the library */
  fallbackUrl?: string;
  kinds?: MediaKind[];
  label?: string;
  allowNone?: boolean;
}) {
  const [media] = useCollection('media');
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const current = media.find((m) => m.id === value);
  const list = media.filter((m) => (!kinds || kinds.includes(m.kind)) && m.name.toLowerCase().includes(q.toLowerCase()));

  const addUrl = async () => {
    if (!url.trim()) return;
    const isVid = /youtu|vimeo|\.mp4|\.webm|\.m3u8/i.test(url);
    const item: MediaItem = { id: uid('m_'), name: url.replace(/^https?:\/\//, '').slice(0, 50), kind: /\.pdf/i.test(url) ? 'pdf' : isVid ? 'video' : /\.(png|jpe?g|webp|gif|svg)/i.test(url) ? 'image' : 'link', url: url.trim(), tags: [], createdAt: nowIso() };
    await backend.put('media', item);
    onChange(item);
    setUrl('');
    setOpen(false);
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-2 rounded-lg border border-neutral-300 bg-white p-1.5 text-left text-sm hover:border-brand">
        <MediaThumb item={current ?? (fallbackUrl ? { id: 'x', name: 'current', kind: 'image', url: fallbackUrl, tags: [], createdAt: '' } : undefined)} className="h-10 w-16 shrink-0 rounded" />
        <span className="min-w-0 flex-1 truncate">{current ? current.name : fallbackUrl ? <span className="text-neutral-500">Current file (click to change)</span> : <span className="text-neutral-400">{label}</span>}</span>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Media library" wide>
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap gap-2">
            <input className={cx(inputCls, 'flex-1')} placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
            <Button variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}>
              <Upload size={15} /> {busy ? 'Uploading…' : 'Upload'}
            </Button>
            <input
              ref={fileRef}
              type="file"
              hidden
              accept={kinds?.map((k) => (k === 'image' ? 'image/*' : k === 'video' ? 'video/*' : k === 'pdf' ? 'application/pdf' : 'audio/*,*/*')).join(',')}
              onChange={async (e) => {
                if (!e.target.files?.length) return;
                setBusy(true);
                const [item] = await uploadToLibrary(e.target.files);
                setBusy(false);
                if (item) {
                  onChange(item);
                  setOpen(false);
                }
              }}
            />
          </div>
          <div className="flex gap-2">
            <input className={cx(inputCls, 'flex-1')} placeholder="…or paste a URL (YouTube, Vimeo, MP4, image, PDF)" value={url} onChange={(e) => setUrl(e.target.value)} />
            <Button variant="outline" onClick={addUrl}>Add URL</Button>
          </div>
          {!list.length ? <Empty>No matching media.</Empty> : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {allowNone && (
                <button onClick={() => { onChange(null); setOpen(false); }} className="flex aspect-video items-center justify-center rounded-lg border-2 border-dashed text-sm text-neutral-400 hover:border-brand">
                  None
                </button>
              )}
              {list.map((m) => (
                <button key={m.id} onClick={() => { onChange(m); setOpen(false); }} className={cx('overflow-hidden rounded-lg border text-left hover:shadow', m.id === value && 'ring-2 ring-brand')}>
                  <MediaThumb item={m} className="aspect-video w-full" />
                  <div className="truncate px-2 py-1 text-xs">{m.name}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
