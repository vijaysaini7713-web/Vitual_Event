/**
 * Exhibition hall with any number of booths.
 * The hall and one booth (per row and position) are pre-rendered in Blender from the same camera
 * (docs/blender/hall2.py). Booths are placed in a front and a back row, tinted with their brand
 * colour, and get their name on the header and their banner on the screen. Touch areas follow
 * automatically, so adding or removing a booth never needs manual touch-point work.
 */
import RAW from './hallLayout.json';
import type { Booth, BoothLayout, Pt } from './types';

type Quad = [Pt, Pt, Pt, Pt];
interface SpriteMeta {
  row: 'front' | 'back';
  x: number;
  box: number[]; // x0 y0 x1 y1 (% of the frame)
  hit: number[];
  base: number[];
  header: number[][];
  screen: number[][];
}
const SPRITES = (RAW as unknown as { sprites: Record<string, SpriteMeta> }).sprites;

export const HALL_BG = '/demo/hall/hall_empty.jpg';
export const MAX_PER_ROW = 6;

export interface HallBooth {
  booth: Booth;
  index: number; // position in the overall booth order (for default colours)
  row: 'front' | 'back';
  color: string;
  mirrored: boolean;
  sprite: string; // /demo/hall/<key>_color.webp
  mask: string;
  box: { x: number; y: number; w: number; h: number }; // % of the scene
  hit: { x: number; y: number; w: number; h: number }; // centre x/y + size, like hotspots
  base: Pt; // front edge of the booth on the floor
  header: Quad;
  screen: Quad;
}

const rowMeta = (row: 'front' | 'back') => {
  const a = SPRITES[`${row}_0`];
  const b = SPRITES[`${row}_125`];
  return { perMetre: (b.base[0] - a.base[0]) / 12.5 };
};

/** Booth centres (metres) for n booths in a row – the same rule the renders were made with. */
export function rowXs(n: number) {
  const s = Math.max(4.75, Math.min(5.8, 28 / Math.max(n, 1)));
  return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * s);
}

const RENDERED = [0, 2.5, 5, 7.5, 10, 12.5];

export const defaultLayout = (): BoothLayout => ({ mode: 'auto', front: 5, back: 5 });

/** How many booths go in each row of one hall page. */
export function rowsFor(layout: BoothLayout | undefined, count: number) {
  const l = layout ?? defaultLayout();
  if (l.mode === 'manual') {
    const front = Math.max(1, Math.min(MAX_PER_ROW, l.front));
    const back = Math.max(0, Math.min(MAX_PER_ROW, l.back));
    return { front, back, perPage: front + back };
  }
  const k = Math.min(count, 10);
  const front = k <= 5 ? Math.max(k, 1) : Math.ceil(k / 2);
  return { front, back: Math.max(0, k - front), perPage: 10 };
}

export function orderedBooths(booths: Booth[], layout?: BoothLayout) {
  const order = layout?.order ?? [];
  const known = order.map((id) => booths.find((b) => b.id === id)).filter(Boolean) as Booth[];
  const rest = booths.filter((b) => !order.includes(b.id)).sort((a, b) => a.name.localeCompare(b.name));
  return [...known, ...rest];
}

export function hallPages(booths: Booth[], layout?: BoothLayout) {
  const { perPage } = rowsFor(layout, booths.length);
  return Math.max(1, Math.ceil(booths.length / perPage));
}

const mirrorPt = (p: number[]): Pt => ({ x: 100 - p[0], y: p[1] });
const pt = (p: number[]): Pt => ({ x: p[0], y: p[1] });

/** Placements for one page of the hall, back row first (so the front row draws on top). */
export function placeBooths(all: Booth[], layout: BoothLayout | undefined, page: number, colorOf: (b: Booth, i: number) => string): HallBooth[] {
  const booths = orderedBooths(all, layout);
  const { front, back, perPage } = rowsFor(layout, booths.length);
  const start = page * perPage;
  const onPage = booths.slice(start, start + perPage);
  const rows: ['front' | 'back', Booth[]][] = [
    ['back', onPage.slice(front, front + back)],
    ['front', onPage.slice(0, front)],
  ];
  const out: HallBooth[] = [];
  for (const [row, list] of rows) {
    const xs = rowXs(list.length);
    const { perMetre } = rowMeta(row);
    list.forEach((booth, i) => {
      const x = xs[i];
      const ax = Math.abs(x);
      const rx = RENDERED.reduce((best, r) => (Math.abs(r - ax) < Math.abs(best - ax) ? r : best), 0);
      const key = `${row}_${Math.round(rx * 10)}`;
      const m = SPRITES[key];
      const mirrored = x < -0.01;
      const shift = perMetre * (x - (mirrored ? -rx : rx));
      const fix = (q: Pt): Pt => ({ x: q.x + shift, y: q.y });
      const quad = (c: number[][]): Quad =>
        (mirrored ? [mirrorPt(c[1]), mirrorPt(c[0]), mirrorPt(c[3]), mirrorPt(c[2])] : c.map(pt)).map(fix) as Quad;
      const [bx0, by0, bx1, by1] = m.box;
      const [hx0, hy0, hx1, hy1] = m.hit;
      const box = mirrored ? { x: 100 - bx1, y: by0, w: bx1 - bx0, h: by1 - by0 } : { x: bx0, y: by0, w: bx1 - bx0, h: by1 - by0 };
      box.x += shift;
      const hitX0 = (mirrored ? 100 - hx1 : hx0) + shift;
      const index = start + (row === 'front' ? i : front + i);
      out.push({
        booth,
        index,
        row,
        color: colorOf(booth, index),
        mirrored,
        sprite: `/demo/hall/${key}_color.webp`,
        mask: `/demo/hall/${key}_mask.webp`,
        box,
        hit: { x: hitX0 + (hx1 - hx0) / 2, y: (hy0 + hy1) / 2, w: hx1 - hx0, h: hy1 - hy0 },
        base: fix(mirrored ? mirrorPt(m.base) : pt(m.base)),
        header: quad(m.header),
        screen: quad(m.screen),
      });
    });
  }
  return out;
}
