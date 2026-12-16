import { ArrowDown, ArrowUp, LayoutGrid, Minus, Plus, Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { backend } from '../../lib/backend';
import { useCollection, useMediaMap } from '../../lib/hooks';
import { boothColor, boothPanelItem } from '../../lib/boothArt';
import { defaultLayout, hallPages, HALL_BG, MAX_PER_ROW, orderedBooths, placeBooths, rowsFor } from '../../lib/hall';
import type { Booth, BoothLayout, Scene } from '../../lib/types';
import { nowIso } from '../../lib/util';
import { SceneCanvas } from '../../components/SceneCanvas';
import { Badge, Button, cx, toast } from '../../components/ui';
import { Card } from './AdminApp';

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white px-3 py-2">
      <span className="text-sm font-medium">{label}</span>
      <span className="flex items-center gap-2">
        <button type="button" className="rounded-lg border p-1.5 disabled:opacity-30" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Fewer in ${label}`}>
          <Minus size={14} />
        </button>
        <span className="w-6 text-center font-semibold tabular-nums">{value}</span>
        <button type="button" className="rounded-lg border p-1.5 disabled:opacity-30" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`More in ${label}`}>
          <Plus size={14} />
        </button>
      </span>
    </div>
  );
}

/**
 * Exhibition hall layout: how many booths stand in the front and back row, and in which order.
 * Touch areas, spotlights, names and screens follow automatically.
 */
export function HallLayoutEditor() {
  const [scenes] = useCollection('scenes');
  const [booths] = useCollection('booths');
  const media = useMediaMap();
  const halls = scenes.filter((s) => s.boothLayout);
  const [hallId, setHallId] = useState<string>('');
  const hall = halls.find((s) => s.id === hallId) ?? halls[0];
  const [layout, setLayout] = useState<BoothLayout>(defaultLayout());
  const [page, setPage] = useState(0);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (hall?.boothLayout && !dirty) setLayout(hall.boothLayout);
  }, [hall?.id, hall?.updatedAt]);

  const ordered = useMemo(() => orderedBooths(booths, layout), [booths, layout]);
  const rows = rowsFor(layout, ordered.length);
  const pages = hallPages(ordered, layout);
  const pg = Math.min(page, pages - 1);
  const placements = useMemo(() => placeBooths(ordered, layout, pg, (b, i) => boothColor(b, i)), [ordered, layout, pg]);

  const change = (l: BoothLayout) => {
    setLayout(l);
    setDirty(true);
  };
  const move = (id: string, dir: -1 | 1) => {
    const ids = ordered.map((b) => b.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    change({ ...layout, order: ids });
  };
  const save = async () => {
    if (!hall) return;
    await backend.put('scenes', { ...hall, boothLayout: { ...layout, order: ordered.map((b) => b.id) }, updatedAt: nowIso() });
    setDirty(false);
    toast('Hall layout saved – visitors see it straight away', 'success');
  };
  const enable = async (s: Scene) => {
    await backend.put('scenes', { ...s, backgroundUrl: HALL_BG, backgroundKind: 'image', boothLayout: defaultLayout(), hotspots: s.hotspots.filter((h) => !(h.style === 'area' && h.action.type === 'booth')), slots: [], updatedAt: nowIso() });
    toast(`${s.name} now arranges booths automatically`, 'success');
  };

  if (!hall) {
    const candidate = scenes.find((s) => s.id === 'hall') ?? scenes.find((s) => s.hotspots.some((h) => h.action.type === 'booth'));
    return (
      <Card className="p-5">
        <div className="flex items-center gap-2 font-semibold"><LayoutGrid size={18} /> Exhibition hall layout</div>
        <p className="mt-1 text-sm text-neutral-500">Arrange booths automatically in a front and back row with 3D booths, names and spotlights.</p>
        {candidate && <Button className="mt-3" onClick={() => enable(candidate)}>Use automatic rows in “{candidate.name}”</Button>}
      </Card>
    );
  }

  const rowOf = (i: number) => {
    const k = i % rows.perPage;
    return { page: Math.floor(i / rows.perPage), row: k < rows.front ? 'Front' : 'Back', n: k < rows.front ? k + 1 : k - rows.front + 1 };
  };

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div>
          <div className="flex items-center gap-2 font-semibold"><LayoutGrid size={18} /> Exhibition hall layout</div>
          <p className="text-sm text-neutral-500">Set how many booths stand in each row. Touch areas, booth names, screens and spotlights follow automatically.</p>
        </div>
        <div className="flex items-center gap-2">
          {halls.length > 1 && (
            <select className="rounded-lg border px-2 py-1.5 text-sm" value={hall.id} onChange={(e) => setHallId(e.target.value)}>
              {halls.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          <Button onClick={save} disabled={!dirty}><Save size={15} /> Save layout</Button>
        </div>
      </div>
      <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-2">
          <div className="relative aspect-video overflow-hidden rounded-xl bg-black">
            <SceneCanvas
              scene={hall}
              media={media}
              fit="contain"
              hall={{ placements, page: pg, pages, onPage: setPage, screenItem: (b: Booth) => boothPanelItem(b, 'brand', media, ordered.indexOf(b)) }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
            <Badge color="blue">{ordered.length} booths</Badge>
            <Badge color="purple">{rows.perPage} per hall view</Badge>
            <Badge color={pages > 1 ? 'yellow' : 'green'}>{pages} hall view{pages > 1 ? 's' : ''}</Badge>
            {pages > 1 && <span>Visitors move between hall views with the arrows. Previewing view {pg + 1}.</span>}
          </div>
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-neutral-100 p-1 text-sm font-medium">
            {(['auto', 'manual'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={cx('rounded-lg py-1.5', layout.mode === m ? 'bg-white shadow' : 'text-neutral-500')}
                onClick={() => change({ ...layout, mode: m })}
              >
                {m === 'auto' ? 'Automatic (up to 10)' : 'Set rows myself'}
              </button>
            ))}
          </div>
          {layout.mode === 'manual' ? (
            <div className="space-y-2">
              <Stepper label="Front row" value={layout.front} min={1} max={MAX_PER_ROW} onChange={(n) => change({ ...layout, front: n })} />
              <Stepper label="Back row" value={layout.back} min={0} max={MAX_PER_ROW} onChange={(n) => change({ ...layout, back: n })} />
              <div className="flex flex-wrap gap-1">
                {[[5, 5], [6, 4], [4, 6], [6, 5], [4, 4], [3, 3]].map(([f, b]) => (
                  <button key={`${f}-${b}`} type="button" className="rounded-full border px-2.5 py-1 text-xs hover:bg-neutral-50" onClick={() => change({ ...layout, mode: 'manual', front: f, back: b })}>
                    {f} + {b}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="rounded-xl bg-neutral-50 p-3 text-xs leading-5 text-neutral-600">
              Up to 5 booths go in one row; more are split across the front and back row (up to 10 per hall view). Extra booths open in the next hall view.
            </p>
          )}
          <div>
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">Booth order</div>
            <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
              {ordered.map((b, i) => {
                const r = rowOf(i);
                return (
                  <div key={b.id} className="flex items-center gap-2 rounded-lg border bg-white px-2 py-1.5 text-sm">
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: boothColor(b, i) }} />
                    <span className="min-w-0 flex-1 truncate">{b.name}</span>
                    <span className="shrink-0 text-[10px] text-neutral-500">{pages > 1 ? `View ${r.page + 1} · ` : ''}{r.row} {r.n}</span>
                    <button type="button" className="rounded p-0.5 hover:bg-neutral-100 disabled:opacity-30" disabled={i === 0} onClick={() => move(b.id, -1)} aria-label={`Move ${b.name} up`}><ArrowUp size={14} /></button>
                    <button type="button" className="rounded p-0.5 hover:bg-neutral-100 disabled:opacity-30" disabled={i === ordered.length - 1} onClick={() => move(b.id, 1)} aria-label={`Move ${b.name} down`}><ArrowDown size={14} /></button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
