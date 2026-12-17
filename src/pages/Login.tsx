import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { backend } from '../lib/backend';
import { IS_SAAS, leaveEvent } from '../lib/eventScope';
import { useApp, useResolvedUrl } from '../lib/hooks';
import type { Profile } from '../lib/types';
import { track, setTrackerUser } from '../lib/tracker';
import { Badge, Button, Field, inputCls } from '../components/ui';
import { ArrowRight, CalendarDays, Sparkles } from 'lucide-react';

const roleColor = { superadmin: 'red', moderator: 'purple', speaker: 'blue', exhibitor: 'yellow', attendee: 'green' } as const;

export default function Login() {
  const { settings, setMe } = useApp();
  const nav = useNavigate();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [askName, setAskName] = useState(false);
  const [name, setName] = useState('');
  const open = settings?.entry === 'open';
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [demoCode, setDemoCode] = useState<string | undefined>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState<Profile[]>([]);
  const logo = useResolvedUrl(settings?.logoUrl);
  const hero = useResolvedUrl(settings?.heroImageUrl || '/demo/scenes/lobby.jpg');

  useEffect(() => {
    backend.demoAccounts?.().then(setDemo).catch(() => undefined);
  }, []);

  const done = (p: Profile) => {
    setTrackerUser(p.id);
    track('login');
    setMe(p);
    nav('/');
  };

  const start = async (value = email) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await backend.emailLogin(value, askName ? name.trim() : undefined);
      if (r.needsName) {
        setAskName(true);
        return;
      }
      if (r.profile) return done(r.profile);
      if (r.needsCode) {
        setDemoCode(r.demoCode);
        setCode('');
        setStep('code');
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      done(await backend.verifyCode(email, code));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const when = settings?.startsAt ? new Date(settings.startsAt) : null;

  return (
    <main className="grid min-h-full bg-[#fcf9f3] text-stone-900 lg:grid-cols-[56%_44%]">
      <section className="relative isolate flex min-h-[38svh] flex-col justify-between overflow-hidden bg-stone-900 p-6 text-white sm:p-10 lg:min-h-screen lg:p-14">
        {hero && <img src={hero} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover object-[65%_center]" />}
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/95 via-black/15 to-black/35" />
        <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[.22em]">
          {logo ? <img src={logo} alt="" className="h-11 max-w-[40%] rounded bg-white p-1 object-contain" /> : <Sparkles size={21} className="text-amber-200" />}
          Virtual event
        </div>
        <div className="mt-16">
          <div className="mb-4 h-px w-16 bg-amber-200" />
          <h1 className="max-w-xl break-words font-display text-4xl leading-[1.06] sm:text-6xl xl:text-7xl">{settings?.name ?? 'Virtual Event'}</h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-white/90 sm:text-lg">{settings?.tagline}</p>
          {when && !isNaN(when.getTime()) && (
            <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs backdrop-blur">
              <CalendarDays size={14} /> {when.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
            </p>
          )}
        </div>
      </section>
      <section className="flex items-center justify-center px-6 py-8 sm:p-10">
        <div className="w-full max-w-md space-y-5">
          {step === 'email' ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                start();
              }}
            >
              <div>
                <div className="text-xs font-bold uppercase tracking-[.18em] text-brand">Enter the event</div>
                <h2 className="mt-1 font-display text-4xl">Welcome</h2>
                <p className="mt-2 text-sm leading-6 text-stone-600">
                  {open ? 'Enter your email to join the event.' : 'Use the email address you registered with. Only guests on the event list can enter.'}
                </p>
              </div>
              <Field label="Email address">
                <input
                  className={inputCls}
                  required
                  type="email"
                  inputMode="email"
                  autoFocus
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError('');
                  }}
                  autoComplete="email"
                  placeholder="you@company.com"
                />
              </Field>
              {askName && (
                <Field label="Your name">
                  <input className={inputCls} required autoFocus value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="As it should appear to others" />
                </Field>
              )}
              {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
              <Button size="lg" className="w-full" disabled={busy || !email.trim() || (askName && !name.trim())}>
                {busy ? 'Checking…' : 'Enter event'} <ArrowRight size={18} />
              </Button>
              {!open && <p className="text-center text-xs text-stone-500">Not on the list? Please contact the event organiser.</p>}
              {IS_SAAS && (
                <p className="text-center text-xs text-stone-500">
                  Organiser?{' '}
                  <button type="button" className="font-semibold text-brand underline" onClick={() => leaveEvent('/login')}>Log in to manage your event</button>
                </p>
              )}
              {settings?.privacyNotice && <p className="text-[11px] leading-4 text-stone-400">{settings.privacyNotice}</p>}
            </form>
          ) : (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                verify();
              }}
            >
              <div>
                <div className="text-xs font-bold uppercase tracking-[.18em] text-brand">Team sign-in</div>
                <h2 className="mt-1 font-display text-3xl">Check your email</h2>
                <p className="mt-2 text-sm leading-6 text-stone-600">
                  We sent a 6-digit code to <b>{email}</b>. Team accounts confirm with a code for safety.
                </p>
              </div>
              {demoCode && (
                <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  Demo mode sends no email. Your code is <b className="font-mono tracking-widest">{demoCode}</b>
                </p>
              )}
              <Field label="6-digit code">
                <input
                  className={inputCls + ' text-center font-mono text-2xl tracking-[.5em]'}
                  required
                  autoFocus
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.replace(/\D/g, ''));
                    setError('');
                  }}
                />
              </Field>
              {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
              <Button size="lg" className="w-full" disabled={busy || code.length !== 6}>
                {busy ? 'Checking…' : 'Verify and enter'} <ArrowRight size={18} />
              </Button>
              <button type="button" className="w-full text-sm font-semibold text-brand underline underline-offset-4" onClick={() => setStep('email')}>
                Use a different email
              </button>
            </form>
          )}
          {backend.mode === 'demo' && demo.length > 0 && step === 'email' && (
            <details className="rounded-xl border border-stone-200 bg-white" open>
              <summary className="cursor-pointer p-4 text-sm font-semibold">Demo: try one of these emails</summary>
              <div className="max-h-64 overflow-y-auto px-2 pb-2">
                {demo.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    disabled={busy}
                    onClick={() => {
                      setEmail(p.email);
                      start(p.email);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-stone-100"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{p.name}</span>
                      <span className="block truncate text-xs text-stone-500">{p.email}</span>
                    </span>
                    <Badge color={roleColor[p.role]}>{p.status === 'approved' ? p.role : p.status}</Badge>
                  </button>
                ))}
              </div>
              <p className="border-t border-stone-100 p-3 text-xs leading-5 text-stone-500">Demo data stays in this browser. Add more guests in Admin → Users & access.</p>
            </details>
          )}
        </div>
      </section>
    </main>
  );
}
