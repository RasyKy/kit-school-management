// Pure helpers for the menu with no imports, so the browser bundle can use them without pulling in
// any server code (the database client, auth). The server-side menu is built in build-nav.ts.
/** One menu link. `admin` links are listed under their own heading, after the everyday pages. */
export type ShellLink = {
  href: string;
  label: string;
  admin: boolean;
  /** A count shown next to the label (for example unread announcements); hidden when 0 or absent. */
  badge?: number;
};

/**
 * The one link to mark as the current page: the longest href that is the path or a parent of it.
 * "/admin/feedback/reports" marks "Reports", not "Manage forms"; an unknown page marks nothing.
 */
export function activeHref(pathname: string, links: readonly ShellLink[]): string | null {
  let best: string | null = null;
  for (const { href } of links) {
    const matches = pathname === href || pathname.startsWith(`${href}/`);
    if (matches && (best === null || href.length > best.length)) best = href;
  }
  return best;
}
