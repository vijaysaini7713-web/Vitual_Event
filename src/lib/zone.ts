import { CalendarDays, BookOpen, Coffee, Home, LifeBuoy, Mic2, Store, Trophy, Video, type LucideIcon, MapPin, MessagesSquare, FileText, Users, Star, Gift, Gamepad2, Presentation, Building2, Camera } from 'lucide-react';
import type { HotspotAction, Scene } from './types';

/** Icons an organiser can pick for a bottom-menu item. */
export const NAV_ICONS: Record<string, { label: string; icon: LucideIcon }> = {
  home: { label: 'Lobby / home', icon: Home },
  stage: { label: 'Auditorium / stage', icon: Mic2 },
  store: { label: 'Exhibition / booths', icon: Store },
  lounge: { label: 'Lounge / cafe', icon: Coffee },
  resource: { label: 'Resources / library', icon: BookOpen },
  help: { label: 'Help desk', icon: LifeBuoy },
  people: { label: 'People / networking', icon: Users },
  agenda: { label: 'Agenda', icon: CalendarDays },
  video: { label: 'Video', icon: Video },
  talk: { label: 'Presentation', icon: Presentation },
  building: { label: 'Building', icon: Building2 },
  photo: { label: 'Photo booth', icon: Camera },
  game: { label: 'Games', icon: Gamepad2 },
  gift: { label: 'Gifts / offers', icon: Gift },
  trophy: { label: 'Leaderboard', icon: Trophy },
  star: { label: 'Star', icon: Star },
  pin: { label: 'Pin', icon: MapPin },
};

/** Pick a sensible icon for a zone: the organiser's choice, else from its name. */
export function zoneIcon(scene: Pick<Scene, 'name' | 'id'> & { navIcon?: string }): LucideIcon {
  if (scene.navIcon && NAV_ICONS[scene.navIcon]) return NAV_ICONS[scene.navIcon].icon;
  const n = `${scene.name} ${scene.id}`.toLowerCase();
  if (/lobby|home|entrance/.test(n)) return Home;
  if (/audi|stage|keynote|hall a/.test(n)) return Mic2;
  if (/exhib|booth|expo|hall/.test(n)) return Store;
  if (/lounge|network|cafe/.test(n)) return Coffee;
  if (/resource|library|brochure/.test(n)) return BookOpen;
  if (/help|info|desk/.test(n)) return LifeBuoy;
  return MapPin;
}

export function actionIcon(a: HotspotAction): LucideIcon | null {
  switch (a.type) {
    case 'stage': return Mic2;
    case 'booth': return Store;
    case 'chat': return a.room === 'lounge' ? Users : MessagesSquare;
    case 'library': return a.tag === 'video' ? Video : FileText;
    case 'leaderboard': return Trophy;
    case 'media': return Video;
    case 'tables': return Users;
    case 'hub': return a.section === 'posters' ? FileText : a.section === 'quiz' ? Trophy : a.section === 'people' ? Users : CalendarDays;
    default: return null;
  }
}
