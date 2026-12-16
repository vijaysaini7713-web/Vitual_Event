import { Plus, Save, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { backend } from '../../lib/backend';
import { useApp, useCollection, usePresence } from '../../lib/hooks';
import { Avatar } from '../../components/ui';
import { nowIso } from '../../lib/util';
import { Hand, Sparkles } from 'lucide-react';
import { writeBoothCopy } from '../../lib/ai';
import type { Booth, Product } from '../../lib/types';
import { uid } from '../../lib/util';
import { MediaPicker, MediaThumb } from '../../components/MediaPicker';
import { Badge, Button, Field, inputCls, toast } from '../../components/ui';
import { Card, PageHeader } from './AdminApp';
import { HallLayoutEditor } from './HallLayout';

export default function BoothsPage() {
  const [booths] = useCollection('booths');
  const [leads] = useCollection('leads');
  const [profiles] = useCollection('profiles');
  const nav = useNavigate();
  const create = async () => {
    const b: Booth = { id: uid('booth_'), name: 'New booth', brochureIds: [], videoIds: [], products: [] };
    await backend.put('booths', b);
    nav(`/admin/booths/${b.id}`);
  };
  return (
    <div>
      <PageHeader title="Booths" sub="Exhibitor booths: brochures, videos, products, enquiry form and chat. New booths appear in the exhibition hall automatically.">
        <Button onClick={create}><Plus size={16} /> New booth</Button>
      </PageHeader>
      <div className="px-6 pt-6"><HallLayoutEditor /></div>
      <div className="grid gap-4 p-6 sm:grid-cols-2 xl:grid-cols-3">
        {booths.map((b) => {
          const reps = profiles.filter((p) => p.boothId === b.id);
          return (
            <Card key={b.id} className="cursor-pointer p-4 hover:shadow-md">
              <div onClick={() => nav(`/admin/booths/${b.id}`)}>
                <div className="font-semibold">{b.name}</div>
                <div className="text-sm text-neutral-500">{b.tagline}</div>
                <div className="mt-2 flex flex-wrap gap-1">
                  <Badge color="blue">{b.brochureIds.length} brochures</Badge>
                  <Badge color="purple">{b.videoIds.length} videos</Badge>
                  <Badge color="yellow">{b.products.length} products</Badge>
                  <Badge color="brand">{leads.filter((l) => l.boothId === b.id).length} leads</Badge>
                  {reps.length ? <Badge color="green">{reps.length} rep(s)</Badge> : <Badge color="red">no rep</Badge>}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function IdList({ ids, onChange, kinds, label }: { ids: string[]; onChange: (ids: string[]) => void; kinds: ('pdf' | 'video' | 'image')[]; label: string }) {
  const [media] = useCollection('media');
  return (
    <div className="space-y-2">
      {ids.map((id) => {
        const m = media.find((x) => x.id === id);
        return (
          <div key={id} className="flex items-center gap-2 rounded-lg border p-1.5">
            <MediaThumb item={m} className="h-9 w-14 rounded" />
            <span className="flex-1 truncate text-sm">{m?.name ?? 'missing file'}</span>
            <button onClick={() => onChange(ids.filter((x) => x !== id))} className="rounded p-1 hover:bg-neutral-100"><X size={14} /></button>
          </div>
        );
      })}
      <MediaPicker label={`+ Add ${label}`} kinds={kinds} allowNone={false} onChange={(m) => m && !ids.includes(m.id) && onChange([...ids, m.id])} />
    </div>
  );
}

export function BoothEditor({ boothId }: { boothId?: string }) {
  const params = useParams();
  const id = boothId ?? params.id;
  const { me, settings } = useApp();
  const nav = useNavigate();
  const [booths] = useCollection('booths');
  const [media] = useCollection('media');
  const [scenes] = useCollection('scenes');
  const orig = booths.find((b) => b.id === id);
  const [b, setB] = useState<Booth | null>(null);
  useEffect(() => {
    if (orig && !b) setB(orig);
  }, [orig]);
  if (!b) return <div className="p-8 text-neutral-500">Loading booth…</div>;
  const admin = me?.role === 'superadmin';
  const logoItem = media.find((m) => m.url === b.logoUrl);
  const bannerItem = media.find((m) => m.url === b.bannerUrl);
  const setP = (i: number, p: Partial<Product>) => setB({ ...b, products: b.products.map((x, j) => (j === i ? { ...x, ...p } : x)) });

  const save = async () => {
    try {
      await backend.put('booths', b);
      toast('Booth saved – visitors see it immediately', 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  return (
    <div>
      <PageHeader title={b.name} sub={admin ? 'Booth editor' : 'Your booth – keep it up to date during the event'}>
        {admin && (
          <Button variant="danger" onClick={async () => { if (confirm('Delete booth?')) { await backend.remove('booths', b.id); nav('/admin/booths'); } }}>
            <Trash2 size={15} />
          </Button>
        )}
        <Button onClick={save}><Save size={15} /> Save</Button>
      </PageHeader>
      <div className="grid gap-6 p-6 xl:grid-cols-2">
        <LiveVisitors boothId={b.id} boothName={b.name} />
        <Card className="space-y-3 p-5">
          <Field label="Booth name"><input className={inputCls} value={b.name} onChange={(e) => setB({ ...b, name: e.target.value })} /></Field>
          <Field label="Tagline"><input className={inputCls} value={b.tagline ?? ''} onChange={(e) => setB({ ...b, tagline: e.target.value })} /></Field>
          <Field label="About">
            <textarea rows={5} className={inputCls} value={b.description ?? ''} onChange={(e) => setB({ ...b, description: e.target.value })} />
            <button
              type="button"
              className="mt-1 inline-flex items-center gap-1 rounded-full bg-fuchsia-50 px-2.5 py-1 text-xs font-semibold text-fuchsia-700 hover:bg-fuchsia-100"
              onClick={async () => {
                toast('Writing…');
                setB({ ...b, description: await writeBoothCopy(b, settings?.name) });
              }}
            >
              <Sparkles size={12} /> Write with AI
            </button>
          </Field>
          <Field label="Logo"><MediaPicker value={logoItem?.id} kinds={['image']} onChange={(m) => setB({ ...b, logoUrl: m?.url })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Brand colour">
              <div className="flex gap-2">
                <input type="color" value={b.color ?? '#be185d'} onChange={(e) => setB({ ...b, color: e.target.value })} className="h-10 w-14 rounded border" />
                <input className={inputCls} value={b.color ?? ''} placeholder="#be185d" onChange={(e) => setB({ ...b, color: e.target.value })} />
              </div>
            </Field>
            <Field label="3D booth view">
              <select className={inputCls} value={b.sceneId ?? ''} onChange={(e) => setB({ ...b, sceneId: e.target.value || undefined })}>
                <option value="">Standard booth (template)</option>
                {scenes.filter((x) => x.id !== 'booth_template').map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Banner image (top of the booth window)"><MediaPicker value={bannerItem?.id} fallbackUrl={b.bannerUrl} kinds={['image']} onChange={(m) => setB({ ...b, bannerUrl: m?.url })} /></Field>
        </Card>
        <Card className="space-y-3 p-5 xl:col-span-2">
          <div className="font-semibold">Brand panels in the 3D booth</div>
          <p className="text-xs text-neutral-500">Leave empty to auto-generate from the booth name, tagline and colour. Upload your own artwork to replace a panel.</p>
          <div className="grid gap-3 md:grid-cols-4">
            {([['header', 'Header / fascia (10:1)'], ['brand', 'Side brand panel (2:3)'], ['video', 'Video wall (16:9)'], ['counter', 'Counter front (3:1)']] as const).map(([k, label]) => (
              <Field key={k} label={label}>
                <MediaPicker value={b.slotMedia?.[k]} kinds={k === 'video' ? ['video', 'image'] : ['image']} label="Auto" onChange={(m) => setB({ ...b, slotMedia: { ...(b.slotMedia ?? {}), [k]: m?.id } })} />
              </Field>
            ))}
          </div>
          <Button size="sm" variant="outline" onClick={() => window.open(`/event/booth/${b.id}`, '_blank')}>Preview 3D booth</Button>
        </Card>
        <Card className="space-y-4 p-5">
          <Field label="Company brochures (PDF)"><IdList ids={b.brochureIds} kinds={['pdf']} label="brochure" onChange={(brochureIds) => setB({ ...b, brochureIds })} /></Field>
          <Field label="Company videos"><IdList ids={b.videoIds} kinds={['video']} label="video" onChange={(videoIds) => setB({ ...b, videoIds })} /></Field>
        </Card>
        <Card className="space-y-3 p-5 xl:col-span-2">
          <div className="flex items-center justify-between">
            <div className="font-semibold">Products</div>
            <Button size="sm" variant="outline" onClick={() => setB({ ...b, products: [...b.products, { id: uid('p_'), name: 'New product' }] })}><Plus size={14} /> Add product</Button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {b.products.map((p, i) => (
              <div key={p.id} className="space-y-2 rounded-xl border p-3">
                <div className="flex gap-2">
                  <input className={inputCls} value={p.name} onChange={(e) => setP(i, { name: e.target.value })} />
                  <input className={inputCls + ' w-32'} placeholder="Price" value={p.price ?? ''} onChange={(e) => setP(i, { price: e.target.value })} />
                  <button onClick={() => setB({ ...b, products: b.products.filter((_, j) => j !== i) })} className="rounded p-2 text-red-600 hover:bg-red-50"><Trash2 size={15} /></button>
                </div>
                <MediaPicker value={media.find((m) => m.url === p.imageUrl)?.id} kinds={['image']} label="Product photo" onChange={(m) => setP(i, { imageUrl: m?.url })} />
                <input className={inputCls} placeholder="Short description" value={p.description ?? ''} onChange={(e) => setP(i, { description: e.target.value })} />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

/** Who is inside this booth right now – exhibitors can greet them instantly. */
function LiveVisitors({ boothId, boothName }: { boothId: string; boothName: string }) {
  const { me } = useApp();
  const presence = usePresence();
  const [events] = useCollection('events');
  const visitors = presence.filter((p) => p.location === `booth:${boothId}`);
  const today = new Set(events.filter((e) => e.type === 'open_booth' && e.targetId === boothId && e.at.slice(0, 10) === nowIso().slice(0, 10)).map((e) => e.userId)).size;
  const sayHi = async (userId: string, name: string) => {
    if (!me) return;
    await backend.put('chat', {
      id: uid('c_'), room: `booth:${boothId}:${userId}`, userId: me.id, name: me.name, role: me.role, createdAt: nowIso(),
      text: `Hi ${name.split(' ')[0]}! 👋 I'm ${me.name.split(' ')[0]} from ${boothName}. How can I help you?`,
    });
    toast(`Message sent to ${name} – continue in Visitor chats`, 'success');
  };
  return (
    <Card className="p-5 xl:col-span-2">
      <div className="mb-3 flex items-center gap-2">
        <span className="relative flex h-2.5 w-2.5"><span className="absolute h-full w-full animate-ping rounded-full bg-emerald-400" /><span className="relative h-2.5 w-2.5 rounded-full bg-emerald-500" /></span>
        <div className="flex-1 font-semibold">Visitors at your booth right now ({visitors.length})</div>
        <span className="text-xs text-neutral-500">{today} unique visitors today</span>
      </div>
      {!visitors.length ? <div className="text-sm text-neutral-400">Nobody inside right now. Visitors appear here live the moment they open your booth.</div> : (
        <div className="flex flex-wrap gap-2">
          {visitors.map((v) => (
            <div key={v.userId} className="flex items-center gap-2 rounded-full border py-1 pl-1 pr-1.5">
              <Avatar name={v.name} id={v.userId} size={28} />
              <span className="text-sm">{v.name}</span>
              <span className="text-xs text-neutral-400">{v.company}</span>
              <Button size="sm" variant="success" onClick={() => sayHi(v.userId, v.name)}><Hand size={13} /> Say hi</Button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
