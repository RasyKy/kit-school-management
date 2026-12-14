'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { messages } from '@/modules/portal/messages';
import { activeHref, type ShellLink } from './active-href';
import { navIcon } from './nav-icons';

const t = messages.shell;

// The list of menu links, shared by the phone menu and the sidebar. Real links, reachable with Tab,
// and exactly one of them carries aria-current="page". Everyday pages first; admin pages under an
// "Administration" heading.
export function ShellNav({
  links,
  onNavigate,
}: {
  links: ShellLink[];
  /** Called after a link is chosen; the phone menu uses it to close itself. */
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const current = activeHref(pathname, links);

  if (links.length === 0) {
    return <p className="px-3 text-sm text-sidebar-foreground">{t.noPages}</p>;
  }

  const everyday = links.filter((link) => !link.admin);
  const admin = links.filter((link) => link.admin);

  const renderList = (items: ShellLink[], labelledBy?: string) => (
    <ul className="space-y-0.5" aria-labelledby={labelledBy}>
      {items.map((link) => {
        const isCurrent = link.href === current;
        const Icon = navIcon(link.href);
        return (
          <li key={link.href}>
            <Link
              href={link.href}
              onClick={onNavigate}
              aria-current={isCurrent ? 'page' : undefined}
              className={cn(
                'flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
                isCurrent
                  ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                  : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
              )}
            >
              <Icon className="size-4.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{link.label}</span>
              {link.badge ? (
                <span
                  className="ml-auto rounded-full bg-primary px-2 text-xs font-medium text-primary-foreground tabular-nums"
                  data-testid="shell-nav-badge"
                >
                  {link.badge > 99 ? '99+' : link.badge}
                  <span className="sr-only"> {t.unreadBadge}</span>
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <nav aria-label={t.mainNavigation} className="space-y-6" data-testid="shell-nav">
      {renderList(everyday)}
      {admin.length > 0 ? (
        <div className="space-y-2">
          <p id="shell-nav-admin" className="px-3 text-xs font-medium text-sidebar-foreground">
            {t.adminHeading}
          </p>
          {renderList(admin, 'shell-nav-admin')}
        </div>
      ) : null}
    </nav>
  );
}
