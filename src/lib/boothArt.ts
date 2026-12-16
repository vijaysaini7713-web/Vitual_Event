import type { Booth, BoothBind, MediaItem } from './types';

/**
 * Generated brand graphics for the booth template's panels, from the booth's name, tagline and colour.
 * Exhibitors can replace any panel with their own artwork (Booth editor → Brand panels).
 */
const esc = (s = '') => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const enc = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
export const BOOTH_COLORS = ['#be185d', '#d97706', '#0891b2', '#7c3aed', '#15803d', '#b91c1c'];

function shade(hex: string, amt: number) {
  const h = hex.replace('#', '');
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return `#${c.map(f).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
const initials = (n: string) => n.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

export function boothColor(b: Booth, index = 0) {
  return b.color || BOOTH_COLORS[index % BOOTH_COLORS.length];
}

function header(b: Booth, col: string) {
  const name = esc(b.name.toUpperCase());
  const fs = Math.min(104, Math.round(2050 / Math.max(10, b.name.length)));
  return enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2000 200">
  <defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="${shade(col, -0.35)}"/><stop offset=".5" stop-color="${col}"/><stop offset="1" stop-color="${shade(col, -0.35)}"/></linearGradient></defs>
  <rect width="2000" height="200" fill="url(#g)"/>
  <rect y="186" width="2000" height="14" fill="#f5d08a"/>
  <circle cx="110" cy="96" r="62" fill="#fff"/><text x="110" y="118" text-anchor="middle" font-family="Arial" font-weight="700" font-size="58" fill="${col}">${initials(b.name)}</text>
  <text x="1080" y="${100 + fs * 0.35}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="${fs}" letter-spacing="6" fill="#fff">${name}</text>
</svg>`);
}

function brand(b: Booth, col: string) {
  const words = esc(b.name).split(' ');
  const lines: string[] = [];
  words.forEach((w) => {
    const last = lines[lines.length - 1];
    if (last && (last + ' ' + w).length <= 12) lines[lines.length - 1] = last + ' ' + w;
    else lines.push(w);
  });
  return enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}"/><stop offset="1" stop-color="${shade(col, -0.55)}"/></linearGradient>
  <pattern id="p" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M20 0L40 20L20 40L0 20Z" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="2"/></pattern></defs>
  <rect width="600" height="900" fill="url(#g)"/><rect width="600" height="900" fill="url(#p)"/>
  <rect x="24" y="24" width="552" height="852" fill="none" stroke="#f5d08a" stroke-opacity=".6" stroke-width="3"/>
  <circle cx="300" cy="220" r="95" fill="#fff"/><text x="300" y="252" text-anchor="middle" font-family="Arial" font-weight="700" font-size="88" fill="${col}">${initials(b.name)}</text>
  ${lines.slice(0, 4).map((l, i) => `<text x="300" y="${430 + i * 70}" text-anchor="middle" font-family="Georgia, serif" font-size="58" fill="#fff">${l}</text>`).join('')}
  <line x1="240" x2="360" y1="${450 + Math.min(4, lines.length) * 70}" y2="${450 + Math.min(4, lines.length) * 70}" stroke="#f5d08a" stroke-width="4"/>
  <text x="300" y="${510 + Math.min(4, lines.length) * 70}" text-anchor="middle" font-family="Arial" font-size="28" letter-spacing="4" fill="#ffffffd0">${esc((b.tagline ?? '').toUpperCase()).slice(0, 26)}</text>
  <text x="300" y="840" text-anchor="middle" font-family="Arial" font-weight="700" font-size="24" letter-spacing="6" fill="#f5d08a">WELCOME</text>
</svg>`);
}

function counter(b: Booth, col: string) {
  return enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 430">
  <rect width="1200" height="430" fill="${col}"/>
  <rect width="1200" height="430" fill="url(#s)"/>
  <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient></defs>
  <circle cx="190" cy="215" r="110" fill="#fff"/><text x="190" y="252" text-anchor="middle" font-family="Arial" font-weight="700" font-size="100" fill="${col}">${initials(b.name)}</text>
  <text x="350" y="200" font-family="Georgia, serif" font-size="${Math.min(84, Math.round(1500 / Math.max(10, b.name.length)))}" fill="#fff">${esc(b.name)}</text>
  <text x="352" y="275" font-family="Arial" font-size="34" letter-spacing="5" fill="#ffffffcc">${esc((b.tagline ?? '').toUpperCase())}</text>
</svg>`);
}

/** The media shown on a bound panel of the booth template for this booth. */
export function boothPanelItem(b: Booth, bind: BoothBind, media: Map<string, MediaItem>, index = 0): MediaItem | undefined {
  const custom = b.slotMedia?.[bind];
  if (custom && media.get(custom)) return media.get(custom);
  const col = boothColor(b, index);
  const mk = (url: string, kind: MediaItem['kind'] = 'image'): MediaItem => ({ id: `${b.id}:${bind}`, name: `${b.name} ${bind}`, kind, url, tags: [], createdAt: '' });
  switch (bind) {
    case 'header':
      return mk(header(b, col));
    case 'brand':
      return b.bannerUrl ? mk(b.bannerUrl) : mk(brand(b, col));
    case 'counter':
      return mk(counter(b, col));
    case 'video': {
      const v = b.videoIds.map((id) => media.get(id)).find(Boolean);
      if (v) return v;
      const img = b.products.find((p) => p.imageUrl)?.imageUrl ?? b.bannerUrl;
      return img ? mk(img) : mk(brand(b, col));
    }
  }
}
