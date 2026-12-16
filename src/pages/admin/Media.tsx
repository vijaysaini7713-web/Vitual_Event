import { RefreshCw, Trash2, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { backend } from '../../lib/backend';
import { useCollection } from '../../lib/hooks';
import type { MediaItem } from '../../lib/types';
import { nowIso } from '../../lib/util';
import { kindFromFile, MediaThumb, uploadToLibrary } from '../../components/MediaPicker';
import { MediaViewer } from '../../components/MediaViewer';
import { Badge, Button, cx, Empty, inputCls, Modal, toast } from '../../components/ui';
import { PageHeader } from './AdminApp';

export default function MediaPage() {
  const [media] = useCollection('media');
  const [scenes] = useCollection('scenes');
  const [booths] = useCollection('booths');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<MediaItem | null>(null);
  const [view, setView] = useState<MediaItem | null>(null);
  const up = useRef<HTMLInputElement>(null);
  const rep = useRef<HTMLInputElement>(null);

  const usage = useMemo(() => {
    const u = new Map<string, string[]>();
    const add = (id: string | undefined, where: string) => id && u.set(id, [...(u.get(id) ?? []), where]);
    scenes.forEach((s) => {
      s.slots.forEach((sl) => add(sl.mediaId, `${s.name} → ${sl.label}`));
      s.hotspots.forEach((h) => h.action.type === 'media' && add(h.action.mediaId, `${s.name} → ${h.label}`));
      media.forEach((m) => (m.url === s.backgroundUrl || m.url === s.entryVideoUrl) && add(m.id, `${s.name} background`));
    });
    booths.forEach((b) => [...b.brochureIds, ...b.videoIds].forEach((id) => add(id, `Booth: ${b.name}`)));
    return u;
  }, [scenes, booths, media]);

  const list = media
    .filter((m) => (!kind || m.kind === kind) && (m.name + ' ' + m.tags.join(' ')).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt));

  const replaceFile = async (file: File) => {
    if (!edit) return;
    setBusy(true);
    try {
      const url = await backend.upload(file);
      const oldUrl = edit.url;
      const next = { ...edit, url, kind: kindFromFile(file), updatedAt: nowIso() };
      await backend.put('media', next);
      // scenes reference backgrounds by url – update them too
      for (const s of scenes) {
        if (s.backgroundUrl === oldUrl || s.entryVideoUrl === oldUrl)
          await backend.put('scenes', { ...s, backgroundUrl: s.backgroundUrl === oldUrl ? url : s.backgroundUrl, entryVideoUrl: s.entryVideoUrl === oldUrl ? url : s.entryVideoUrl });
      }
      setEdit(next);
      toast('File replaced everywhere it is used', 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Media library" sub="Images, videos and PDFs used across the venue. Replace a file once and every screen, booth and scene using it updates.">
        <Button disabled={busy} onClick={() => up.current?.click()}>
          <Upload size={16} /> {busy ? 'Uploading…' : 'Upload files'}
        </Button>
        <input
          ref={up}
          type="file"
          multiple
          hidden
          accept="image/*,video/*,application/pdf"
          onChange={async (e) => {
            if (!e.target.files) return;
            setBusy(true);
            const items = await uploadToLibrary(e.target.files);
            setBusy(false);
            toast(`${items.length} file(s) uploaded`, 'success');
            e.target.value = '';
          }}
        />
      </PageHeader>
      <div className="space-y-4 p-6">
        <div className="flex flex-wrap gap-2">
          <input className={cx(inputCls, 'max-w-xs')} placeholder="Search name or tag…" value={q} onChange={(e) => setQ(e.target.value)} />
          {['', 'image', 'video', 'pdf', 'link'].map((k) => (
            <Button key={k} size="sm" variant={kind === k ? 'primary' : 'outline'} onClick={() => setKind(k)}>
              {k || 'All'}
            </Button>
          ))}
        </div>
        {!list.length ? <Empty>No media yet – upload your renders, videos and brochures.</Empty> : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {list.map((m) => (
              <button key={m.id} onClick={() => setEdit(m)} className="overflow-hidden rounded-xl border bg-white text-left hover:shadow-lg">
                <MediaThumb item={m} className="aspect-video w-full" />
                <div className="p-2">
                  <div className="truncate text-sm font-medium">{m.name}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <Badge color="blue">{m.kind}</Badge>
                    {(usage.get(m.id)?.length ?? 0) > 0 && <Badge color="green">used {usage.get(m.id)!.length}×</Badge>}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title="Media details">
        {edit && (
          <div className="space-y-3 p-5">
            <button onClick={() => setView(edit)} className="block w-full overflow-hidden rounded-lg">
              <MediaThumb item={edit} className="aspect-video w-full" />
            </button>
            <input className={inputCls} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            <input
              className={inputCls}
              placeholder="Tags, comma separated (e.g. brochure, lobby)"
              value={edit.tags.join(', ')}
              onChange={(e) => setEdit({ ...edit, tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })}
            />
            {!edit.url.startsWith('idb:') && !edit.url.startsWith('data:') && <input className={inputCls} value={edit.url} onChange={(e) => setEdit({ ...edit, url: e.target.value })} />}
            <div className="rounded-lg bg-neutral-50 p-3 text-xs text-neutral-600">
              <b>Used in:</b> {usage.get(edit.id)?.join(' · ') || 'not used yet'}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={async () => { await backend.put('media', { ...edit, updatedAt: nowIso() }); toast('Saved', 'success'); setEdit(null); }}>Save</Button>
              <Button variant="outline" disabled={busy} onClick={() => rep.current?.click()}>
                <RefreshCw size={15} /> Replace file
              </Button>
              <input ref={rep} type="file" hidden accept="image/*,video/*,application/pdf" onChange={(e) => e.target.files?.[0] && replaceFile(e.target.files[0])} />
              <div className="flex-1" />
              <Button
                variant="danger"
                onClick={async () => {
                  if (usage.get(edit.id)?.length && !confirm('This file is in use. Delete anyway?')) return;
                  await backend.remove('media', edit.id);
                  setEdit(null);
                }}
              >
                <Trash2 size={15} />
              </Button>
            </div>
          </div>
        )}
      </Modal>
      <MediaViewer item={view} onClose={() => setView(null)} />
    </div>
  );
}
