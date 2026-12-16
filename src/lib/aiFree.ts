/**
 * Free image generator used when no AI key is configured (demo mode).
 * Pollinations' public endpoint needs no key but allows only about one image every 45 s per network,
 * so calls are queued and retried after the wait it asks for. An optional Pollinations key
 * (AI studio → "Image key") removes the wait. With Supabase, images come from the `ai` edge function.
 */
let queue: Promise<unknown> = Promise.resolve();
let next = 0;
const KEY_STORE = 've:pollinationsKey';
export const getImageKey = () => localStorage.getItem(KEY_STORE) ?? '';
export const setImageKey = (k: string) => (k ? localStorage.setItem(KEY_STORE, k.trim()) : localStorage.removeItem(KEY_STORE));
export const freeImageGapSeconds = () => (getImageKey() ? 3 : 46);

async function once(prompt: string, width: number, height: number, seed: number, onWait?: (s: number) => void): Promise<Blob> {
  const key = getImageKey();
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${width}&height=${height}&seed=${seed}&nologo=true&model=flux${key ? `&key=${encodeURIComponent(key)}` : ''}`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const wait = next - Date.now();
    if (wait > 0) {
      onWait?.(Math.ceil(wait / 1000));
      await new Promise((r) => setTimeout(r, wait));
    }
    next = Date.now() + freeImageGapSeconds() * 1000;
    let res: Response;
    try {
      res = await fetch(url);
    } catch {
      continue;
    }
    if (res.ok && (res.headers.get('content-type') ?? '').startsWith('image/')) return res.blob();
    let msg = '';
    try {
      msg = (await res.json())?.error?.message ?? '';
    } catch {
      /* not json */
    }
    const retry = Number(msg.match(/retry after (\d+)\s*s/i)?.[1] ?? 0);
    if ([402, 429, 500, 502, 503, 504].includes(res.status)) {
      next = Date.now() + Math.max(retry + 2, freeImageGapSeconds()) * 1000;
      continue;
    }
    throw new Error(msg || `Image service answered ${res.status}`);
  }
  throw new Error('The free image service is busy. Please try again in a few minutes, or add an image key.');
}

export function pollinationsImage(prompt: string, width: number, height: number, seed = Math.floor(Math.random() * 1e6), onWait?: (s: number) => void) {
  const run = queue.then(() => once(prompt, width, height, seed, onWait));
  queue = run.catch(() => undefined);
  return run;
}
