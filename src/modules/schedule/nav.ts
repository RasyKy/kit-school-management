import type { NavItem } from '@/lib/nav';
import { messages } from './messages';

export const nav: NavItem[] = [
  { href: '/schedule', label: messages.nav.myTimetable, permission: 'timetable.view_own' },
  {
    href: '/schedule/rooms',
    label: messages.nav.roomTimetables,
    permission: 'timetable.view_rooms',
  },
  { href: '/admin/terms', label: messages.nav.terms, permission: 'schedule.manage' },
  { href: '/admin/cohorts', label: messages.nav.cohorts, permission: 'schedule.manage' },
  { href: '/admin/rooms', label: messages.nav.rooms, permission: 'schedule.manage' },
  { href: '/admin/courses', label: messages.nav.courses, permission: 'schedule.manage' },
  { href: '/admin/sections', label: messages.nav.sections, permission: 'schedule.manage' },
  { href: '/admin/conflicts', label: messages.nav.conflicts, permission: 'schedule.manage' },
];
