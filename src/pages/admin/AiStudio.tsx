import { CheckCircle2, ImagePlus, Loader2, Sparkles, Wand2, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { backend } from '../../lib/backend';
import { useApp, useCollection, useResolvedUrl } from '../../lib/hooks';
import { buildImagePrompt, sizeForCorners, STYLE_PRESETS, type ImageTarget } from '../../lib/ai';
import { freeImageGapSeconds, getImageKey, setImageKey } from '../../lib/aiFree';
import type { MediaItem } from '../../lib/types';
import { nowIso, uid } from '../../lib/util';
import { Badge, Button, cx, Field, inputCls, toast } from '../../components/ui';
import { Card, PageHeader } from './AdminApp';
import { VenueWizard } from './VenueWizard';

type Job = { target: ImageTarget; state: 'waiting' | 'working' | 'done' | 'error'; media?: MediaItem; error?: string };

function Thumb({ m }: { m?: MediaItem }) {
  const url = useResolvedUrl(m?.url);
  return url ? <img src={url} alt="" className="h-full w-full object-cover" /> : null;
}

/**
 * AI studio: generate a matching set of artwork for the venue in one go –
 * every screen in the chosen zones, booth banners and the entry page – in one theme.
 * Each image is saved to the media library and (optionally) put on its screen straight away.
 */
export default function AiStudio() {
  const { settings } = useApp();
  const [scenes] = useCollection('scenes');
  const [booths] = useCollection('booths');
  const [preset, setPreset] = useState(STYLE_PRESETS[0].id);
  const [theme, setTheme] = useState(settings?.ai?.theme || `${settings?.name ?? ''} – ${settings?.tagline ?? ''}`.trim());
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [apply, setApply] = useState(true);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [running, setRunning] = useState(false);
  const [custom, setCustom] = useState('');
  const [imgKey, setImgKey] = useState(getImageKey());
  const [tab, setTab] = useState<'venue' | 'screens'>('venue');

  const style = STYLE_PRESETS.find((p) => p.id === preset)?.prompt ?? '';
  const fullTheme = [theme, style].filter(Boolean).join(', ');

  const targets = useMemo(() => {
    const list: (ImageTarget & { group: string })[] = [];
    for (const sc of scenes) {
      for (const sl of sc.slots) {
        if (sl.bind) continue; // booth template panels are filled per booth
        const { width, height } = sizeForCorners(sl.corners);
        list.push({
          key: `slot:${sc.id}:${sl.id}`,
          group: sc.name,
          label: sl.label,
          purpose: `${width >= height ? 'Wide' : 'Tall'} screen artwork for the ${sc.name} (${sl.label})`,
          width,
          height,
          apply: async (m) => {
            const fresh = (await backend.get('scenes', sc.id)) ?? sc;
            await backend.put('scenes', { ...fresh, slots: fresh.slots.map((x) => (x.id === sl.id ? { ...x, mediaId: m.id } : x)), updatedAt: nowIso() });
          },
        });
      }
    }
    for (const b of booths) {
      list.push({
        key: `booth:${b.id}`,
        group: 'Booth banners',
        label: b.name,
        purpose: `Banner showing ${b.name}${b.tagline ? ` from ${b.tagline}` : ''}: ${b.description ?? ''}`,
        width: 1280,
        height: 720,
        apply: async (m) => {
          const fresh = (await backend.get('booths', b.id)) ?? b;
          await backend.put('booths', { ...fresh, bannerUrl: m.url });
        },
      });
    }
    list.push({
      key: 'hero',
      group: 'Entry page',
      label: 'Login page background',
      purpose: 'Wide hero background for the event entry page',
      width: 1536,
      height: 864,
      apply: async (m) => {
        const st = await backend.get('settings', 'main');
        if (st) await backend.put('settings', { ...st, heroImageUrl: m.url });
      },
    });
    return list;
  }, [scenes, booths]);

  const groups = useMemo(() => {
    const g = new Map<string, typeof targets>();
    targets.forEach((t) => g.set(t.group, [...(g.get(t.group) ?? []), t]));
    return [...g.entries()];
  }, [targets]);

  const toggle = (keys: string[], on: boolean) => {
    const next = new Set(picked);
    keys.forEach((k) => (on ? next.add(k) : next.delete(k)));
    setPicked(next);
  };

  const makeOne = async (t: ImageTarget, prompt: string, seed: number) => {
    // with the online AI, only the purpose + the organiser's answers are sent; the server writes the prompt
    const url = free
      ? await backend.aiImage(prompt, t.width, t.height, { seed })
      : await backend.aiImage(t.purpose, t.width, t.height, { brief: { ...settings?.brief, style: fullTheme, eventName: settings?.name } as never });
    const m: MediaItem = { id: uid('m_ai_'), name: `AI · ${t.label}`, kind: 'image', url, tags: ['ai', preset], createdAt: nowIso() };
    await backend.put('media', m);
    return m;
  };

  const run = async (list: ImageTarget[], prompt?: string) => {
    if (!list.length) return toast('Pick at least one place for the images', 'error');
    setRunning(true);
    const seed = Math.floor(Math.random() * 1e6); // one seed for the set keeps the look consistent
    const st = await backend.get('settings', 'main');
    if (st && theme !== st.ai?.theme) await backend.put('settings', { ...st, ai: { concierge: true, matchmaking: true, ...st.ai, theme } });
    const state: Job[] = list.map((t) => ({ target: t, state: 'waiting' }));
    setJobs([...state]);
    for (let i = 0; i < state.length; i++) {
      state[i] = { ...state[i], state: 'working' };
      setJobs([...state]);
      try {
        const t = state[i].target;
        const m = await makeOne(t, prompt ?? buildImagePrompt(fullTheme, t.purpose, settings?.name), seed + i);
        if (apply && t.apply) await t.apply(m);
        state[i] = { ...state[i], state: 'done', media: m };
      } catch (e) {
        state[i] = { ...state[i], state: 'error', error: (e as Error).message };
      }
      setJobs([...state]);
    }
    setRunning(false);
    const ok = state.filter((j) => j.state === 'done').length;
    toast(`${ok} of ${state.length} images created${apply ? ' and put in place' : ''}. All are in the media library.`, ok ? 'success' : 'error');
  };

  const free = backend.mode === 'demo';
  const done = jobs.filter((j) => j.state === 'done').length;

  return (
    <div>
      <PageHeader title="AI studio" sub="Design your whole venue with AI, or create single images for screens and banners. Everything is saved to the media library." />
      <div className="flex gap-1 px-6 pt-5">
        {(['venue', 'screens'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={cx('rounded-full px-4 py-1.5 text-sm font-medium', tab === t ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-600 hover:bg-neutral-50')}>
            {t === 'venue' ? 'Design my venue' : 'Screens & banners'}
          </button>
        ))}
      </div>
      {tab === 'venue' ? (
        <div className="p-6"><VenueWizard /></div>
      ) : (
      <div className="grid gap-4 p-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          <Card className="space-y-3 p-5">
            <div className="flex items-center gap-2 font-semibold"><Sparkles size={18} className="text-brand" /> 1 · Theme</div>
            <Field label="Describe the look (event, colours, mood)">
              <textarea rows={2} className={inputCls} value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="e.g. Rajasthan handloom expo, warm sunset colours, block-print patterns" />
            </Field>
            <div className="flex flex-wrap gap-2">
              {STYLE_PRESETS.map((p) => (
                <button key={p.id} type="button" onClick={() => setPreset(p.id)} className={cx('rounded-full border px-3 py-1 text-sm', preset === p.id ? 'border-brand bg-brand text-white' : 'bg-white hover:bg-neutral-50')}>
                  {p.label}
                </button>
              ))}
            </div>
          </Card>

          <Card className="space-y-3 p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold"><ImagePlus size={18} className="text-brand" /> 2 · Where should the images go?</div>
              <div className="flex gap-2 text-sm">
                <button className="text-brand underline" onClick={() => toggle(targets.map((t) => t.key), true)}>Select all</button>
                <button className="text-neutral-500 underline" onClick={() => setPicked(new Set())}>Clear</button>
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {groups.map(([name, list]) => {
                const all = list.every((t) => picked.has(t.key));
                return (
                  <div key={name} className="rounded-xl border bg-neutral-50/60 p-3">
                    <label className="flex items-center gap-2 text-sm font-semibold">
                      <input type="checkbox" checked={all} onChange={(e) => toggle(list.map((t) => t.key), e.target.checked)} /> {name}
                      <span className="text-xs font-normal text-neutral-500">({list.length})</span>
                    </label>
                    <div className="mt-2 space-y-1 pl-6">
                      {list.map((t) => (
                        <label key={t.key} className="flex items-center gap-2 text-sm text-neutral-700">
                          <input type="checkbox" checked={picked.has(t.key)} onChange={(e) => toggle([t.key], e.target.checked)} />
                          <span className="truncate">{t.label}</span>
                          <span className="ml-auto shrink-0 text-[10px] text-neutral-400">{t.width}×{t.height}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={apply} onChange={(e) => setApply(e.target.checked)} /> Put each image on its screen / booth automatically (the old ones stay in the media library)</label>
            <div className="flex flex-wrap items-center gap-3">
              <Button disabled={running || !picked.size} onClick={() => run(targets.filter((t) => picked.has(t.key)))}>
                {running ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />} Create {picked.size || ''} image{picked.size === 1 ? '' : 's'}
              </Button>
              {free && picked.size > 0 && (
                <span className="text-xs text-neutral-500">
                  About {Math.max(1, Math.ceil((picked.size * (freeImageGapSeconds() + 8)) / 60))} min{imgKey ? '' : ' with the free image service (one image every ~45 s). Keep this page open.'}
                </span>
              )}
            </div>
          </Card>

          <Card className="space-y-3 p-5">
            <div className="font-semibold">Single image from your own prompt</div>
            <textarea rows={2} className={inputCls} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="e.g. Aerial view of a modern exhibition hall with warm lights" />
            <Button
              variant="outline"
              disabled={running || !custom.trim()}
              onClick={() => run([{ key: 'custom', label: custom.slice(0, 40), purpose: custom, width: 1280, height: 720 }], `${custom}. Style: ${fullTheme}. no text, no watermark`)}
            >
              <Wand2 size={15} /> Create image
            </Button>
          </Card>
        </div>

        <Card className="h-fit space-y-3 p-5 xl:sticky xl:top-4">
          <div className="flex items-center justify-between">
            <div className="font-semibold">Results</div>
            {jobs.length > 0 && <Badge color={running ? 'yellow' : 'green'}>{done}/{jobs.length}</Badge>}
          </div>
          {!jobs.length && <p className="text-sm text-neutral-500">Images appear here as they are created.</p>}
          {jobs.length > 0 && (
            <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
              <div className="h-full bg-brand transition-all" style={{ width: `${(jobs.filter((j) => j.state === 'done' || j.state === 'error').length / jobs.length) * 100}%` }} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            {jobs.map((j) => (
              <div key={j.target.key} className="overflow-hidden rounded-lg border bg-neutral-50">
                <div className="relative flex aspect-video items-center justify-center bg-neutral-100">
                  {j.media ? <Thumb m={j.media} /> : j.state === 'working' ? <Loader2 className="animate-spin text-brand" /> : j.state === 'error' ? <XCircle className="text-red-500" /> : <span className="text-xs text-neutral-400">waiting</span>}
                  {j.state === 'done' && <CheckCircle2 size={16} className="absolute right-1 top-1 rounded-full bg-white text-emerald-600" />}
                </div>
                <div className="truncate px-2 py-1 text-[11px]" title={j.error}>{j.error ? `⚠ ${j.error}` : j.target.label}</div>
              </div>
            ))}
          </div>
          {free && (
            <Field label="Image key (optional, removes the wait)" hint="Free key from enter.pollinations.ai – saved only in this browser.">
              <input
                className={inputCls}
                type="password"
                autoComplete="off"
                value={imgKey}
                onChange={(e) => {
                  setImgKey(e.target.value);
                  setImageKey(e.target.value);
                }}
                placeholder="pk_… or sk_…"
              />
            </Field>
          )}
          <p className="text-[11px] leading-4 text-neutral-500">
            {free
              ? 'Demo uses a free public image service (no key, slower). With Supabase, add an AI key to the “ai” function for faster, higher-quality images.'
              : 'Images come from the AI provider set on the “ai” edge function.'}
          </p>
        </Card>
      </div>
      )}
    </div>
  );
}
