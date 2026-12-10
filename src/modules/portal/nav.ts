import type { NavItem } from '@/lib/nav';
import { messages } from './messages';

export const nav: NavItem[] = [
  { href: '/dashboard', label: messages.nav.dashboard, permission: 'announcements.read' },
  { href: '/announcements', label: messages.nav.announcements, permission: 'announcements.read' },
];
