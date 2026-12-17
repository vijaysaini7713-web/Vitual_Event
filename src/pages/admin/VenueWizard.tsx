import { ArrowLeft, ArrowRight, Check, CheckCircle2, ImagePlus, Loader2, Rocket, Upload, Wand2, X, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { backend } from '../../lib/backend';
import { EVENT_ID, IS_SAAS } from '../../lib/eventScope';
import { useApp, useCollection, useResolvedUrl } from '../../lib/hooks';
import { STYLE_PRESETS } from '../../lib/ai';
import type { MediaItem, Scene, ScreenSlot, VenueBrief } from '../../lib/types';
import { nowIso, uid } from '../../lib/util';
import { Badge, Button, cx, Field, inputCls, toast } from '../../components/ui';
import { Card } from './AdminApp';

export const ZONES = [
  { id: 'lobby', label: 'Lobby', note: 'Welcome area with doors to every zone', required: true },
  { id: 'auditorium', label: 'Auditorium', note: 'Live streaming stage, Q&A, polls, translation' },
  { id: 'hall', label: 'Exhibition hall', note: 'Booths with brochures, videos, leads' },
  { id: 'lounge', label: 'Networking lounge', note: 'Business cards, meetings, networking tables' },
  { id: 'resource', label: 'Resource center', note: 'Brochures, video library, e-posters' },
  { id: 'helpdesk', label: 'Help desk', note: 'Chat with your team, FAQs, feedback' },
  { id: 'booth', label: 'Booth design', note: 'The single-booth view every exhibitor gets' },
] as const;

const FEATURES = [
  { id: 'live', label: 'Live streaming (no Zoom)' },
  { id: 'meetings', label: '1:1 meetings' },
  { id: 'tables', label: 'Networking tables' },
  { id: 'quiz', label: 'Quizzes, polls & leaderboard' },
  { id: 'certificates', label: 'Certificates' },
  { id: 'concierge', label: 'AI concierge for guests' },
];

/** Our 3D layouts: the AI keeps their geometry, so touch points and branding places stay aligned. */
const SCENE_OF: Record<string, string> = { booth: 'booth_template' };
const baseFor = (zone: string, scene?: Scene) =>
  zone === 'hall' && scene?.boothLayout ? '/demo/hall/hall_empty.jpg' : zone === 'booth' ? '/demo/scenes/booth.jpg' : `/demo/scenes/${zone}.jpg`;

type Source = 'ai' | 'upload' | 'keep';
type Job = { zone: string; label: string; state: 'waiting' | 'working' | 'done' | 'error' | 'skipped'; url?: string; error?: string };

function Thumb({ url }: { url?: string }) {
  const u = useResolvedUrl(url);
  return u ? <img src={u} alt="" className="h-full w-full object-cover" /> : null;
}

function FilePick({ label, multiple, onFiles }: { label: string; multiple?: boolean; onFiles: (f: File[]) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-600 hover:border-brand hover:text-brand">
      <Upload size={16} /> {label}
      <input type="file" accept="image/*" multiple={multiple} className="hidden" onChange={(e) => onFiles([...(e.target.files ?? [])])} />
    </label>
  );
}

export function VenueWizard({ onExit }: { onExit?: () => void }) {
  const nav = useNavigate();
  const { settings } = useApp();
  const [scenes] = useCollection('scenes');
  const saved = settings?.brief;
  const [step, setStep] = useState(0);
  const [brief, setBrief] = useState<VenueBrief>({
    zones: saved?.zones ?? ['lobby', 'auditorium', 'hall', 'lounge', 'resource', 'helpdesk'],
    features: saved?.features ?? ['live', 'meetings', 'tables', 'quiz', 'certificates', 'concierge'],
    industry: saved?.industry ?? '',
    style: saved?.style ?? STYLE_PRESETS[1].prompt,
    colors: saved?.colors ?? [settings?.brandColor ?? '#be185d', '#111827', '#f5f5f4'],
    mood: saved?.mood ?? 'bright, welcoming, premium',
    notes: saved?.notes ?? '',
    logoUrl: saved?.logoUrl,
    creativeUrls: saved?.creativeUrls ?? [],
  });
  const [source, setSource] = useState<Record<string, Source>>({});
  const [uploads, setUploads] = useState<Record<string, string>>({});
  const [jobs, setJobs] = useState<Job[]>([]);
  const [running, setRunning] = useState(false);
  const [busyUpload, setBusyUpload] = useState(false);
  const set = (p: Partial<VenueBrief>) => setBrief((b) => ({ ...b, ...p }));
  const toggle = (key: 'zones' | 'features', id: string) => set({ [key]: brief[key].includes(id) ? brief[key].filter((x) => x !== id) : [...brief[key], id] });
  const srcOf = (z: string): Source => source[z] ?? 'ai';
  const chosen = ZONES.filter((z) => brief.zones.includes(z.id));

  const upload = async (files: File[]) => {
    setBusyUpload(true);
    try {
      return await Promise.all(files.map((f) => backend.upload(f)));
    } finally {
      setBusyUpload(false);
    }
  };

  const steps = ['What do you need?', 'Venue images', 'Your brand', 'Create'];
  const canNext = step === 0 ? brief.zones.length > 0 : step === 1 ? chosen.every((z) => srcOf(z.id) !== 'upload' || uploads[z.id]) : true;

  /** Apply everything: images per zone, branding on every branding place, zones and features. */
  const build = async () => {
    setRunning(true);
    const st = await backend.get('settings', 'main');
    if (st) {
      await backend.put('settings', {
        ...st,
        brief,
        brandColor: brief.colors?.[0] ?? st.brandColor,
        ai: { matchmaking: true, theme: brief.style ?? '', ...st.ai, concierge: brief.features.includes('concierge') },
        certificate: { ...st.certificate, enabled: brief.features.includes('certificates') },
        leaderboardEnabled: brief.features.includes('quiz'),
        loungeTables: brief.features.includes('tables') ? st.loungeTables || 6 : 0,
      });
    }
    // branding media
    const brandingMedia: MediaItem[] = [];
    const addMedia = async (url: string, name: string, tag: string) => {
      const m: MediaItem = { id: uid('m_brand_'), name, kind: 'image', url, tags: ['branding', tag], createdAt: nowIso() };
      await backend.put('media', m);
      brandingMedia.push(m);
      return m;
    };
    const logo = brief.logoUrl ? await addMedia(brief.logoUrl, 'Logo', 'logo') : undefined;
    const creatives: MediaItem[] = [];
    for (const [i, u] of (brief.creativeUrls ?? []).entries()) creatives.push(await addMedia(u, `Creative ${i + 1}`, 'creative'));
    let ci = 0;
    const brandFor = (slot: ScreenSlot): string | undefined => {
      if (slot.branding === 'logo') return logo?.id ?? (creatives[0]?.id);
      if (slot.branding === 'banner' || slot.branding === 'poster') {
        const c = creatives.length ? creatives[ci++ % creatives.length] : logo;
        return c?.id;
      }
      return undefined;
    };

    const list: Job[] = chosen.map((z) => ({ zone: z.id, label: z.label, state: srcOf(z.id) === 'keep' ? 'skipped' : 'waiting' }));
    setJobs([...list]);
    const eventName = settings?.name;
    for (let i = 0; i < list.length; i++) {
      const job = list[i];
      const sceneId = SCENE_OF[job.zone] ?? job.zone;
      const scene = scenes.find((s) => s.id === sceneId);
      if (!scene) {
        list[i] = { ...job, state: 'error', error: 'This zone is not in your venue' };
        setJobs([...list]);
        continue;
      }
      let background = scene.backgroundUrl;
      if (job.state !== 'skipped') {
        list[i] = { ...job, state: 'working' };
        setJobs([...list]);
        try {
          background = srcOf(job.zone) === 'upload'
            ? uploads[job.zone]
            : await backend.aiVenue(job.zone, { ...brief, eventName }, new URL(baseFor(job.zone, scene), location.origin).href, brief.logoUrl && /^https?:/.test(brief.logoUrl) ? brief.logoUrl : undefined);
          list[i] = { ...list[i], state: 'done', url: background };
        } catch (e) {
          list[i] = { ...list[i], state: 'error', error: (e as Error).message };
          setJobs([...list]);
          continue;
        }
      }
      const fresh = (await backend.get('scenes', scene.id)) ?? scene;
      await backend.put('scenes', {
        ...fresh,
        backgroundKind: 'image',
        backgroundUrl: background,
        slots: fresh.slots.map((sl) => {
          const m = sl.branding ? brandFor(sl) : undefined;
          return m ? { ...sl, mediaId: m } : sl;
        }),
        updatedAt: nowIso(),
      });
      setJobs([...list]);
    }
    // zones you don't need disappear from the menu and the lobby doors
    for (const z of ZONES) {
      if (z.id === 'lobby' || z.id === 'booth') continue;
      const sc = scenes.find((s) => s.id === z.id);
      const on = brief.zones.includes(z.id);
      if (sc && sc.inNav !== on) await backend.put('scenes', { ...((await backend.get('scenes', sc.id)) ?? sc), inNav: on });
    }
    const lobby = await backend.get('scenes', 'lobby');
    if (lobby) {
      const off: string[] = ZONES.filter((z) => !brief.zones.includes(z.id)).map((z) => z.id);
      const hotspots = lobby.hotspots.filter((h) => !(h.action.type === 'scene' && off.includes(h.action.sceneId)));
      if (hotspots.length !== lobby.hotspots.length) await backend.put('scenes', { ...lobby, hotspots });
    }
    setRunning(false);
    const ok = list.filter((j) => j.state === 'done' || j.state === 'skipped').length;
    toast(`${ok} of ${list.length} zones ready. Branding placed on ${brandingMedia.length ? 'every screen' : 'placeholders'}.`, ok === list.length ? 'success' : 'error');
  };

  const done = jobs.length > 0 && !running;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b bg-gradient-to-r from-fuchsia-50 to-amber-50 p-4">
        <Wand2 className="text-brand" size={20} />
        <div className="font-semibold">Design my venue with AI</div>
        <div className="ml-auto flex flex-wrap gap-1">
          {steps.map((s, i) => (
            <span key={s} className={cx('rounded-full px-2.5 py-1 text-xs font-medium', i === step ? 'bg-brand text-white' : i < step ? 'bg-emerald-100 text-emerald-700' : 'bg-white text-neutral-500')}>
              {i < step ? <Check size={11} className="mr-1 inline" /> : null}
              {i + 1}. {s}
            </span>
          ))}
        </div>
        {onExit && <button onClick={onExit} className="rounded-full p-1 hover:bg-white" aria-label="Close"><X size={16} /></button>}
      </div>

      <div className="space-y-4 p-5">
        {step === 0 && (
          <>
            <div>
              <div className="mb-2 font-semibold">Which zones does your event need?</div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {ZONES.map((z) => {
                  const on = brief.zones.includes(z.id);
                  return (
                    <button
                      key={z.id}
                      type="button"
                      disabled={'required' in z && z.required}
                      onClick={() => toggle('zones', z.id)}
                      className={cx('flex items-start gap-3 rounded-xl border p-3 text-left transition', on ? 'border-brand bg-brand/5 ring-1 ring-brand' : 'bg-white hover:bg-neutral-50')}
                    >
                      <span className={cx('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border', on ? 'border-brand bg-brand text-white' : 'border-neutral-300')}>{on && <Check size={13} />}</span>
                      <span><span className="block font-medium">{z.label}</span><span className="block text-xs text-neutral-500">{z.note}</span></span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <div className="mb-2 font-semibold">Which features?</div>
              <div className="flex flex-wrap gap-2">
                {FEATURES.map((f) => (
                  <button key={f.id} type="button" onClick={() => toggle('features', f.id)} className={cx('rounded-full border px-3 py-1.5 text-sm', brief.features.includes(f.id) ? 'border-brand bg-brand text-white' : 'bg-white')}>
                    {brief.features.includes(f.id) && <Check size={13} className="mr-1 inline" />}
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <Field label="What is your event about? (industry / theme)">
              <input className={inputCls} value={brief.industry} onChange={(e) => set({ industry: e.target.value })} placeholder="e.g. Real estate expo, medical conference, handloom fair, tech summit" />
            </Field>
          </>
        )}

        {step === 1 && (
          <div className="space-y-2">
            <div className="font-semibold">Do you have your own images, or should AI create them?</div>
            <p className="text-sm text-neutral-500">AI keeps our 3D layout (doors, screens, counters) so every touch point and branding place stays in the right spot. Your own image works too – you may need to move touch points afterwards.</p>
            {chosen.map((z) => (
              <div key={z.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-white p-3">
                <div className="w-40 font-medium">{z.label}</div>
                <div className="flex gap-1 rounded-lg bg-neutral-100 p-1 text-sm">
                  {(['ai', 'upload', 'keep'] as Source[]).map((s) => (
                    <button key={s} type="button" onClick={() => setSource({ ...source, [z.id]: s })} className={cx('rounded-md px-3 py-1', srcOf(z.id) === s ? 'bg-white font-semibold shadow' : 'text-neutral-500')}>
                      {s === 'ai' ? 'Generate with AI' : s === 'upload' ? 'I have an image' : 'Keep current'}
                    </button>
                  ))}
                </div>
                {srcOf(z.id) === 'upload' && (
                  <div className="flex items-center gap-2">
                    {uploads[z.id] && <span className="h-10 w-16 overflow-hidden rounded border"><Thumb url={uploads[z.id]} /></span>}
                    <FilePick label={uploads[z.id] ? 'Change' : 'Upload 16:9 image'} onFiles={async (f) => { const [u] = await upload(f.slice(0, 1)); setUploads((x) => ({ ...x, [z.id]: u })); }} />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-3">
              <div className="font-semibold">Your creatives</div>
              <div className="flex items-center gap-3">
                <span className="flex h-16 w-28 items-center justify-center overflow-hidden rounded-lg border bg-neutral-50 text-xs text-neutral-400">{brief.logoUrl ? <Thumb url={brief.logoUrl} /> : 'No logo'}</span>
                <FilePick label={brief.logoUrl ? 'Change logo' : 'Upload logo'} onFiles={async (f) => { const [u] = await upload(f.slice(0, 1)); set({ logoUrl: u }); }} />
              </div>
              <div>
                <FilePick label="Upload banners / posters / sponsor creatives" multiple onFiles={async (f) => { const us = await upload(f); set({ creativeUrls: [...(brief.creativeUrls ?? []), ...us] }); }} />
                <div className="mt-2 flex flex-wrap gap-2">
                  {(brief.creativeUrls ?? []).map((u) => (
                    <span key={u} className="relative h-14 w-24 overflow-hidden rounded border">
                      <Thumb url={u} />
                      <button className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white" onClick={() => set({ creativeUrls: brief.creativeUrls?.filter((x) => x !== u) })} aria-label="Remove"><X size={10} /></button>
                    </span>
                  ))}
                </div>
              </div>
              {busyUpload && <p className="flex items-center gap-2 text-xs text-neutral-500"><Loader2 size={13} className="animate-spin" /> Uploading…</p>}
              <p className="rounded-lg bg-neutral-50 p-3 text-xs leading-5 text-neutral-600">
                Your logo goes on the logo places and your creatives on the big screens. Places without a creative keep a “Your banner here” placeholder – click it later in Scenes & touch points to change it.
              </p>
            </div>
            <div className="space-y-3">
              <div className="font-semibold">Style & colours</div>
              <div className="flex flex-wrap gap-2">
                {STYLE_PRESETS.map((p) => (
                  <button key={p.id} type="button" onClick={() => set({ style: p.prompt })} className={cx('rounded-full border px-3 py-1 text-sm', brief.style === p.prompt ? 'border-brand bg-brand text-white' : 'bg-white')}>
                    {p.label}
                  </button>
                ))}
              </div>
              <Field label="Style in your words (optional)"><input className={inputCls} value={brief.style} onChange={(e) => set({ style: e.target.value })} /></Field>
              <div className="flex items-end gap-3">
                {(brief.colors ?? []).map((c, i) => (
                  <Field key={i} label={i === 0 ? 'Main colour' : i === 1 ? 'Second' : 'Accent'}>
                    <input type="color" className="h-10 w-16 rounded-lg border" value={c} onChange={(e) => set({ colors: brief.colors?.map((x, j) => (j === i ? e.target.value : x)) })} />
                  </Field>
                ))}
              </div>
              <Field label="Mood"><input className={inputCls} value={brief.mood} onChange={(e) => set({ mood: e.target.value })} placeholder="e.g. calm and premium, festive, futuristic" /></Field>
              <Field label="Anything else? (optional)"><textarea rows={2} className={inputCls} value={brief.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="e.g. lots of plants, wooden textures, night-time city view" /></Field>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            {!jobs.length && (
              <div className="rounded-xl bg-neutral-50 p-4 text-sm leading-6">
                <div className="font-semibold">Ready to build</div>
                <div>Zones: {chosen.map((z) => `${z.label} (${srcOf(z.id) === 'ai' ? 'AI' : srcOf(z.id) === 'upload' ? 'your image' : 'keep'})`).join(', ')}</div>
                <div>Features: {brief.features.map((f) => FEATURES.find((x) => x.id === f)?.label).join(', ') || '—'}</div>
                <div>Branding: {brief.logoUrl ? 'logo' : 'no logo'}, {brief.creativeUrls?.length ?? 0} creative(s)</div>
                <div className="mt-1 text-xs text-neutral-500">AI images take about 15–40 seconds each. You can keep working; don’t close this page.</div>
              </div>
            )}
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {jobs.map((j) => (
                <div key={j.zone} className="overflow-hidden rounded-xl border bg-white">
                  <div className="relative flex aspect-video items-center justify-center bg-neutral-100">
                    {j.url ? <Thumb url={j.url} /> : j.state === 'working' ? <Loader2 className="animate-spin text-brand" /> : j.state === 'error' ? <XCircle className="text-red-500" /> : <span className="text-xs text-neutral-400">{j.state === 'skipped' ? 'kept' : 'waiting'}</span>}
                    {(j.state === 'done' || j.state === 'skipped') && <CheckCircle2 size={18} className="absolute right-1 top-1 rounded-full bg-white text-emerald-600" />}
                  </div>
                  <div className="px-2 py-1.5 text-xs"><b>{j.label}</b>{j.error && <div className="text-red-600">{j.error}</div>}</div>
                </div>
              ))}
            </div>
            {done && (
              <div className="flex flex-wrap gap-2 rounded-xl bg-emerald-50 p-4">
                <div className="w-full text-sm font-semibold text-emerald-800">Your venue is ready. Check it, change any branding in Scenes & touch points, then publish.</div>
                <Button onClick={() => window.open('/event', '_blank')}><ImagePlus size={15} /> Preview as a guest</Button>
                <Button variant="outline" onClick={() => nav('/admin/scenes')}>Scenes & touch points</Button>
                {IS_SAAS && (
                  <Button
                    variant="success"
                    onClick={async () => {
                      const { platform } = await import('../../lib/platform');
                      await platform.setStatus(EVENT_ID, 'live');
                      toast('Published! Share your event link.', 'success');
                    }}
                  >
                    <Rocket size={15} /> Publish event
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between border-t pt-4">
          <Button variant="outline" disabled={step === 0 || running} onClick={() => setStep(step - 1)}><ArrowLeft size={15} /> Back</Button>
          {step < 3 ? (
            <Button disabled={!canNext || busyUpload} onClick={() => setStep(step + 1)}>Next <ArrowRight size={15} /></Button>
          ) : (
            <Button disabled={running} onClick={build}>
              {running ? <Loader2 size={15} className="animate-spin" /> : <Wand2 size={15} />} {jobs.length ? 'Build again' : 'Create my venue'}
            </Button>
          )}
        </div>
        {step === 3 && <div className="text-right"><Badge color="purple">Prompts are written automatically on the server from your answers</Badge></div>}
      </div>
    </Card>
  );
}
