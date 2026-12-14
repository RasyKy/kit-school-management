import type { Role } from '@/generated/prisma/enums';
import { can } from '@/lib/rbac';
import type { NavItem } from '@/lib/nav';
import type { ShellLink } from './active-href';
import { nav as feedbackNav } from '@/modules/feedback/nav';
import { nav as platformNav } from '@/modules/platform/nav';
import { nav as portalNav } from '@/modules/portal/nav';
import { nav as scheduleNav } from '@/modules/schedule/nav';

// The app shell menu (D-01, PRT-10). Every module lists its own entries in its `nav.ts`; the shell
// only joins them and hides what the signed-in role cannot use. Hiding is cosmetic: every page and
// every API call checks the permission again on the server.

/** Menu order: everyday pages first, then the admin pages. */
const ALL_ITEMS: readonly NavItem[] = [
  ...portalNav,
  ...scheduleNav,
  ...feedbackNav,
  ...platformNav,
];

/**
 * Admin pages in the order an admin sets up a term: people, the term and its structure, the
 * timetable, then feedback. A page missing from this list goes after the listed ones.
 */
const ADMIN_ORDER: readonly string[] = [
  '/admin/users',
  '/admin/terms',
  '/admin/cohorts',
  '/admin/rooms',
  '/admin/courses',
  '/admin/sections',
  '/admin/timetable-import',
  '/admin/conflicts',
  '/admin/feedback',
  '/admin/feedback/reports',
];

const isAdminHref = (href: string) => href === '/admin' || href.startsWith('/admin/');

function adminRank(href: string): number {
  const index = ADMIN_ORDER.indexOf(href);
  return index === -1 ? ADMIN_ORDER.length : index;
}

/** Puts counts next to menu links, keyed by href (for example the unread announcements). */
export function withBadges(
  links: readonly ShellLink[],
  counts: Readonly<Record<string, number>>,
): ShellLink[] {
  return links.map((link) => {
    const badge = counts[link.href];
    return badge ? { ...link, badge } : link;
  });
}

/** The links this role may see, in menu order, without duplicates: everyday pages, then admin. */
export function buildNav(role: Role, items: readonly NavItem[] = ALL_ITEMS): ShellLink[] {
  const seen = new Set<string>();
  const links: ShellLink[] = [];
  for (const item of items) {
    if (!can(role, item.permission) || seen.has(item.href)) continue;
    seen.add(item.href);
    links.push({ href: item.href, label: item.label, admin: isAdminHref(item.href) });
  }
  const everyday = links.filter((link) => !link.admin);
  const admin = links
    .filter((link) => link.admin)
    .sort((a, b) => adminRank(a.href) - adminRank(b.href));
  return [...everyday, ...admin];
}
