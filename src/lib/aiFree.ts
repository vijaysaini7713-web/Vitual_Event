/**
 * Free image generator used when no AI key is configured (demo mode).
 * Pollinations' public endpoint needs no key but allows roughly one request every 15 s per visitor,
 * so calls are queued and retried. With Supabase, images come from the `ai` edge function instead.
 */
let queue: Promise<unknown> = Promise.resolve();
let last = 0;
const GAP = 16_000;

async function once(prompt: string, width: number, height: number, seed: number): Promise<Blob> {
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${width}&height=${height}&seed=${seed}&nologo=true&model=flux`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = last + GAP - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    let res: Response;
    try {
      res = await fetch(url);
    } catch {
      continue;
    }
    if (res.ok && (res.headers.get('content-type') ?? '').startsWith('image/')) return res.blob();
    if (res.status !== 429 && res.status < 500) throw new Error(`Image service answered ${res.status}`);
  }
  throw new Error('The free image service is busy. Please try again in a minute.');
}

export function pollinationsImage(prompt: string, width: number, height: number, seed = Math.floor(Math.random() * 1e6)) {
  const run = queue.then(() => once(prompt, width, height, seed));
  queue = run.catch(() => undefined);
  return run;
}
