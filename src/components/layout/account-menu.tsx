'use client';

import { useRouter } from 'next/navigation';
import { ChevronsUpDownIcon, KeyRoundIcon, LogOutIcon } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { messages } from '@/modules/portal/messages';

const t = messages.shell;

/** "Sok Dara" -> "SD". */
function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

// The signed-in person at the bottom of the sidebar: avatar, name and role in one row. Clicking it
// opens a small menu with "Change password" and "Sign out" (the usual place for account actions).
export function AccountMenu({
  userName,
  roleLabel,
  onNavigate,
}: {
  userName: string;
  roleLabel: string;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const go = (href: string) => {
    onNavigate?.();
    router.push(href);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex w-full items-center gap-3 rounded-lg p-2 text-left outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring data-popup-open:bg-sidebar-accent"
        aria-label={t.accountMenu(userName)}
        data-testid="shell-account"
      >
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground"
        >
          {initialsOf(userName)}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-medium text-sidebar-accent-foreground">
            {userName}
          </span>
          <span className="block truncate text-xs text-sidebar-foreground">{roleLabel}</span>
        </span>
        <ChevronsUpDownIcon
          className="size-4 shrink-0 text-sidebar-foreground"
          aria-hidden="true"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="min-w-56">
        <DropdownMenuItem
          onClick={() => go('/change-password')}
          data-testid="shell-change-password"
        >
          <KeyRoundIcon aria-hidden="true" />
          {t.changePassword}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => go('/logout')} data-testid="shell-sign-out">
          <LogOutIcon aria-hidden="true" />
          {t.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
