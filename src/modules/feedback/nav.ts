import type { NavItem } from '@/lib/nav';
import { messages } from './messages';

export const nav: NavItem[] = [
  { href: '/feedback', label: messages.nav.giveFeedback, permission: 'feedback.submit' },
  { href: '/feedback/results', label: messages.nav.myResults, permission: 'feedback.view_own' },
  { href: '/admin/feedback', label: messages.nav.manageForms, permission: 'feedback.manage' },
  { href: '/admin/feedback/reports', label: messages.nav.reports, permission: 'feedback.view' },
];
