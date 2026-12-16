import { Download, ExternalLink } from 'lucide-react';
import type { MediaItem } from '../lib/types';
import { embedUrl, useResolvedUrl } from '../lib/hooks';
import { Modal } from './ui';
import { SaveButton } from '../pages/attendee/Hub';

export function MediaViewer({ item, onClose }: { item: MediaItem | null; onClose: () => void }) {
  const url = useResolvedUrl(item?.url);
  if (!item) return null;
  const e = item.kind === 'video' ? embedUrl(url, { autoplay: true }) : null;
  return (
    <Modal open onClose={onClose} title={item.name} wide="xl" dark>
      <div className="flex h-[78vh] flex-col bg-black">
        <div className="min-h-0 flex-1">
          {item.kind === 'image' && <img src={url} alt={item.name} className="h-full w-full object-contain" />}
          {item.kind === 'video' &&
            (e ? (
              <iframe src={e} className="h-full w-full" allow="autoplay; fullscreen; encrypted-media" title={item.name} />
            ) : (
              <video src={url} className="h-full w-full" controls autoPlay playsInline />
            ))}
          {item.kind === 'pdf' && <iframe src={url} className="h-full w-full bg-white" title={item.name} />}
          {(item.kind === 'link' || item.kind === 'other') && (
            <div className="flex h-full items-center justify-center">
              <a href={url} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 font-medium text-black">
                <ExternalLink size={16} /> Open {item.name}
              </a>
            </div>
          )}
        </div>
        {(
          <div className="flex justify-end gap-2 border-t border-white/10 p-2">
            <SaveButton mediaId={item.id} dark />
            {(item.kind === 'pdf' || item.kind === 'image') && <a href={url} download={item.name} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-sm text-white hover:bg-white/20">
              <Download size={15} /> Download
            </a>}
          </div>
        )}
      </div>
    </Modal>
  );
}
