'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { messages } from '@/modules/portal/messages';
import { activeHref, type ShellLink } from './active-href';

const t = messages.shell;

// The list of menu links, shared by the phone menu and the sidebar. Real links, reachable with Tab,
// and exactly one of them carries aria-current="page".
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
    return <p className="px-2 text-sm text-sidebar-foreground">{t.noPages}</p>;
  }

  return (
    <nav aria-label={t.mainNavigation} data-testid="shell-nav">
      <ul className="space-y-1">
        {links.map((link) => {
          const isCurrent = link.href === current;
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                onClick={onNavigate}
                aria-current={isCurrent ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
                  isCurrent
                    ? 'bg-sidebar-primary font-semibold text-sidebar-primary-foreground shadow-sm'
                    : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-1.5 shrink-0 rounded-full',
                    isCurrent ? 'bg-sidebar-primary-foreground' : 'bg-sidebar-border',
                  )}
                />
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
