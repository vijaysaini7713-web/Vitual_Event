import { Download, RotateCcw, Save, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { backend } from '../../lib/backend';
import { resetDemo } from '../../lib/backend/local';
import { useApp, useCollection } from '../../lib/hooks';
import type { EventSettings } from '../../lib/types';
import { downloadBlob, LANGS } from '../../lib/util';
import { MediaPicker } from '../../components/MediaPicker';
import { Button, Field, inputCls, toast } from '../../components/ui';
import { Card, PageHeader } from './AdminApp';

const PACKAGE_COLS = ['settings', 'scenes', 'media', 'booths', 'sessions'] as const;

export default function SettingsPage() {
  const { settings } = useApp();
  const [s, setS] = useState<EventSettings | null>(settings);
  const [scenes] = useCollection('scenes');
  const [media] = useCollection('media');
  const importRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (settings && !s) setS(settings);
  }, [settings]);
  if (!s) return null;
  const att = s.attention;
  const cert = s.certificate;

  const save = async () => {
    await backend.put('settings', s);
    toast('Settings saved', 'success');
  };

  const exportPkg = async () => {
    const pkg: Record<string, unknown> = { kind: 'virtual-event-package', version: 1, exportedAt: new Date().toISOString() };
    for (const c of PACKAGE_COLS) pkg[c] = await backend.list(c);
    downloadBlob(`${s.name.replace(/\W+/g, '-')}-template.json`, new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' }));
    if ((pkg.media as { url: string }[]).some((m) => m.url.startsWith('idb:'))) toast('Note: files uploaded in demo mode stay in this browser and are not inside the package.', 'info');
  };
  const importPkg = async (file: File) => {
    try {
      const pkg = JSON.parse(await file.text());
      if (pkg.kind !== 'virtual-event-package') throw new Error('Not an event package');
      if (!confirm('Import this package? Scenes, media, booths and sessions with the same id will be overwritten.')) return;
      for (const c of PACKAGE_COLS) for (const item of pkg[c] ?? []) await backend.put(c, item);
      toast('Package imported', 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  return (
    <div>
      <PageHeader title="Event settings" sub="Branding, registration, attention checks, certificates and translation.">
        <Button variant="outline" onClick={exportPkg}><Download size={15} /> Export as template</Button>
        <Button variant="outline" onClick={() => importRef.current?.click()}><Upload size={15} /> Import template</Button>
        <input ref={importRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importPkg(e.target.files[0])} />
        <Button onClick={save}><Save size={15} /> Save</Button>
      </PageHeader>
      <div className="grid gap-6 p-6 xl:grid-cols-2">
        <Card className="space-y-3 p-5">
          <div className="font-semibold">Event & branding</div>
          <Field label="Event name"><input className={inputCls} value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} /></Field>
          <Field label="Tagline"><input className={inputCls} value={s.tagline} onChange={(e) => setS({ ...s, tagline: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Brand colour">
              <div className="flex gap-2">
                <input type="color" value={s.brandColor} onChange={(e) => setS({ ...s, brandColor: e.target.value })} className="h-10 w-14 rounded border" />
                <input className={inputCls} value={s.brandColor} onChange={(e) => setS({ ...s, brandColor: e.target.value })} />
              </div>
            </Field>
            <Field label="Start scene (after login)">
              <select className={inputCls} value={s.startSceneId ?? ''} onChange={(e) => setS({ ...s, startSceneId: e.target.value })}>
                {scenes.map((sc) => <option key={sc.id} value={sc.id}>{sc.name}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Logo"><MediaPicker value={media.find((m) => m.url === s.logoUrl)?.id} kinds={['image']} onChange={(m) => setS({ ...s, logoUrl: m?.url })} /></Field>
          <Field label="Login page background image"><MediaPicker value={media.find((m) => m.url === s.heroImageUrl)?.id} kinds={['image']} onChange={(m) => setS({ ...s, heroImageUrl: m?.url })} /></Field>
          <Field label="Intro video (plays once after login, skippable)"><MediaPicker value={media.find((m) => m.url === s.introVideoUrl)?.id} kinds={['video']} onChange={(m) => setS({ ...s, introVideoUrl: m?.url })} /></Field>
        </Card>

        <Card className="space-y-3 p-5">
          <div className="font-semibold">Entry & access</div>
          <Field label="Who can enter?">
            <select className={inputCls} value={s.entry ?? 'list'} onChange={(e) => setS({ ...s, entry: e.target.value as 'list' | 'open' })}>
              <option value="list">Only my guest list</option>
              <option value="open">Anyone with the link (they type name + email)</option>
            </select>
          </Field>
          <p className="rounded-lg bg-neutral-50 p-3 text-xs leading-5 text-neutral-600">
            Guests enter with their email only. An email works only if it is on this event's guest list (Users & access → Add guest or Import CSV).
            Team accounts (admin, moderator, speaker, exhibitor) also confirm a 6-digit code sent to their email. Blocked guests cannot enter.
          </p>
          <Field label="Privacy / tracking notice"><textarea rows={3} className={inputCls} value={s.privacyNotice} onChange={(e) => setS({ ...s, privacyNotice: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.leaderboardEnabled} onChange={(e) => setS({ ...s, leaderboardEnabled: e.target.checked })} /> Show gamification leaderboard to attendees</label>
        </Card>

        <Card className="space-y-3 p-5">
          <div className="font-semibold">AI features</div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={s.ai?.concierge !== false} onChange={(e) => setS({ ...s, ai: { matchmaking: true, theme: '', ...s.ai, concierge: e.target.checked } })} />
            “Ask AI” concierge for attendees (finds booths & products, what’s live, directions)
          </label>
          <p className="text-xs leading-5 text-neutral-500">
            Also available: AI people matching (Attendees & AI match), booth picks, question grouping & summary for moderators, “Write with AI” for booths and the AI studio for images.
            {backend.mode === 'demo' ? ' In the demo the concierge answers from your event data; connect an AI key on the Supabase “ai” function for full language-model answers.' : ''}
          </p>
        </Card>

        <Card className="space-y-3 p-5">
          <div className="font-semibold">“Are you still listening?” attention checks</div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={att.enabled} onChange={(e) => setS({ ...s, attention: { ...att, enabled: e.target.checked } })} /> Enabled (attendees & exhibitors)</label>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Idle before 1st ping – min (minutes)" hint="Use 0.2 to test quickly"><input type="number" step="0.1" min={0.1} className={inputCls} value={att.idleMinMinutes} onChange={(e) => setS({ ...s, attention: { ...att, idleMinMinutes: +e.target.value } })} /></Field>
            <Field label="…max (random between)"><input type="number" step="0.1" min={0.1} className={inputCls} value={att.idleMaxMinutes} onChange={(e) => setS({ ...s, attention: { ...att, idleMaxMinutes: +e.target.value } })} /></Field>
            <Field label="Seconds to respond to each ping"><input type="number" min={5} className={inputCls} value={att.responseSeconds} onChange={(e) => setS({ ...s, attention: { ...att, responseSeconds: +e.target.value } })} /></Field>
            <Field label="Pings before action"><input type="number" min={1} max={10} className={inputCls} value={att.maxPings} onChange={(e) => setS({ ...s, attention: { ...att, maxPings: +e.target.value } })} /></Field>
          </div>
          <Field label="After the last unanswered ping">
            <select className={inputCls} value={att.strictLogout ? 'logout' : 'away'} onChange={(e) => setS({ ...s, attention: { ...att, strictLogout: e.target.value === 'logout' } })}>
              <option value="away">Mark as Away (pause attendance, keep logged in) – recommended</option>
              <option value="logout">Log out automatically</option>
            </select>
          </Field>
          <p className="text-xs text-neutral-500">Individual sessions can force strict logout (Sessions → Edit → Strict attendance).</p>
        </Card>

        <Card className="space-y-3 p-5">
          <div className="font-semibold">Certificates</div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={cert.enabled} onChange={(e) => setS({ ...s, certificate: { ...cert, enabled: e.target.checked } })} /> Attendees can download a certificate after a session</label>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Minimum active attendance %"><input type="number" min={0} max={100} className={inputCls} value={cert.minPercent} onChange={(e) => setS({ ...s, certificate: { ...cert, minPercent: +e.target.value } })} /></Field>
            <Field label="Title"><input className={inputCls} value={cert.title} onChange={(e) => setS({ ...s, certificate: { ...cert, title: e.target.value } })} /></Field>
          </div>
          <Field label="Text" hint="Placeholders: {name} {session} {event} {minutes}"><textarea rows={2} className={inputCls} value={cert.body} onChange={(e) => setS({ ...s, certificate: { ...cert, body: e.target.value } })} /></Field>
        </Card>

        <Card className="space-y-3 p-5">
          <div className="font-semibold">Help & FAQ</div>
          {(s.faqs ?? []).map((f, i) => (
            <div key={i} className="space-y-1.5 rounded-xl border p-3">
              <div className="flex gap-2">
                <input className={inputCls} value={f.q} placeholder="Question" onChange={(e) => setS({ ...s, faqs: (s.faqs ?? []).map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} />
                <button className="rounded px-2 text-red-600 hover:bg-red-50" onClick={() => setS({ ...s, faqs: (s.faqs ?? []).filter((_, j) => j !== i) })}>✕</button>
              </div>
              <textarea className={inputCls} rows={2} value={f.a} placeholder="Answer" onChange={(e) => setS({ ...s, faqs: (s.faqs ?? []).map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} />
            </div>
          ))}
          <Button size="sm" variant="outline" onClick={() => setS({ ...s, faqs: [...(s.faqs ?? []), { q: '', a: '' }] })}>+ Add FAQ</Button>
        </Card>

        <Card className="space-y-3 p-5">
          <div className="font-semibold">Networking, music & social</div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Lounge networking tables"><input type="number" min={0} max={40} className={inputCls} value={s.loungeTables ?? 8} onChange={(e) => setS({ ...s, loungeTables: +e.target.value })} /></Field>
            <Field label="Seats per table"><input type="number" min={2} max={12} className={inputCls} value={s.tableSeats ?? 6} onChange={(e) => setS({ ...s, tableSeats: +e.target.value })} /></Field>
          </div>
          <Field label="Interest tags for AI matchmaking (comma separated)">
            <input className={inputCls} value={(s.interestOptions ?? []).join(', ')} onChange={(e) => setS({ ...s, interestOptions: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} />
          </Field>
          <Field label="Background music (loops softly in the venue, visitors can mute)"><MediaPicker value={media.find((m) => m.url === s.bgMusicUrl)?.id} kinds={['other', 'video']} onChange={(m) => setS({ ...s, bgMusicUrl: m?.url })} /></Field>
          <div className="grid grid-cols-2 gap-2">
            {(['website', 'facebook', 'instagram', 'linkedin', 'youtube', 'x'] as const).map((k) => (
              <input key={k} className={inputCls} placeholder={`${k} URL`} value={s.socialLinks?.[k] ?? ''} onChange={(e) => setS({ ...s, socialLinks: { ...(s.socialLinks ?? {}), [k]: e.target.value } })} />
            ))}
          </div>
        </Card>

        <Card className="space-y-3 p-5 xl:col-span-2">
          <div className="font-semibold">Live translation languages</div>
          <p className="text-xs text-neutral-500">Attendees pick one of these on the stage. Captions are translated on-device in Chrome desktop (free), otherwise through the translate edge function.</p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(LANGS).map(([k, v]) => {
              const on = s.translationLanguages.includes(k);
              return (
                <button key={k} onClick={() => setS({ ...s, translationLanguages: on ? s.translationLanguages.filter((x) => x !== k) : [...s.translationLanguages, k] })} className={`rounded-full border px-3 py-1 text-sm ${on ? 'border-brand bg-brand text-white' : 'border-neutral-300'}`}>
                  {v}
                </button>
              );
            })}
          </div>
        </Card>

        {backend.mode === 'demo' && (
          <Card className="flex items-center justify-between gap-3 border-amber-300 bg-amber-50 p-5 xl:col-span-2">
            <div className="text-sm">Demo mode stores everything in this browser. Reset to restore the sample event.</div>
            <Button variant="outline" onClick={() => { if (confirm('Reset all demo data?')) { resetDemo(); location.href = '/'; } }}><RotateCcw size={15} /> Reset demo data</Button>
          </Card>
        )}
      </div>
    </div>
  );
}
