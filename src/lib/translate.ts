import { backend } from './backend';

/* Chrome 138+ desktop ships an on-device Translator API (free, private, fast).
   On other browsers we fall back to the backend (Supabase edge function → Google Translate). */
type T = { translate(s: string): Promise<string> };
declare global {
  interface Window {
    Translator?: {
      availability(o: { sourceLanguage: string; targetLanguage: string }): Promise<string>;
      create(o: { sourceLanguage: string; targetLanguage: string }): Promise<T>;
    };
  }
}

const translators = new Map<string, Promise<T | null>>();
const cache = new Map<string, string>();

/** Call from a click handler so Chrome may download the language pack. */
export async function prepareTranslator(from: string, to: string) {
  if (from === to) return 'same';
  const k = `${from}>${to}`;
  if (!window.Translator) return 'server';
  if (!translators.has(k)) {
    translators.set(
      k,
      (async () => {
        try {
          const opts = { sourceLanguage: from, targetLanguage: to };
          const a = await window.Translator!.availability(opts);
          if (a === 'unavailable') return null;
          return await window.Translator!.create(opts);
        } catch (e) {
          console.warn('Translator unavailable', e);
          return null;
        }
      })(),
    );
  }
  return (await translators.get(k)) ? 'device' : 'server';
}

export async function translateText(text: string, from: string, to: string) {
  if (!text.trim() || from === to) return text;
  const ck = `${from}>${to}|${text}`;
  if (cache.has(ck)) return cache.get(ck)!;
  let out = text;
  const t = await translators.get(`${from}>${to}`);
  if (t) {
    try {
      out = await t.translate(text);
    } catch {
      out = await backend.translate(text, from, to);
    }
  } else out = await backend.translate(text, from, to);
  cache.set(ck, out);
  return out;
}
