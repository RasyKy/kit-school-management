import type { NavItem } from '@/lib/nav';
import { messages } from './messages';

export const nav: NavItem[] = [
  { href: '/admin/users', label: messages.nav.users, permission: 'users.manage' },
  {
    href: '/admin/timetable-import',
    label: messages.nav.timetableImport,
    permission: 'schedule.manage',
  },
];
