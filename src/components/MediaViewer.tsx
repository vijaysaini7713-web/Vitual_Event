import { ChevronLeft, ChevronRight, Download, ExternalLink, FileText } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { MediaItem } from '../lib/types';
import { embedUrl, useResolvedUrl } from '../lib/hooks';
import { isMobile } from '../lib/util';
import { Modal } from './ui';
import { SaveButton } from '../pages/attendee/Hub';

/**
 * Full-screen viewer for images, videos and PDFs. Always opens above every other panel.
 * Pass `items` to browse a list (booth brochures, library, briefcase) with ← → keys.
 */
export function MediaViewer({ item, items, onClose }: { item: MediaItem | null; items?: MediaItem[]; onClose: () => void }) {
  const list = items?.length ? items : item ? [item] : [];
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    setIdx(Math.max(0, list.findIndex((m) => m.id === item?.id)));
  }, [item?.id]);
  const cur = item ? list[idx] ?? item : null;
  const url = useResolvedUrl(cur?.url);
  const many = list.length > 1;
  const go = (d: number) => setIdx((i) => (i + d + list.length) % list.length);

  useEffect(() => {
    if (!item || !many) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [item, many, list.length]);

  if (!cur) return null;
  const e = cur.kind === 'video' ? embedUrl(url, { autoplay: true }) : null;
  const mobilePdf = cur.kind === 'pdf' && isMobile();

  return (
    <Modal
      open
      onClose={onClose}
      wide="xl"
      dark
      z="z-[80]"
      title={
        <span className="flex items-center gap-2">
          <span className="truncate">{cur.name}</span>
          {many && <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-normal text-white/70">{idx + 1} / {list.length}</span>}
        </span>
      }
    >
      <div className="flex h-[78vh] flex-col bg-black">
        <div className="relative min-h-0 flex-1">
          {cur.kind === 'image' && <img key={cur.id} src={url} alt={cur.name} className="h-full w-full animate-fadeup object-contain" />}
          {cur.kind === 'video' &&
            (e ? (
              <iframe key={cur.id} src={e} className="h-full w-full" allow="autoplay; fullscreen; encrypted-media" title={cur.name} />
            ) : (
              <video key={cur.id} src={url} className="h-full w-full" controls autoPlay playsInline />
            ))}
          {cur.kind === 'pdf' && !mobilePdf && <iframe key={cur.id} src={url} className="h-full w-full bg-white" title={cur.name} />}
          {(mobilePdf || cur.kind === 'link' || cur.kind === 'other') && (
            <div className="flex h-full flex-col items-center justify-center gap-4 text-white">
              <FileText size={56} className="text-white/40" />
              <div className="max-w-xs text-center text-sm text-white/70">{cur.name}</div>
              <a href={url} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 font-medium text-black">
                <ExternalLink size={16} /> Open {cur.kind === 'pdf' ? 'PDF' : 'link'}
              </a>
            </div>
          )}
          {many && (
            <>
              <button onClick={() => go(-1)} className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2.5 text-white shadow-lg ring-1 ring-white/20 hover:bg-black/80" aria-label="Previous">
                <ChevronLeft size={22} />
              </button>
              <button onClick={() => go(1)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2.5 text-white shadow-lg ring-1 ring-white/20 hover:bg-black/80" aria-label="Next">
                <ChevronRight size={22} />
              </button>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/10 p-2">
          {many && (
            <div className="mr-auto flex gap-1.5 overflow-x-auto scrollbar-none">
              {list.map((m, i) => (
                <button key={m.id} onClick={() => setIdx(i)} className={`h-1.5 w-6 rounded-full ${i === idx ? 'bg-white' : 'bg-white/25'}`} aria-label={m.name} />
              ))}
            </div>
          )}
          <SaveButton mediaId={cur.id} dark />
          <a href={url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-sm text-white hover:bg-white/20">
            <ExternalLink size={15} /> New tab
          </a>
          {(cur.kind === 'pdf' || cur.kind === 'image') && (
            <a href={url} download={cur.name} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-sm text-white hover:bg-white/20">
              <Download size={15} /> Download
            </a>
          )}
        </div>
      </div>
    </Modal>
  );
}
