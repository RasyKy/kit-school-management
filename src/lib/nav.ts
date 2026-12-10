import type { Permission } from '@/lib/rbac';

/** One menu entry. Each module lists its own in `nav.ts`; the app shell filters by `me.permissions`. */
export type NavItem = {
  href: string;
  label: string; // always taken from the module's messages.ts
  permission: Permission;
};
