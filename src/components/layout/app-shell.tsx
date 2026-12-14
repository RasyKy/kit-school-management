'use client';

import Link from 'next/link';
import { MenuIcon } from 'lucide-react';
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

  const account = (
    <div className="space-y-2 border-t border-sidebar-border pt-4 text-sm">
      <p className="px-3 text-muted-foreground">
        {t.signedInAs} <span className="font-medium text-sidebar-foreground">{userName}</span>
      </p>
      <Link
        href="/logout"
        prefetch={false}
        className="block rounded-md px-3 py-2 text-sidebar-foreground outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        data-testid="shell-sign-out"
      >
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
        className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b bg-background px-4 lg:hidden"
        data-testid="shell-topbar"
      >
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t.openMenu}
                data-testid="shell-menu-button"
              />
            }
          >
            <MenuIcon aria-hidden="true" />
          </SheetTrigger>
          <SheetContent
            side="left"
            className="bg-sidebar text-sidebar-foreground"
            data-testid="shell-menu"
          >
            <SheetHeader>
              <SheetTitle>{t.menuTitle}</SheetTitle>
              <SheetDescription>{t.menuDescription}</SheetDescription>
            </SheetHeader>
            <div className="flex flex-1 flex-col justify-between gap-6 overflow-y-auto px-4 pb-4">
              <ShellNav links={links} onNavigate={() => setMenuOpen(false)} />
              {account}
            </div>
          </SheetContent>
        </Sheet>
        <span className="font-semibold">{t.appName}</span>
      </header>

      {/* From lg: fixed sidebar. */}
      <aside
        className="fixed inset-y-0 left-0 hidden w-64 flex-col justify-between gap-6 overflow-y-auto border-r border-sidebar-border bg-sidebar p-4 text-sidebar-foreground lg:flex"
        data-testid="shell-sidebar"
      >
        <div className="space-y-6">
          <p className="px-3 text-lg font-semibold">{t.appName}</p>
          <ShellNav links={links} />
        </div>
        {account}
      </aside>

      <div id="main-content" tabIndex={-1} className="outline-none lg:pl-64">
        {children}
      </div>
    </div>
  );
}
