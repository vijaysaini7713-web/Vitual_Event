import { CalendarDays, BookOpen, Coffee, Home, LifeBuoy, Mic2, Store, Trophy, Video, type LucideIcon, MapPin, MessagesSquare, FileText, Users } from 'lucide-react';
import type { HotspotAction, Scene } from './types';

/** Pick a sensible icon for a zone from its name. */
export function zoneIcon(scene: Pick<Scene, 'name' | 'id'>): LucideIcon {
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
