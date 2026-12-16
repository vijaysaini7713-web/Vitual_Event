import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { backend } from '../lib/backend';
import { useApp, useResolvedUrl } from '../lib/hooks';
import type { Profile } from '../lib/types';
import { track, setTrackerUser } from '../lib/tracker';
import { Badge, Button, Field, inputCls, Tabs, toast } from '../components/ui';
import { Captions, Hand, Languages, Mic2, Sparkles, Store } from 'lucide-react';

const roleColor = { superadmin: 'red', moderator: 'purple', speaker: 'blue', exhibitor: 'yellow', attendee: 'green' } as const;

export default function Login() {
  const { settings, setMe } = useApp();
  const nav = useNavigate();
  const [tab, setTab] = useState<'in' | 'up'>('in');
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: '', email: '', password: '', company: '', designation: '', city: '', phone: '' });
  const [consent, setConsent] = useState(false);
  const [demo, setDemo] = useState<Profile[]>([]);
  const logo = useResolvedUrl(settings?.logoUrl);
  const hero = useResolvedUrl(settings?.heroImageUrl || '/demo/scenes/lobby.jpg');

  useEffect(() => {
    backend.demoAccounts?.().then(setDemo);
  }, []);

  const done = (p: Profile) => {
    setTrackerUser(p.id);
    track('login');
    setMe(p);
    nav('/');
  };

  const submit = async () => {
    setBusy(true);
    try {
      if (tab === 'in') done(await backend.signIn(f.email, f.password));
      else {
        if (!consent) throw new Error('Please accept the privacy notice to continue.');
        if (!f.name.trim() || !f.email.trim() || f.password.length < 6) throw new Error('Name, email and a 6+ character password are required.');
        done(await backend.signUp(f));
      }
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <div className="relative flex min-h-full flex-col overflow-hidden bg-neutral-950 lg:flex-row">
      {hero && <img src={hero} alt="" className="absolute inset-0 h-full w-full scale-105 object-cover" />}
      <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/65 to-black/30" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
      <div className="relative flex flex-1 animate-fadeup flex-col justify-center p-8 text-white lg:p-16">
        <div className="mb-8 flex items-center gap-3">
          {logo ? <img src={logo} alt="" className="h-12 w-auto rounded-lg bg-white p-1" /> : <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand shadow-lg shadow-brand/40"><Sparkles size={22} /></span>}
          <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.25em] text-white/80 backdrop-blur">Virtual Event</span>
        </div>
        <h1 className="max-w-3xl font-display text-5xl leading-[1.05] text-shadow lg:text-7xl">{settings?.name ?? 'Virtual Event'}</h1>
        <p className="mt-4 max-w-xl text-lg text-white/75 lg:text-xl">{settings?.tagline}</p>
        <div className="mt-8 flex max-w-2xl flex-wrap gap-2">
          {[
            [Store, '3D expo & booths'],
            [Mic2, 'Live stage – no Zoom'],
            [Hand, 'Raise hand & speak'],
            [Languages, 'Live translation'],
            [Captions, 'Live captions'],
          ].map(([Icon, label]) => {
            const I = Icon as typeof Store;
            return (
              <span key={label as string} className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-sm text-white/85 backdrop-blur">
                <I size={14} /> {label as string}
              </span>
            );
          })}
        </div>
        {backend.mode === 'demo' && (
          <div className="glass mt-10 max-w-2xl rounded-3xl p-5">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold">Try the demo – one click login</div>
              <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-black">DEMO</span>
            </div>
            <p className="mb-4 mt-1 text-xs text-white/60">
              Open several tabs in this browser and log in as different people (admin, speaker, attendees) to see presence, raise-hand, pings and the seat map live.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {demo.map((p) => (
                <button
                  key={p.id}
                  onClick={async () => done(await backend.demoLogin!(p.id))}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left text-sm transition hover:border-white/40 hover:bg-white/15"
                >
                  <span className="truncate">{p.name}</span>
                  <Badge color={roleColor[p.role]}>{p.status === 'pending' ? 'pending' : p.role}</Badge>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="relative flex items-center justify-center p-6 lg:w-[500px] lg:pr-12">
        <form
          className="w-full max-w-md animate-fadeup space-y-3 rounded-3xl bg-white/95 p-7 shadow-2xl backdrop-blur-xl"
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
                <input className={inputCls} value={f.name} onChange={set('name')} autoComplete="name" />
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
            <input className={inputCls} type="email" value={f.email} onChange={set('email')} autoComplete="email" />
          </Field>
          <Field label="Password *" hint={backend.mode === 'demo' && tab === 'in' ? 'Demo accounts have no password – use quick login on the left.' : undefined}>
            <input className={inputCls} type="password" value={f.password} onChange={set('password')} autoComplete={tab === 'in' ? 'current-password' : 'new-password'} />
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
      </div>
    </div>
  );
}
