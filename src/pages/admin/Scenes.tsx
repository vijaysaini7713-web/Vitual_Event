import { orderedBooths, placeBooths } from '../../lib/hall';
import { boothColor, boothPanelItem } from '../../lib/boothArt';
import { ArrowDown, ArrowLeft, ArrowUp, Copy, Eye, Film, ImageUp, MonitorPlay, MousePointerClick, Pencil, Plus, Save, Square, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { backend } from '../../lib/backend';
import { useCollection, useMediaMap, useResolvedUrl } from '../../lib/hooks';
import type { Booth, Hotspot, HotspotAction, Pt, Scene, ScreenSlot } from '../../lib/types';
import { nowIso, uid } from '../../lib/util';
import { SceneCanvas } from '../../components/SceneCanvas';
import { MediaPicker } from '../../components/MediaPicker';
import { Badge, Button, cx, Field, inputCls, toast } from '../../components/ui';
import { Card, PageHeader } from './AdminApp';
import { NavIcon, NavIconPicker } from '../../components/NavIcon';
import { clampSeconds } from '../../components/TransitionVideo';

function SceneThumb({ scene }: { scene: Scene }) {
  const url = useResolvedUrl(scene.backgroundUrl);
  return scene.backgroundKind === 'video' ? (
    <video src={url} className="aspect-video w-full object-cover" muted />
  ) : (
    <img src={url} alt="" className="aspect-video w-full object-cover" />
  );
}

export default function ScenesPage() {
  const [scenes] = useCollection('scenes');
  const nav = useNavigate();
  const sorted = [...scenes].sort((a, b) => a.navOrder - b.navOrder);

  const create = async () => {
    const s: Scene = { id: uid('scene_'), name: 'New scene', inNav: false, navOrder: scenes.length + 1, backgroundKind: 'image', backgroundUrl: '', hotspots: [], slots: [], updatedAt: nowIso() };
    await backend.put('scenes', s);
    nav(`/admin/scenes/${s.id}`);
  };
  const duplicate = async (s: Scene) => {
    const c = { ...structuredClone(s), id: uid('scene_'), name: `${s.name} (copy)`, inNav: false };
    await backend.put('scenes', c);
    toast('Scene duplicated', 'success');
  };
  const remove = async (s: Scene) => {
    if (confirm(`Delete scene "${s.name}"? Touch points that link to it will stop working.`)) await backend.remove('scenes', s.id);
  };

  return (
    <div>
      <PageHeader title="Scenes & touch points" sub="Each zone of the venue is a scene: a rendered image or looping video with clickable touch points and screens you can change any time.">
        <Button onClick={create}>
          <Plus size={16} /> New scene
        </Button>
      </PageHeader>
      <BottomMenuEditor scenes={scenes} onNewZone={create} />
      <div className="grid gap-4 p-6 sm:grid-cols-2 xl:grid-cols-3">
        {sorted.map((s) => (
          <Card key={s.id} className="overflow-hidden">
            <button className="block w-full" onClick={() => nav(`/admin/scenes/${s.id}`)}>
              {s.backgroundUrl ? <SceneThumb scene={s} /> : <div className="flex aspect-video items-center justify-center bg-neutral-200 text-sm text-neutral-500">No background yet</div>}
            </button>
            <div className="flex items-center gap-2 p-3">
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{s.name}</div>
                <div className="mt-0.5 flex flex-wrap gap-1">
                  {s.inNav ? <Badge color="green">in menu #{s.navOrder}</Badge> : <Badge>hidden from menu</Badge>}
                  <Badge color="blue">{s.hotspots.length} touch points</Badge>
                  <Badge color="purple">{s.slots.length} screens</Badge>
                </div>
              </div>
              <button title="Preview" onClick={() => window.open(`/event/${s.id}`, '_blank')} className="rounded p-1.5 hover:bg-neutral-100"><Eye size={16} /></button>
              <button title="Duplicate" onClick={() => duplicate(s)} className="rounded p-1.5 hover:bg-neutral-100"><Copy size={16} /></button>
              <button title="Delete" onClick={() => remove(s)} className="rounded p-1.5 text-red-600 hover:bg-red-50"><Trash2 size={16} /></button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

// ---------------- Bottom menu (the zone dock visitors see) ----------------
function BottomMenuEditor({ scenes, onNewZone }: { scenes: Scene[]; onNewZone: () => void }) {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const inMenu = scenes.filter((s) => s.inNav).sort((a, b) => a.navOrder - b.navOrder);
  const hidden = scenes.filter((s) => !s.inNav).sort((a, b) => a.name.localeCompare(b.name));
  const [labels, setLabels] = useState<Record<string, string>>({});

  // keep 1..n order whenever the menu changes
  const saveOrder = async (list: Scene[]) => {
    await Promise.all(list.map((s, i) => (s.navOrder !== i + 1 || !s.inNav ? backend.put('scenes', { ...s, inNav: true, navOrder: i + 1, updatedAt: nowIso() }) : null)));
  };
  const move = (i: number, d: -1 | 1) => {
    const list = [...inMenu];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    void saveOrder(list);
  };
  const removeFromMenu = async (s: Scene) => {
    await backend.put('scenes', { ...s, inNav: false, updatedAt: nowIso() });
    await saveOrder(inMenu.filter((x) => x.id !== s.id));
    toast(`"${s.navLabel || s.name}" removed from the menu (the scene itself is kept)`, 'success');
  };
  const addToMenu = async (id: string) => {
    const s = scenes.find((x) => x.id === id);
    if (!s) return;
    await saveOrder([...inMenu, s]);
    toast(`"${s.name}" added to the menu`, 'success');
  };
  const saveLabel = async (s: Scene) => {
    const v = labels[s.id];
    if (v === undefined) return;
    const label = v.trim();
    await backend.put('scenes', { ...s, navLabel: label && label !== s.name ? label : undefined, updatedAt: nowIso() });
    setLabels(({ [s.id]: _, ...rest }) => rest);
  };
  const setIcon = (s: Scene, p: { navIcon?: string; navIconUrl?: string }) => backend.put('scenes', { ...s, navIcon: p.navIcon, navIconUrl: p.navIconUrl, updatedAt: nowIso() });

  return (
    <div className="px-6 pt-4">
      <Card className="p-3">
        {/* collapsed: one line with the menu as it looks */}
        <div className="flex items-center gap-2">
          <span className="shrink-0 text-sm font-semibold">Bottom menu</span>
          <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto scrollbar-none">
            {inMenu.map((s) => (
              <span key={s.id} className="flex shrink-0 items-center gap-1 rounded-md bg-neutral-100 px-1.5 py-0.5 text-[11px] text-neutral-700">
                <NavIcon scene={s} size={12} /> {s.navLabel || s.name}
              </span>
            ))}
            {!inMenu.length && <span className="text-xs text-neutral-400">empty</span>}
          </div>
          <Button size="sm" variant={open ? 'primary' : 'outline'} onClick={() => setOpen(!open)}>
            <Pencil size={13} /> {open ? 'Done' : 'Edit'}
          </Button>
        </div>

        {open && (
          <>
            <div className="mt-2 divide-y rounded-lg border">
              {inMenu.map((s, i) => (
                <div key={s.id} className="flex items-center gap-1.5 px-2 py-1">
                  <NavIconPicker scene={s} onChange={(p) => setIcon(s, p)} />
                  <input
                    className="h-8 min-w-0 flex-1 rounded-md border border-transparent px-2 text-sm hover:border-neutral-200 focus:border-brand focus:outline-none"
                    value={labels[s.id] ?? s.navLabel ?? s.name}
                    onChange={(e) => setLabels({ ...labels, [s.id]: e.target.value })}
                    onBlur={() => saveLabel(s)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                    title="Menu label (click to rename)"
                  />
                  {s.entryVideoUrl && s.entryVideoOn !== false && <Film size={13} className="shrink-0 text-violet-500" aria-label="has entry video" />}
                  <button title="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1 hover:bg-neutral-100 disabled:opacity-25"><ArrowUp size={14} /></button>
                  <button title="Move down" disabled={i === inMenu.length - 1} onClick={() => move(i, 1)} className="rounded p-1 hover:bg-neutral-100 disabled:opacity-25"><ArrowDown size={14} /></button>
                  <button title="Edit scene" onClick={() => nav(`/admin/scenes/${s.id}`)} className="rounded p-1 hover:bg-neutral-100"><Pencil size={14} /></button>
                  <button title="Remove from menu" onClick={() => removeFromMenu(s)} className="rounded p-1 text-red-600 hover:bg-red-50"><X size={14} /></button>
                </div>
              ))}
              {!inMenu.length && <div className="p-3 text-center text-xs text-neutral-500">The menu is empty. Add a scene below.</div>}
            </div>
            <div className="mt-2 flex gap-2">
              <select className={cx(inputCls, 'h-8 min-w-0 flex-1 py-0 text-xs')} value="" onChange={(e) => e.target.value && addToMenu(e.target.value)} disabled={!hidden.length}>
                <option value="">{hidden.length ? '+ Add a scene to the menu…' : 'All scenes are in the menu'}</option>
                {hidden.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <Button size="sm" variant="outline" onClick={onNewZone}><Plus size={13} /> New zone</Button>
            </div>
            <p className="mt-1.5 text-[11px] text-neutral-400">Click the icon to pick one or upload your own. Click a name to rename. Changes go live straight away.</p>
          </>
        )}
      </Card>
    </div>
  );
}

// ---------------- Video that plays before a click opens its target ----------------
function VideoFirstEditor({ url, on, seconds, onChange, title, hint }: { url?: string; on: boolean; seconds?: number; title: string; hint: string; onChange: (v: { url?: string; on: boolean; seconds: number }) => void }) {
  const [media] = useCollection('media');
  const current = media.find((m) => m.url === url);
  const secs = clampSeconds(seconds);
  return (
    <div className="rounded-xl border border-violet-200 bg-violet-50 p-3">
      <div className="flex items-center gap-2">
        <Film size={15} className="text-violet-700" />
        <div className="flex-1 text-sm font-semibold text-violet-900">{title}</div>
        <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-violet-900">
          <input type="checkbox" checked={on && !!url} disabled={!url} onChange={(e) => onChange({ url, on: e.target.checked, seconds: secs })} />
          {on && url ? 'On' : 'Off'}
        </label>
      </div>
      <p className="mt-1 text-xs text-violet-900/70">{hint}</p>
      <div className="mt-2">
        <MediaPicker value={current?.id} fallbackUrl={current ? undefined : url} kinds={['video']} onChange={(m) => onChange({ url: m?.url, on: !!m, seconds: secs })} />
      </div>
      {url && (
        <div className="mt-2">
          <div className="flex justify-between text-xs text-violet-900/80">
            <span>Play for</span>
            <b>{secs} seconds, then fade out</b>
          </div>
          <input type="range" min={3} max={15} value={secs} className="w-full accent-violet-600" onChange={(e) => onChange({ url, on, seconds: Number(e.target.value) })} />
        </div>
      )}
    </div>
  );
}

// ---------------- Action editor (what happens on click) ----------------
export function ActionEditor({ value, onChange }: { value: HotspotAction; onChange: (a: HotspotAction) => void }) {
  const [scenes] = useCollection('scenes');
  const [booths] = useCollection('booths');
  const [sessions] = useCollection('sessions');
  const types: { id: HotspotAction['type']; label: string }[] = [
    { id: 'scene', label: 'Go to another scene' },
    { id: 'booth', label: 'Open a booth' },
    { id: 'media', label: 'Open image / video / PDF' },
    { id: 'stage', label: 'Join live session (stage)' },
    { id: 'library', label: 'Open resource library' },
    { id: 'chat', label: 'Open chat' },
    { id: 'link', label: 'Open external link' },
    { id: 'leaderboard', label: 'Show leaderboard' },
    { id: 'tables', label: 'Networking tables (lounge)' },
    { id: 'boothTab', label: 'Booth template: open a booth section' },
    { id: 'hub', label: 'Open a hub panel (agenda, attendees, quiz…)' },
    { id: 'none', label: 'Nothing (decoration)' },
  ];
  const setType = (t: HotspotAction['type']) => {
    const defaults: Record<string, HotspotAction> = {
      scene: { type: 'scene', sceneId: scenes[0]?.id ?? '' },
      booth: { type: 'booth', boothId: booths[0]?.id ?? '' },
      media: { type: 'media', mediaId: '' },
      stage: { type: 'stage' },
      library: { type: 'library', tag: 'brochure', title: 'Company Brochures' },
      chat: { type: 'chat', room: 'lounge' },
      link: { type: 'link', url: 'https://' },
      leaderboard: { type: 'leaderboard' },
      tables: { type: 'tables' },
      boothTab: { type: 'boothTab', tab: 'about' },
      hub: { type: 'hub', section: 'agenda' },
      none: { type: 'none' },
    };
    onChange(defaults[t]);
  };
  return (
    <div className="space-y-2">
      <select className={inputCls} value={value.type} onChange={(e) => setType(e.target.value as HotspotAction['type'])}>
        {types.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
      {value.type === 'scene' && (
        <select className={inputCls} value={value.sceneId} onChange={(e) => onChange({ type: 'scene', sceneId: e.target.value })}>
          {scenes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      )}
      {value.type === 'booth' && (
        <select className={inputCls} value={value.boothId} onChange={(e) => onChange({ type: 'booth', boothId: e.target.value })}>
          {booths.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      )}
      {value.type === 'media' && <MediaPicker value={value.mediaId} allowNone={false} onChange={(m) => m && onChange({ type: 'media', mediaId: m.id })} />}
      {value.type === 'stage' && (
        <select className={inputCls} value={value.sessionId ?? ''} onChange={(e) => onChange({ type: 'stage', sessionId: e.target.value || undefined })}>
          <option value="">Whichever session is live</option>
          {sessions.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select>
      )}
      {value.type === 'library' && (
        <div className="grid grid-cols-2 gap-2">
          <input className={inputCls} placeholder="Title" value={value.title ?? ''} onChange={(e) => onChange({ ...value, title: e.target.value })} />
          <select className={inputCls} value={value.tag ?? ''} onChange={(e) => onChange({ ...value, tag: e.target.value || undefined })}>
            <option value="brochure">All brochures (PDF)</option>
            <option value="video">All videos</option>
            <option value="">Everything</option>
          </select>
        </div>
      )}
      {value.type === 'chat' && (
        <select className={inputCls} value={value.room} onChange={(e) => onChange({ type: 'chat', room: e.target.value as 'lounge' | 'helpdesk' })}>
          <option value="lounge">Networking lounge (group chat)</option>
          <option value="helpdesk">Help desk (private with organisers)</option>
        </select>
      )}
      {value.type === 'boothTab' && (
        <select className={inputCls} value={value.tab} onChange={(e) => onChange({ type: 'boothTab', tab: e.target.value as never })}>
          {[['about', 'About'], ['videos', 'Videos'], ['brochures', 'Brochures'], ['products', 'Products'], ['lead', 'Purchase enquiry'], ['chat', 'Chat with rep'], ['meet', 'Book meeting']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      )}
      {value.type === 'hub' && (
        <select className={inputCls} value={value.section} onChange={(e) => onChange({ type: 'hub', section: e.target.value as never })}>
          {['agenda', 'speakers', 'people', 'exhibitors', 'briefcase', 'meetings', 'quiz', 'posters', 'help', 'profile'].map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
      )}
      {value.type === 'link' && <input className={inputCls} value={value.url} onChange={(e) => onChange({ type: 'link', url: e.target.value })} />}
    </div>
  );
}

// ---------------- Scene editor ----------------
type AddMode = null | 'pill' | 'pulse' | 'area' | 'slot';

export function SceneEditorPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const [scenes] = useCollection('scenes');
  const [media] = useCollection('media');
  const mediaMap = useMediaMap();
  const original = scenes.find((s) => s.id === id);
  const [scene, setScene] = useState<Scene | null>(null);
  const [dirty, setDirty] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [addMode, setAddMode] = useState<AddMode>(null);

  useEffect(() => {
    if (original && (!scene || !dirty)) setScene(original);
  }, [original]);

  const bgMedia = useMemo(() => media.find((m) => m.url === scene?.backgroundUrl), [media, scene?.backgroundUrl]);
  const [allBooths] = useCollection('booths');
  const hallPreview = useMemo(() => {
    if (!scene?.boothLayout) return undefined;
    const list = orderedBooths(allBooths, scene.boothLayout);
    return { placements: placeBooths(list, scene.boothLayout, 0, (b, i) => boothColor(b, i)), page: 0, pages: 1, screenItem: (b: Booth) => boothPanelItem(b, 'brand', mediaMap, list.indexOf(b)) };
  }, [scene?.boothLayout, allBooths, mediaMap]);

  if (!scene) return <div className="p-8 text-neutral-500">Loading scene…</div>;

  const update = (s: Scene) => {
    setScene(s);
    setDirty(true);
  };
  const save = async () => {
    await backend.put('scenes', { ...scene, updatedAt: nowIso() });
    setDirty(false);
    toast('Scene saved – visitors see the change immediately', 'success');
  };

  const addAt = (pt: Pt, mode: AddMode = addMode) => {
    if (!mode) return;
    if (mode === 'slot') {
      const w = 16, h = 16;
      const slot: ScreenSlot = {
        id: uid('s_'),
        label: `Screen ${scene.slots.length + 1}`,
        corners: [
          { x: pt.x - w / 2, y: pt.y - h / 2 },
          { x: pt.x + w / 2, y: pt.y - h / 2 },
          { x: pt.x + w / 2, y: pt.y + h / 2 },
          { x: pt.x - w / 2, y: pt.y + h / 2 },
        ],
        fit: 'cover',
      };
      update({ ...scene, slots: [...scene.slots, slot] });
      setSel(slot.id);
    } else {
      const h: Hotspot = {
        id: uid('h_'),
        label: 'New touch point',
        x: +pt.x.toFixed(2),
        y: +pt.y.toFixed(2),
        style: mode,
        ...(mode === 'area' ? { w: 12, h: 18 } : {}),
        action: { type: 'none' },
      };
      update({ ...scene, hotspots: [...scene.hotspots, h] });
      setSel(h.id);
    }
    setAddMode(null);
  };

  const hs = scene.hotspots.find((h) => h.id === sel);
  const slot = scene.slots.find((s) => s.id === sel);
  const patchHs = (p: Partial<Hotspot>) => update({ ...scene, hotspots: scene.hotspots.map((h) => (h.id === sel ? { ...h, ...p } : h)) });
  const patchSlot = (p: Partial<ScreenSlot>) => update({ ...scene, slots: scene.slots.map((s) => (s.id === sel ? { ...s, ...p } : s)) });
  const delItem = (id: string | null) => {
    update({ ...scene, hotspots: scene.hotspots.filter((h) => h.id !== id), slots: scene.slots.filter((s) => s.id !== id) });
    setSel(null);
  };
  const delSel = () => delItem(sel);

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b bg-white px-4 py-2">
        <button onClick={() => (dirty && !confirm('Discard unsaved changes?') ? null : nav('/admin/scenes'))} className="rounded p-1.5 hover:bg-neutral-100"><ArrowLeft size={18} /></button>
        <input className={cx(inputCls, 'w-56 font-semibold')} value={scene.name} onChange={(e) => update({ ...scene, name: e.target.value })} />
        <div className="mx-2 h-6 w-px bg-neutral-200" />
        <span className="text-xs text-neutral-500">Add:</span>
        {([
          ['pill', 'Label button', MousePointerClick],
          ['pulse', 'Pulse dot', MousePointerClick],
          ['area', 'Clickable area', Square],
          ['slot', 'Screen (image/video)', MonitorPlay],
        ] as const).map(([m, label, Icon]) => (
          <Button key={m} size="sm" variant={addMode === m ? 'primary' : 'outline'} onClick={() => setAddMode(addMode === m ? null : m)}>
            <Icon size={14} /> {label}
          </Button>
        ))}
        <div className="flex-1" />
        <Button size="sm" variant="outline" onClick={() => window.open(`/event/${scene.id}`, '_blank')}><Eye size={14} /> Preview</Button>
        <Button size="sm" onClick={save} disabled={!dirty}><Save size={14} /> {dirty ? 'Save changes' : 'Saved'}</Button>
      </div>
      {addMode && (
        <div className="bg-sky-600 px-4 py-1.5 text-center text-sm text-white">
          Click on the picture where the {addMode === 'slot' ? 'screen' : 'touch point'} should go. {addMode === 'slot' && 'Then drag its 4 corners onto the screen in your render.'}
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className={cx('relative min-h-[50vh] flex-1 bg-neutral-800', addMode && 'cursor-crosshair')}>
          <SceneCanvas
            scene={scene}
            media={mediaMap}
            fit="contain"
            editable
            selectedId={sel}
            onSelect={setSel}
            onChange={update}
            onCanvasClick={(pt) => addAt(pt)}
            hall={hallPreview}
          />
          {scene.boothLayout && (
            <div className="pointer-events-none absolute inset-x-3 top-3 z-40 rounded-lg bg-emerald-600/90 px-3 py-2 text-xs text-white">
              Booths here are placed automatically (green boxes). Change rows and order in Booths → Exhibition hall layout. Other touch points can be added as usual.
            </div>
          )}
        </div>
        <div className="w-full space-y-4 overflow-auto border-l bg-white p-4 lg:w-[340px]">
          {hs ? (
            <>
              <div className="flex items-center justify-between">
                <div className="font-semibold">Touch point</div>
                <Button size="sm" variant="danger" onClick={delSel}><Trash2 size={14} /> Remove</Button>
              </div>
              <Field label="Label"><input className={inputCls} value={hs.label} onChange={(e) => patchHs({ label: e.target.value })} /></Field>
              <Field label="Look">
                <select className={inputCls} value={hs.style} onChange={(e) => patchHs({ style: e.target.value as Hotspot['style'], ...(e.target.value === 'area' && !hs.w ? { w: 12, h: 18 } : {}) })}>
                  <option value="pill">Label button</option>
                  <option value="pulse">Pulse dot (label on hover)</option>
                  <option value="area">Clickable area (glows on hover)</option>
                  <option value="hidden">Invisible</option>
                </select>
              </Field>
              <Field label="On click"><ActionEditor value={hs.action} onChange={(action) => patchHs({ action })} /></Field>
              <VideoFirstEditor
                title="Video before opening"
                hint="Plays full-screen when this touch point is clicked (up to 15 seconds), then fades out into what it opens."
                url={hs.clickVideo?.url}
                on={!!hs.clickVideo?.on}
                seconds={hs.clickVideo?.seconds}
                onChange={(v) => patchHs({ clickVideo: v.url ? { url: v.url, on: v.on, seconds: v.seconds } : undefined })}
              />
              <p className="text-xs text-neutral-400">Drag it on the picture to move{hs.style === 'area' ? ', drag the yellow corner to resize' : ''}. Position {hs.x.toFixed(1)}%, {hs.y.toFixed(1)}%.</p>
            </>
          ) : slot ? (
            <>
              <div className="flex items-center justify-between">
                <div className="font-semibold">Screen</div>
                <Button size="sm" variant="danger" onClick={delSel}><Trash2 size={14} /> Remove</Button>
              </div>
              <Field label="Name"><input className={inputCls} value={slot.label} onChange={(e) => patchSlot({ label: e.target.value })} /></Field>
              {!slot.bind && (
                <div className="rounded-xl border border-fuchsia-200 bg-fuchsia-50 p-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-fuchsia-900">
                    <ImageUp size={15} /> {slot.branding ? `Branding place (${slot.branding})` : 'Screen content'}
                  </div>
                  <p className="mt-1 text-xs text-fuchsia-900/70">Upload your logo, banner or poster and it shows here straight away.</p>
                  <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-fuchsia-700 shadow-sm hover:bg-fuchsia-100">
                    <ImageUp size={15} /> Change branding image
                    <input
                      type="file"
                      accept="image/*,video/mp4"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        toast('Uploading…');
                        const url = await backend.upload(file);
                        const m = { id: uid('m_'), name: `${slot.label} – ${file.name}`, kind: (file.type.startsWith('video') ? 'video' : 'image') as 'image' | 'video', url, tags: ['branding'], createdAt: nowIso() };
                        await backend.put('media', m);
                        patchSlot({ mediaId: m.id });
                        toast('Branding updated – press Save to publish it', 'success');
                      }}
                    />
                  </label>
                  <select className={cx(inputCls, 'mt-2')} value={slot.branding ?? ''} onChange={(e) => patchSlot({ branding: (e.target.value || undefined) as ScreenSlot['branding'] })}>
                    <option value="">Not a branding place</option>
                    <option value="logo">Branding place: logo</option>
                    <option value="banner">Branding place: banner</option>
                    <option value="poster">Branding place: poster</option>
                  </select>
                </div>
              )}
              <Field label="Booth branding (booth template scenes)" hint="Bound panels show the visited booth's own graphics.">
                <select className={inputCls} value={slot.bind ?? ''} onChange={(e) => patchSlot({ bind: (e.target.value || undefined) as never })}>
                  <option value="">— not bound (fixed content) —</option>
                  <option value="header">Booth header / fascia</option>
                  <option value="brand">Brand panel (banner photo)</option>
                  <option value="video">Video wall (booth video)</option>
                  <option value="counter">Counter front (logo)</option>
                </select>
              </Field>
              {!slot.bind && <Field label="Shows" hint="Change this any time – no re-render needed."><MediaPicker value={slot.mediaId} kinds={['image', 'video']} onChange={(m) => patchSlot({ mediaId: m?.id })} /></Field>}
              <Field label="Fit">
                <select className={inputCls} value={slot.fit} onChange={(e) => patchSlot({ fit: e.target.value as ScreenSlot['fit'] })}>
                  <option value="cover">Fill screen (crop)</option>
                  <option value="contain">Fit inside (no crop)</option>
                </select>
              </Field>
              <Field label="On click (optional)">
                <ActionEditor value={slot.clickAction ?? { type: 'none' }} onChange={(a) => patchSlot({ clickAction: a.type === 'none' ? undefined : a })} />
              </Field>
              <p className="text-xs text-neutral-400">Drag the 4 blue corners exactly onto the screen in your render – perspective is matched automatically.</p>
            </>
          ) : (
            <>
              <div className="font-semibold">Scene settings</div>
              <Field label="Background (render image or looping video)">
                <MediaPicker value={bgMedia?.id} fallbackUrl={scene.backgroundKind === 'image' ? scene.backgroundUrl : undefined} kinds={['image', 'video']} allowNone={false} onChange={(m) => m && update({ ...scene, backgroundUrl: m.url, backgroundKind: m.kind === 'video' ? 'video' : 'image' })} />
              </Field>
              <VideoFirstEditor
                title="Entry video"
                hint="Plays whenever a visitor comes into this zone (bottom menu or a touch point), e.g. a walk-through render, then fades into the zone."
                url={scene.entryVideoUrl}
                on={!!scene.entryVideoUrl && scene.entryVideoOn !== false}
                seconds={scene.entryVideoSeconds}
                onChange={(v) => update({ ...scene, entryVideoUrl: v.url, entryVideoOn: v.on, entryVideoSeconds: v.seconds })}
              />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={scene.inNav} onChange={(e) => update({ ...scene, inNav: e.target.checked })} /> Show in bottom menu
              </label>
              {scene.inNav && (
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Menu label"><input className={inputCls} value={scene.navLabel ?? ''} placeholder={scene.name} onChange={(e) => update({ ...scene, navLabel: e.target.value || undefined })} /></Field>
                  <Field label="Order"><input type="number" className={inputCls} value={scene.navOrder} onChange={(e) => update({ ...scene, navOrder: Number(e.target.value) })} /></Field>
                  <div className="col-span-2 flex items-center gap-2 text-sm">
                    <NavIconPicker scene={scene} onChange={(p) => update({ ...scene, navIcon: p.navIcon, navIconUrl: p.navIconUrl })} />
                    <span className="text-neutral-600">Menu icon <span className="text-xs text-neutral-400">(click to choose or upload)</span></span>
                  </div>
                </div>
              )}
              <div className="rounded-lg bg-neutral-50 p-3 text-xs text-neutral-500">
                <b>Tip:</b> In Blender render each zone at 16:9 (e.g. 3840×2160). For LED walls/standees, render them plain – then add a “Screen” here so the content can change without re-rendering.
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-xs font-medium text-neutral-600">Items in this scene</span>
                  <span className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => addAt({ x: 50, y: 50 }, 'pill')}><Plus size={13} /> Touch point</Button>
                    <Button size="sm" variant="outline" onClick={() => addAt({ x: 50, y: 50 }, 'slot')}><Plus size={13} /> Screen</Button>
                  </span>
                </div>
                <div className="divide-y rounded-lg border text-sm">
                  {scene.hotspots.length + scene.slots.length === 0 && <div className="px-3 py-3 text-center text-xs text-neutral-400">Nothing yet – add a touch point or a screen.</div>}
                  {[...scene.hotspots.map((h) => ({ id: h.id, label: h.label, t: h.clickVideo?.on ? 'touch point · video' : 'touch point' })), ...scene.slots.map((s) => ({ id: s.id, label: s.label, t: 'screen' }))].map((i) => (
                    <div key={i.id} className="flex items-center hover:bg-neutral-50">
                      <button onClick={() => setSel(i.id)} className="flex min-w-0 flex-1 justify-between gap-2 px-3 py-1.5 text-left">
                        <span className="truncate">{i.label}</span>
                        <span className="shrink-0 text-xs text-neutral-400">{i.t}</span>
                      </button>
                      <button title="Remove" onClick={() => delItem(i.id)} className="mr-1 rounded p-1 text-red-500 hover:bg-red-50"><Trash2 size={13} /></button>
                    </div>
                  ))}
                </div>
                <p className="mt-1 text-xs text-neutral-400">New items appear in the middle of the picture – drag them into place, then press Save.</p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
