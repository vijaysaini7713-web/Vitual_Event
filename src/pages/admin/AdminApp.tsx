import { BarChart3, Film, Image, LayoutDashboard, LogOut, MessagesSquare, Mic2, Settings, ShoppingBag, Store, Users, ExternalLink, Menu } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useApp, useCollection } from '../../lib/hooks';
import { isStaff } from '../../lib/util';
import { cx } from '../../components/ui';
import Overview from './Overview';
import ScenesPage, { SceneEditorPage } from './Scenes';
import MediaPage from './Media';
import BoothsPage, { BoothEditor } from './Booths';
import SessionsPage, { LiveControl } from './Sessions';
import UsersPage from './Users';
import LeadsPage from './Leads';
import ChatsPage from './Chats';
import ReportsPage from './Reports';
import SettingsPage from './Settings';
import EngagementPage, { MeetingsAdmin } from './Engagement';
import EventsPage, { openEvent, useEvents } from './Events';
import AiStudio from './AiStudio';
import { EVENT_ID, IS_SAAS, leaveEvent } from '../../lib/eventScope';
import { PublishBar } from './PublishBar';
import { CalendarRange, Wand2 } from 'lucide-react';
import { Sparkles, CalendarClock } from 'lucide-react';
import { backend } from '../../lib/backend';
import { useEffect } from 'react';
import { isMobile } from '../../lib/util';

export default function AdminApp() {
  const { me, settings, logout } = useApp();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [profiles] = useCollection('profiles', isStaff(me?.role));
  const pending = profiles.filter((p) => p.status === 'pending').length;
  const staff = isStaff(me?.role);
  const admin = me?.role === 'superadmin';
  useEffect(() => {
    if (!me || me.role !== 'exhibitor') return;
    const h = backend.joinPresence({
      userId: me.id, name: me.name, role: me.role, company: me.company, location: 'dashboard', status: 'active', pingLevel: 0, hand: false,
      joinedAt: Date.now(), updatedAt: Date.now(), device: isMobile() ? 'mobile' : 'desktop', boothId: me.boothId,
    });
    return () => h.leave();
  }, [me?.id]);

  const [events] = useEvents();
  const links = staff
    ? [
        ...(admin && !IS_SAAS ? [{ to: '/admin/events', label: 'All events', icon: CalendarRange }] : []),
        { to: '/admin', label: 'Live overview', icon: LayoutDashboard, end: true },
        ...(admin ? [{ to: '/admin/scenes', label: 'Scenes & touch points', icon: Film }, { to: '/admin/media', label: 'Media library', icon: Image }, { to: '/admin/booths', label: 'Booths', icon: Store }, { to: '/admin/ai', label: 'AI studio', icon: Wand2 }] : []),
        { to: '/admin/sessions', label: 'Sessions & live stage', icon: Mic2 },
        { to: '/admin/users', label: 'Users & access', icon: Users, badge: pending },
        { to: '/admin/engagement', label: 'Quiz, feedback & meetings', icon: Sparkles },
        { to: '/admin/leads', label: 'Leads', icon: ShoppingBag },
        { to: '/admin/chats', label: 'Help desk & chats', icon: MessagesSquare },
        { to: '/admin/reports', label: 'Reports & tracking', icon: BarChart3 },
        ...(admin ? [{ to: '/admin/settings', label: 'Event settings', icon: Settings }] : []),
      ]
    : [
        { to: '/admin/booth', label: 'My booth', icon: Store },
        { to: '/admin/meetings', label: 'Meeting requests', icon: CalendarClock },
        { to: '/admin/leads', label: 'My leads', icon: ShoppingBag },
        { to: '/admin/chats', label: 'Visitor chats', icon: MessagesSquare },
      ];

  return (
    <div className="flex h-full bg-neutral-100">
      <aside className={cx('fixed inset-y-0 left-0 z-30 flex w-64 flex-col bg-neutral-900 text-white transition lg:static lg:translate-x-0', open ? 'translate-x-0' : '-translate-x-full')}>
        <div className="border-b border-white/10 p-4">
          <div className="text-xs uppercase tracking-widest text-white/40">{staff ? (admin ? 'Super Admin' : 'Moderator') : 'Exhibitor'}</div>
          {IS_SAAS && admin && (
            <button onClick={() => leaveEvent('/account')} className="mb-1 text-left text-xs text-white/60 hover:text-white">← My events</button>
          )}
          {admin && !IS_SAAS && events.length > 1 ? (
            <select
              className="mt-0.5 w-full truncate rounded-md border border-white/15 bg-white/10 px-1.5 py-1 text-sm font-semibold text-white"
              value={EVENT_ID}
              onChange={(e) => openEvent(e.target.value)}
              aria-label="Switch event"
            >
              {events.map((e) => <option key={e.id} value={e.id} className="text-black">{e.id === EVENT_ID ? settings?.name ?? e.name : e.name}</option>)}
            </select>
          ) : (
            <div className="truncate font-semibold">{settings?.name}</div>
          )}
          {backend.mode === 'demo' && <div className="mt-1 inline-block rounded bg-amber-400 px-1.5 text-[10px] font-bold text-black">DEMO MODE</div>}
          {admin && <PublishBar />}
        </div>
        <nav className="flex-1 space-y-0.5 overflow-auto p-2" onClick={() => setOpen(false)}>
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={'end' in l ? l.end : false}
              className={({ isActive }) => cx('flex items-center gap-3 rounded-lg px-3 py-2 text-sm', isActive ? 'bg-brand text-white' : 'text-white/70 hover:bg-white/10')}
            >
              <l.icon size={17} />
              <span className="flex-1">{l.label}</span>
              {'badge' in l && l.badge ? <span className="rounded-full bg-red-500 px-1.5 text-[10px] font-bold">{l.badge}</span> : null}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-1 border-t border-white/10 p-2">
          <button onClick={() => window.open('/event', '_blank')} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-white/70 hover:bg-white/10">
            <ExternalLink size={17} /> Open event (new tab)
          </button>
          <button onClick={() => logout()} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-white/70 hover:bg-white/10">
            <LogOut size={17} /> Logout ({me?.name.split(' ')[0]})
          </button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b bg-white px-3 py-2 lg:hidden">
          <button onClick={() => setOpen(!open)} className="rounded p-1 hover:bg-neutral-100"><Menu size={20} /></button>
          <span className="font-semibold">Dashboard</span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          <Routes>
            {staff ? (
              <>
                <Route index element={<Overview />} />
                {admin && (
                  <>
                    <Route path="scenes" element={<ScenesPage />} />
                    <Route path="scenes/:id" element={<SceneEditorPage />} />
                    <Route path="media" element={<MediaPage />} />
                    <Route path="booths" element={<BoothsPage />} />
                    <Route path="booths/:id" element={<BoothEditor />} />
                    <Route path="settings" element={<SettingsPage />} />
                    <Route path="events" element={<EventsPage />} />
                    <Route path="ai" element={<AiStudio />} />
                  </>
                )}
                <Route path="sessions" element={<SessionsPage />} />
                <Route path="live/:id" element={<LiveControl />} />
                <Route path="users" element={<UsersPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="engagement" element={<EngagementPage />} />
              </>
            ) : (
              <>
                <Route index element={<Navigate to="booth" replace />} />
                <Route path="meetings" element={<div><PageHeader title="Meeting requests" sub="Visitors who booked a time with your booth." /><div className="p-6"><MeetingsAdmin boothId={me?.boothId ?? '-'} /></div></div>} />
                <Route path="booth" element={me?.boothId ? <BoothEditor boothId={me.boothId} /> : <div className="p-8">No booth assigned yet. Ask the organiser.</div>} />
              </>
            )}
            <Route path="leads" element={<LeadsPage />} />
            <Route path="chats" element={<ChatsPage />} />
            <Route path="*" element={<div className="p-8 text-neutral-500">Not available for your role. <button className="text-brand underline" onClick={() => nav('/admin')}>Go back</button></div>} />
          </Routes>
        </div>
      </div>
    </div>
  );
}

export function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b bg-white px-6 py-4">
      <div>
        <h1 className="text-xl font-semibold">{title}</h1>
        {sub && <p className="text-sm text-neutral-500">{sub}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cx('rounded-2xl border border-neutral-200 bg-white', className)}>{children}</div>;
}
