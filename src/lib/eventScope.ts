/**
 * Which event this browser tab is in. One platform runs many events side by side;
 * every collection (settings, scenes, booths, people…) belongs to exactly one event.
 *
 * Links: https://<site>/e/<eventId>  (or ?event=<eventId>). The choice is remembered per tab.
 */
const TAB_KEY = 've:tabEvent';
const LAST_KEY = 've:lastEvent';

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'event';

function fromUrl(): string | null {
  const m = location.pathname.match(/^\/e\/([a-z0-9-]+)\/?/i);
  if (m) return m[1].toLowerCase();
  const q = new URLSearchParams(location.search).get('event');
  return q ? slugify(q) : null;
}

/**
 * SaaS mode (an online database is configured): the site root is the platform (landing page, organiser
 * accounts); a tab is inside an event only after opening /e/<event> or "Manage" from My events.
 * Demo mode: everything is an event, the first one is "main".
 */
export const IS_SAAS = !!(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);

function detect(): string {
  const id = fromUrl() || sessionStorage.getItem(TAB_KEY) || (IS_SAAS ? '' : localStorage.getItem(LAST_KEY) || 'main');
  if (id) {
    sessionStorage.setItem(TAB_KEY, id);
    localStorage.setItem(LAST_KEY, id);
  }
  return id;
}

/** The event of this tab (fixed for the lifetime of the page). Empty on the platform pages (SaaS mode). */
export const EVENT_ID = detect();

/** Leave the event and go to a platform page such as /account (full reload). */
export function leaveEvent(path = '/account') {
  sessionStorage.removeItem(TAB_KEY);
  location.assign(path);
}

/** Move this tab to another event (full reload so every cache and channel starts clean). */
export function switchEvent(id: string, path = '/') {
  sessionStorage.setItem(TAB_KEY, id);
  localStorage.setItem(LAST_KEY, id);
  location.assign(path);
}

/** Shareable entry link for an event. */
export const eventLink = (id: string) => `${location.origin}/e/${id}`;
