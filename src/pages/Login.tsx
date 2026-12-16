import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { backend } from '../lib/backend';
import { useApp, useResolvedUrl } from '../lib/hooks';
import type { Profile } from '../lib/types';
import { track, setTrackerUser } from '../lib/tracker';
import { Badge, Button, Field, inputCls, Tabs, toast } from '../components/ui';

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
    <div className="flex min-h-full flex-col bg-gradient-to-br from-neutral-950 via-neutral-900 to-brand-dark lg:flex-row">
      <div className="flex flex-1 flex-col justify-center p-8 text-white lg:p-16">
        {logo && <img src={logo} alt="" className="mb-6 h-14 w-auto self-start rounded bg-white p-1" />}
        <div className="mb-3 text-xs font-semibold uppercase tracking-[0.3em] text-white/50">Virtual Event</div>
        <h1 className="mb-3 text-4xl font-bold lg:text-6xl">{settings?.name ?? 'Virtual Event'}</h1>
        <p className="max-w-xl text-lg text-white/70">{settings?.tagline}</p>
        {backend.mode === 'demo' && (
          <div className="mt-10 max-w-xl rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="mb-1 text-sm font-semibold">Demo mode – quick login</div>
            <p className="mb-3 text-xs text-white/60">
              Data stays in this browser. Open more tabs and log in as different people (admin, speaker, attendees) to test live presence, raise-hand, pings and the seat map.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {demo.map((p) => (
                <button
                  key={p.id}
                  onClick={async () => done(await backend.demoLogin!(p.id))}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white/10 px-3 py-2 text-left text-sm hover:bg-white/20"
                >
                  <span className="truncate">{p.name}</span>
                  <Badge color={roleColor[p.role]}>{p.status === 'pending' ? 'pending' : p.role}</Badge>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="flex items-center justify-center p-6 lg:w-[480px]">
        <form
          className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-2xl"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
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
