import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { backend } from '../lib/backend';
import { useApp, useResolvedUrl } from '../lib/hooks';
import type { Profile } from '../lib/types';
import { track, setTrackerUser } from '../lib/tracker';
import { Badge, Button, Field, inputCls, Tabs, toast } from '../components/ui';
import { ArrowRight, Sparkles } from 'lucide-react';

const roleColor = { superadmin: 'red', moderator: 'purple', speaker: 'blue', exhibitor: 'yellow', attendee: 'green' } as const;

export default function Login() {
  const { settings, setMe } = useApp();
  const nav = useNavigate();
  const [tab, setTab] = useState<'in' | 'up'>('in');
  const [showDemo, setShowDemo] = useState(backend.mode === 'demo');
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: '', email: '', password: '', company: '', designation: '', city: '', phone: '' });
  const [consent, setConsent] = useState(false);
  const [demo, setDemo] = useState<Profile[]>([]);
  const logo = useResolvedUrl(settings?.logoUrl);
  const hero = useResolvedUrl(settings?.heroImageUrl || '/demo/scenes/lobby.jpg');

  useEffect(() => {
    backend.demoAccounts?.().then(setDemo).catch(() => {
      setShowDemo(false);
      toast('Could not load the demo accounts. Please sign in.', 'error');
    });
  }, []);

  const done = (p: Profile) => {
    setTrackerUser(p.id);
    track('login');
    setMe(p);
    nav('/');
  };

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (tab === 'in') done(await backend.signIn(f.email.trim(), f.password));
      else {
        if (!consent) throw new Error('Please accept the privacy notice to continue.');
        if (!f.name.trim() || !f.email.trim() || f.password.length < 6) throw new Error('Name, email and a 6+ character password are required.');
        done(await backend.signUp({ ...f, name: f.name.trim(), email: f.email.trim() }));
      }
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const guest = demo.find(p => p.role === 'attendee' && p.status === 'approved');
  const enter = async (p: Profile) => {
    if (busy || !backend.demoLogin) return;
    setBusy(true);
    try {
      done(await backend.demoLogin(p.id));
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-full bg-[#fcf9f3] text-stone-900 lg:grid-cols-[56%_44%]">
      <section className="relative isolate flex min-h-[38svh] flex-col justify-between overflow-hidden bg-stone-900 p-6 text-white sm:p-10 lg:min-h-screen lg:p-14">
        {hero && <img src={hero} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover object-[65%_center]" />}
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/95 via-black/15 to-black/35" />
        <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[.22em]">
          {logo ? <img src={logo} alt="" className="h-11 max-w-[40%] rounded bg-white p-1 object-contain" /> : <Sparkles size={21} className="text-amber-200" />}
          Virtual exhibition
        </div>
        <div className="mt-16">
          <div className="mb-4 h-px w-16 bg-amber-200" />
          <h1 className="max-w-xl break-words font-display text-4xl leading-[1.06] sm:text-6xl xl:text-7xl">{settings?.name ?? 'Virtual Event'}</h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-white/90 sm:text-lg">{settings?.tagline}</p>
        </div>
      </section>
      <section className="flex items-center justify-center px-6 py-8 sm:p-10">
        <div className="w-full max-w-md">
          {showDemo ? (
            <div className="space-y-5">
              <div className="text-xs font-bold uppercase tracking-[.18em] text-brand">Event demo</div>
              <h2 className="font-display text-4xl">Explore the expo</h2>
              <p className="text-sm leading-6 text-stone-600">Visit the exhibition hall, meet the makers and send product enquiries.</p>
              <Button size="lg" className="w-full" disabled={!guest || busy} onClick={() => guest && enter(guest)}>
                {busy ? 'Entering…' : 'Enter as attendee'} <ArrowRight size={18} />
              </Button>
              {guest && <p className="text-center text-xs text-stone-600">Visiting as {guest.name} · No password needed</p>}
              <details className="rounded-xl border border-stone-200 bg-white">
                <summary className="cursor-pointer p-4 text-sm font-semibold">Explore other roles</summary>
                <div className="max-h-64 overflow-y-auto px-2 pb-2">
                  {demo.filter(p => p.id !== guest?.id).map(p => (
                    <button key={p.id} disabled={busy} onClick={() => enter(p)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-sm hover:bg-stone-100">
                      <span className="truncate">{p.name}</span>
                      <Badge color={roleColor[p.role]}>{p.status === 'approved' ? p.role : p.status}</Badge>
                    </button>
                  ))}
                </div>
              </details>
              <p className="text-xs leading-5 text-stone-500">Demo data stays in this browser. Open another tab to try a second role.</p>
            </div>
          ) : (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <div className="mb-1">
                <div className="font-display text-2xl">{tab === 'in' ? 'Welcome back' : 'Register for the event'}</div>
                <div className="text-sm text-neutral-500">{tab === 'in' ? 'Sign in to enter the venue' : 'Takes less than a minute'}</div>
              </div>
              <Tabs
                value={tab}
                onChange={setTab}
                tabs={[
                  { id: 'in', label: 'Sign in' },
                  ...(settings?.allowSelfRegister !== false ? [{ id: 'up' as const, label: 'Register' }] : []),
                ]}
              />
              {tab === 'up' && (
                <>
                  <Field label="Full name *">
                    <input required className={inputCls} value={f.name} onChange={set('name')} autoComplete="name" />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Company">
                      <input className={inputCls} value={f.company} onChange={set('company')} autoComplete="organization" />
                    </Field>
                    <Field label="Designation">
                      <input className={inputCls} value={f.designation} onChange={set('designation')} />
                    </Field>
                    <Field label="City">
                      <input className={inputCls} value={f.city} onChange={set('city')} />
                    </Field>
                    <Field label="Mobile">
                      <input className={inputCls} value={f.phone} onChange={set('phone')} autoComplete="tel" />
                    </Field>
                  </div>
                </>
              )}
              <Field label="Email *">
                <input className={inputCls} required type="email" value={f.email} onChange={set('email')} autoComplete="email" />
              </Field>
              <Field label="Password *" hint={backend.mode === 'demo' && tab === 'in' ? 'Demo accounts have no password – use the demo entrance below.' : undefined}>
                <input className={inputCls} required type="password" value={f.password} onChange={set('password')} autoComplete={tab === 'in' ? 'current-password' : 'new-password'} />
              </Field>
              {tab === 'up' && (
                <label className="flex gap-2 rounded-lg bg-neutral-50 p-3 text-xs text-neutral-600">
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />
                  <span>{settings?.privacyNotice}</span>
                </label>
              )}
              <Button className="w-full" size="lg" disabled={busy}>
                {busy ? 'Please wait…' : tab === 'in' ? 'Enter event' : 'Register'}
              </Button>
              {tab === 'up' && settings?.requireApproval && <p className="text-center text-xs text-neutral-500">New registrations are approved by the organiser.</p>}
            </form>
          )}
          {backend.mode === 'demo' && (
            <button type="button" disabled={busy} onClick={() => setShowDemo(!showDemo)} className="mt-6 w-full text-sm font-semibold text-brand underline underline-offset-4">
              {showDemo ? (settings?.allowSelfRegister === false ? 'Sign in' : 'Sign in or register') : 'Back to demo entrance'}
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
