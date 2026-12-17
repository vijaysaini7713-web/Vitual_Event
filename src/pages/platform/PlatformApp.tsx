import type { User } from '@supabase/supabase-js';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { ArrowRight, Bot, Building2, Globe2, Languages, Mic2, Palette, Radio, Sparkles, Users, Wand2 } from 'lucide-react';
import { platform } from '../../lib/platform';
import { Button, Field, inputCls, toast, Toaster } from '../../components/ui';
export const PLATFORM_NAME = (import.meta.env.VITE_PLATFORM_NAME as string | undefined) || 'Virtual Event Studio';
const Account = lazy(() => import('./Account'));
const Owner = lazy(() => import('./Owner'));

const DEMO_EVENT = (import.meta.env.VITE_DEMO_EVENT as string | undefined) || 'craft-expo';

function Brand({ dark = false }: { dark?: boolean }) {
  return (
    <Link to="/" className={`flex items-center gap-2 font-semibold ${dark ? 'text-white' : 'text-stone-900'}`}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-fuchsia-600 to-amber-400 text-white">
        <Sparkles size={16} />
      </span>
      {PLATFORM_NAME}
    </Link>
  );
}

export function useUser() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    platform.user().then(setUser);
    return platform.onAuth((u) => setUser(u));
  }, []);
  return user;
}

const FEATURES = [
  { icon: Building2, title: '3D venue in minutes', text: 'Lobby, auditorium, exhibition hall, lounge, resource centre and help desk – ready to brand.' },
  { icon: Wand2, title: 'AI studio', text: 'Answer a few questions; AI designs every zone in your style and colours, with places for your logo and banners.' },
  { icon: Radio, title: 'Live streaming built in', text: 'No Zoom links. Speakers go live from the browser, audience raises hands and speaks.' },
  { icon: Languages, title: 'Live translation', text: 'Talks in English, subtitles and AI voice in Hindi and more.' },
  { icon: Users, title: 'Networking & meetings', text: 'Business cards, AI matchmaking, 1:1 meetings and networking tables.' },
  { icon: Bot, title: 'AI concierge', text: 'Guests ask “where can I find…?” and get taken there.' },
  { icon: Mic2, title: 'Engagement', text: 'Q&A, polls, quizzes, leaderboard and certificates.' },
  { icon: Globe2, title: 'Your own link', text: 'Publish at /e/your-event and invite guests by email – or open it to everyone.' },
];

function Landing() {
  const user = useUser();
  return (
    <div className="min-h-full bg-[#0d0a12] text-white">
      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-5 py-4 sm:px-10">
        <Brand dark />
        <nav className="flex items-center gap-2 text-sm">
          {user ? (
            <Link to="/account"><Button size="sm">My events</Button></Link>
          ) : (
            <>
              <Link to="/login" className="rounded-full px-4 py-2 font-medium text-white/85 hover:text-white">Log in</Link>
              <Link to="/signup"><Button size="sm">Start free</Button></Link>
            </>
          )}
        </nav>
      </header>
      <section className="relative isolate flex min-h-[92svh] items-end overflow-hidden px-5 pb-16 sm:px-10">
        <img src="/demo/venue/entrance.jpg" alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0d0a12] via-[#0d0a12]/55 to-[#0d0a12]/20" />
        <div className="max-w-3xl animate-fadeup">
          <span className="glass inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[.16em]">
            <Sparkles size={13} className="text-amber-300" /> Do-it-yourself virtual events
          </span>
          <h1 className="mt-5 font-display text-5xl leading-[1.04] sm:text-7xl">Build your own virtual event. Go live today.</h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/80">
            Register, describe your event, and let AI design a branded 3D venue – with live stage, exhibition booths, networking and translation. No developers, no Zoom.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={user ? '/account' : '/signup'}><Button size="lg">Create my event – free <ArrowRight size={18} /></Button></Link>
            <a href={`/e/${DEMO_EVENT}`}><Button size="lg" variant="glass">See a live demo event</Button></a>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-10">
        <h2 className="font-display text-3xl sm:text-4xl">Everything your event needs</h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl border border-white/10 bg-white/[.04] p-5 transition hover:-translate-y-1 hover:bg-white/[.07]">
              <f.icon className="text-amber-300" />
              <div className="mt-3 font-semibold">{f.title}</div>
              <p className="mt-1 text-sm leading-relaxed text-white/65">{f.text}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-10">
        <h2 className="font-display text-3xl sm:text-4xl">How it works</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            ['1', 'Register', 'Create your free organiser account.'],
            ['2', 'Design with AI', 'Pick zones and features, upload your logo and creatives, choose style and colours. AI builds the venue.'],
            ['3', 'Publish & invite', 'Add your guest list or open registration, share your link and go live.'],
          ].map(([n, t, d]) => (
            <div key={n} className="rounded-2xl bg-gradient-to-br from-fuchsia-600/25 to-amber-400/10 p-6">
              <div className="text-4xl font-bold text-amber-300">{n}</div>
              <div className="mt-2 text-lg font-semibold">{t}</div>
              <p className="mt-1 text-sm text-white/70">{d}</p>
            </div>
          ))}
        </div>
        <div className="mt-14 flex flex-col items-center gap-4 rounded-3xl border border-white/10 bg-white/[.04] p-10 text-center">
          <Palette className="text-amber-300" />
          <h3 className="font-display text-3xl">Free while in early access</h3>
          <p className="max-w-lg text-white/70">Create and publish events at no cost. Paid plans with more guests and custom domains are coming.</p>
          <Link to={user ? '/account' : '/signup'}><Button size="lg">Get started <ArrowRight size={18} /></Button></Link>
        </div>
      </section>
      <footer className="border-t border-white/10 px-5 py-6 text-center text-xs text-white/50 sm:px-10">
        © {new Date().getFullYear()} {PLATFORM_NAME}
      </footer>
    </div>
  );
}

function AuthShell({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-full bg-[#fcf9f3] lg:grid-cols-2">
      <section className="relative hidden overflow-hidden lg:block">
        <img src="/demo/venue/lobby.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-black/10" />
        <div className="absolute bottom-10 left-10 right-10 text-white">
          <Brand dark />
          <p className="mt-4 max-w-md text-lg text-white/85">Design, brand and run your own virtual event – with AI.</p>
        </div>
      </section>
      <section className="flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-md space-y-5">
          <div className="lg:hidden"><Brand /></div>
          <div>
            <h1 className="font-display text-4xl">{title}</h1>
            <p className="mt-2 text-sm text-stone-600">{sub}</p>
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}

function SignUp() {
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', company: '', phone: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  if (sent)
    return (
      <AuthShell title="Check your email" sub={`We sent a confirmation link to ${f.email}. Open it to activate your account, then log in.`}>
        <Link to="/login"><Button className="w-full">Go to log in</Button></Link>
      </AuthShell>
    );
  return (
    <AuthShell title="Create your organiser account" sub="Free. Build and publish your own virtual event.">
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            const r = await platform.signUp(f);
            if (r.needsConfirm) setSent(true);
            else nav('/account');
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Your name"><input className={inputCls} required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Company (optional)"><input className={inputCls} value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} autoComplete="organization" /></Field>
          <Field label="Phone (optional)"><input className={inputCls} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} autoComplete="tel" inputMode="tel" /></Field>
        </div>
        <Field label="Email"><input className={inputCls} required type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" /></Field>
        <Field label="Password" hint="At least 8 characters."><input className={inputCls} required type="password" minLength={8} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" /></Field>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <Button size="lg" className="w-full" disabled={busy}>{busy ? 'Creating…' : 'Create account'} <ArrowRight size={18} /></Button>
        <p className="text-center text-sm text-stone-600">Already have an account? <Link to="/login" className="font-semibold text-brand underline">Log in</Link></p>
      </form>
    </AuthShell>
  );
}

function LogIn() {
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [forgot, setForgot] = useState(false);
  return (
    <AuthShell title={forgot ? 'Reset your password' : 'Welcome back'} sub={forgot ? 'We will email you a link to set a new password.' : 'Log in to manage your events.'}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            if (forgot) {
              await platform.resetPassword(email);
              toast('Check your email for the reset link', 'success');
              setForgot(false);
            } else {
              await platform.signIn(email, password);
              nav('/account');
            }
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Email"><input className={inputCls} required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
        {!forgot && <Field label="Password"><input className={inputCls} required type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></Field>}
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <Button size="lg" className="w-full" disabled={busy}>{busy ? 'Please wait…' : forgot ? 'Send reset link' : 'Log in'} <ArrowRight size={18} /></Button>
        <div className="flex justify-between text-sm">
          <button type="button" className="text-stone-600 underline" onClick={() => setForgot(!forgot)}>{forgot ? 'Back to log in' : 'Forgot password?'}</button>
          <Link to="/signup" className="font-semibold text-brand underline">Create account</Link>
        </div>
      </form>
    </AuthShell>
  );
}

function RequireUser({ children }: { children: React.ReactNode }) {
  const user = useUser();
  if (user === undefined) return <div className="flex h-full items-center justify-center text-stone-500">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

/** The SaaS site outside any event: landing page, organiser accounts, owner console. */
export default function PlatformApp() {
  useEffect(() => {
    document.title = PLATFORM_NAME;
    document.documentElement.style.setProperty('--brand', '190 24 93');
    document.documentElement.style.setProperty('--brand-dark', '131 24 67');
  }, []);
  return (
    <>
      <Toaster />
      <Suspense fallback={<div className="flex h-full items-center justify-center text-stone-500">Loading…</div>}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/signup" element={<SignUp />} />
          <Route path="/login" element={<LogIn />} />
          <Route path="/account/*" element={<RequireUser><Account /></RequireUser>} />
          <Route path="/owner" element={<RequireUser><Owner /></RequireUser>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}
