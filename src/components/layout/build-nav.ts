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

/** The links this role may see, in menu order, without duplicates. */
export function buildNav(role: Role, items: readonly NavItem[] = ALL_ITEMS): ShellLink[] {
  const seen = new Set<string>();
  const links: ShellLink[] = [];
  for (const item of items) {
    if (!can(role, item.permission) || seen.has(item.href)) continue;
    seen.add(item.href);
    links.push({ href: item.href, label: item.label });
  }
  return links;
}
