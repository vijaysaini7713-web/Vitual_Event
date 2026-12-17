import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { backend } from './lib/backend';
import { EVENT_ID, IS_SAAS } from './lib/eventScope';
import { AppContext } from './lib/hooks';
import type { EventSettings, Profile } from './lib/types';
import { setTrackerUser, track } from './lib/tracker';
import { darken, hexToRgbTriplet, isStaff } from './lib/util';
import { Toaster, toast } from './components/ui';
import Login from './pages/Login';
import EventApp from './pages/attendee/EventApp';
const StagePage = lazy(() => import('./stage/StagePage'));
const AdminApp = lazy(() => import('./pages/admin/AdminApp'));
import Certificate from './pages/attendee/Certificate';

function Gate({ me, children }: { me: Profile; children: React.ReactNode }) {
  if (me.status === 'pending')
    return (
      <Centered title="Registration received ✅">
        Your registration is waiting for approval from the organiser. This page will open automatically once you are approved.
      </Centered>
    );
  if (me.status === 'blocked') return <Centered title="Access blocked">Please contact the event organiser.</Centered>;
  return <>{children}</>;
}

function Centered({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center bg-neutral-950 p-6 text-center text-white">
      <div className="max-w-md">
        <h1 className="mb-2 text-2xl font-semibold">{title}</h1>
        <p className="text-white/70">{children}</p>
      </div>
    </div>
  );
}

function EventShell() {
  const [me, setMe] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<EventSettings | null>(null);
  const [ready, setReady] = useState(false);
  const nav = useNavigate();

  useEffect(() => {
    (async () => {
      try {
        setSettings(await backend.get('settings', 'main'));
        const id = await backend.getSessionUserId();
        if (id) setMe(await backend.get('profiles', id));
      } catch (e) {
        console.warn(e);
      } finally {
        setReady(true);
      }
    })();
    return backend.subscribe('settings', (c) => c.kind === 'upsert' && setSettings(c.item));
  }, []);

  // live approval / block / role changes for the logged-in user
  useEffect(() => {
    if (!me) return;
    setTrackerUser(me.id);
    return backend.subscribe('profiles', (c) => {
      if (c.kind === 'upsert' && c.item.id === me.id) {
        if (c.item.status !== me.status && c.item.status === 'approved') toast('You are approved. Welcome!', 'success');
        setMe(c.item);
      }
    });
  }, [me?.id, me?.status]);

  useEffect(() => {
    if (!settings) return;
    document.documentElement.style.setProperty('--brand', hexToRgbTriplet(settings.brandColor));
    document.documentElement.style.setProperty('--brand-dark', darken(settings.brandColor));
    document.title = settings.name;
  }, [settings]);

  const logout = useCallback(
    async (reason?: string) => {
      track('logout', { meta: reason ? { reason } : undefined });
      await backend.signOut();
      setTrackerUser(null);
      setMe(null);
      nav('/');
      if (reason) toast(reason, 'error');
    },
    [nav],
  );

  if (!ready) return <div className="flex h-full items-center justify-center bg-neutral-950 text-white/60">Loading…</div>;

  if (IS_SAAS && !settings)
    return (
      <Centered title="Event not found">
        This event link does not exist or was removed. <a className="underline" href="/" onClick={() => sessionStorage.removeItem('ve:tabEvent')}>Go to the home page</a>
      </Centered>
    );

  const home = me ? (isStaff(me.role) ? '/admin' : me.role === 'exhibitor' ? '/admin/booth' : '/event') : '/';

  return (
    <AppContext.Provider value={{ me, settings, setMe, logout }}>
      <Toaster />
      <Suspense fallback={<div className="flex h-full items-center justify-center bg-neutral-950 text-white/60">Loading…</div>}>
      <Routes>
        <Route path="/" element={me ? <Navigate to={home} replace /> : <Login />} />
        {/* entry links per event: /e/<eventId> (the event is picked up in lib/eventScope.ts) */}
        <Route path="/e/:eventId" element={<Navigate to="/" replace />} />
        <Route path="/event" element={me ? <Gate me={me}><EventApp /></Gate> : <Navigate to="/" />} />
        <Route path="/event/booth/:boothId" element={me ? <Gate me={me}><EventApp /></Gate> : <Navigate to="/" />} />
        <Route path="/event/:sceneId" element={me ? <Gate me={me}><EventApp /></Gate> : <Navigate to="/" />} />
        <Route path="/stage/:sessionId" element={me ? <Gate me={me}><StagePage /></Gate> : <Navigate to="/" />} />
        <Route path="/certificate/:sessionId" element={me ? <Certificate /> : <Navigate to="/" />} />
        <Route path="/admin/*" element={me && (isStaff(me.role) || me.role === 'exhibitor') ? <Gate me={me}><AdminApp /></Gate> : <Navigate to="/" />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
      </Suspense>
    </AppContext.Provider>
  );
}

const PlatformApp = lazy(() => import('./pages/platform/PlatformApp'));

/** SaaS mode: the site root is the platform; inside /e/<event> it is that event. Demo mode: always an event. */
export default function App() {
  if (IS_SAAS && !EVENT_ID)
    return (
      <Suspense fallback={<div className="flex h-full items-center justify-center text-neutral-500">Loading…</div>}>
        <PlatformApp />
      </Suspense>
    );
  return <EventShell />;
}
