'use client';

import Link from 'next/link';
import { LogOutIcon, MenuIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { messages } from '@/modules/portal/messages';
import type { ShellLink } from './active-href';
import { BrandMark } from './brand-mark';
import { ShellNav } from './shell-nav';

const t = messages.shell;

type Props = {
  links: ShellLink[];
  userName: string;
  children: ReactNode;
};

// The frame around every signed-in page (D-01, PRT-10, NFR-10; docs/design/DESIGN.md "App shell
// contract"). Phone: a top bar with a menu button that opens a sheet. From `lg`: a fixed sidebar.
export function AppShell({ links, userName, children }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);

  const initials = userName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  const account = (
    <div className="space-y-2 border-t border-sidebar-border pt-4 text-sm">
      <div className="flex items-center gap-3 px-2">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold font-semibold text-gold-foreground"
        >
          {initials}
        </span>
        <p className="min-w-0 leading-tight">
          <span className="block text-xs text-sidebar-foreground">{t.signedInAs}</span>
          <span className="block truncate font-medium text-sidebar-accent-foreground">
            {userName}
          </span>
        </p>
      </div>
      <Link
        href="/logout"
        prefetch={false}
        className="flex items-center gap-2 rounded-md px-3 py-2 text-sidebar-foreground outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        data-testid="shell-sign-out"
      >
        <LogOutIcon className="size-4" aria-hidden="true" />
        {t.signOut}
      </Link>
    </div>
  );

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        {t.skipToContent}
      </a>

      {/* Phone and tablet: top bar and menu sheet. */}
      <header
        className="sticky top-0 z-40 flex h-16 items-center gap-3 bg-brand kit-glow px-4 text-brand-foreground shadow-sm lg:hidden"
        data-testid="shell-topbar"
      >
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-brand-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-sidebar-ring"
                aria-label={t.openMenu}
                data-testid="shell-menu-button"
              />
            }
          >
            <MenuIcon aria-hidden="true" />
          </SheetTrigger>
          <SheetContent
            side="left"
            className="bg-sidebar kit-glow text-sidebar-foreground"
            data-testid="shell-menu"
          >
            <SheetHeader>
              <BrandMark />
              <SheetTitle className="sr-only">{t.menuTitle}</SheetTitle>
              <SheetDescription className="sr-only">{t.menuDescription}</SheetDescription>
            </SheetHeader>
            <div className="flex flex-1 flex-col justify-between gap-6 overflow-y-auto px-4 pb-4">
              <ShellNav links={links} onNavigate={() => setMenuOpen(false)} />
              {account}
            </div>
          </SheetContent>
        </Sheet>
        <BrandMark size="sm" />
      </header>

      {/* From lg: fixed sidebar. */}
      <aside
        className="fixed inset-y-0 left-0 hidden w-72 flex-col justify-between gap-6 overflow-y-auto bg-sidebar kit-glow p-5 text-sidebar-foreground lg:flex"
        data-testid="shell-sidebar"
      >
        <div className="space-y-8">
          <BrandMark className="px-1 pt-1" />
          <ShellNav links={links} />
        </div>
        {account}
      </aside>

      <div id="main-content" tabIndex={-1} className="outline-none lg:pl-72">
        {children}
      </div>
    </div>
  );
}
