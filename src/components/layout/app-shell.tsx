'use client';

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
import { AccountMenu } from './account-menu';
import type { ShellLink } from './active-href';
import { BrandMark } from './brand-mark';
import { ShellNav } from './shell-nav';

const t = messages.shell;

type Props = {
  links: ShellLink[];
  userName: string;
  roleLabel: string;
  children: ReactNode;
};

// The frame around every signed-in page (D-01, PRT-10, NFR-10; docs/design/DESIGN.md "App shell
// contract"). Phone: a top bar with a menu button that opens a sheet. From `lg`: a fixed white
// sidebar with the logo row, the menu, and the account row pinned to the bottom.
export function AppShell({ links, userName, roleLabel, children }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);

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
        className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-card px-2 lg:hidden"
        data-testid="shell-topbar"
      >
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger
            render={
              <Button
                type="button"
                variant="ghost"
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
            className="w-72 gap-0 bg-sidebar text-sidebar-foreground"
            data-testid="shell-menu"
          >
            <SheetHeader className="h-14 justify-center border-b border-sidebar-border px-4">
              <BrandMark />
              <SheetTitle className="sr-only">{t.menuTitle}</SheetTitle>
              <SheetDescription className="sr-only">{t.menuDescription}</SheetDescription>
            </SheetHeader>
            <div className="flex-1 overflow-y-auto px-3 py-4">
              <ShellNav links={links} onNavigate={() => setMenuOpen(false)} />
            </div>
            <div className="border-t border-sidebar-border p-3">
              <AccountMenu
                userName={userName}
                roleLabel={roleLabel}
                onNavigate={() => setMenuOpen(false)}
              />
            </div>
          </SheetContent>
        </Sheet>
        <BrandMark />
      </header>

      {/* From lg: fixed sidebar. */}
      <aside
        className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex"
        data-testid="shell-sidebar"
      >
        <div className="flex h-16 shrink-0 items-center px-4">
          <BrandMark />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-2">
          <ShellNav links={links} />
        </div>
        <div className="shrink-0 border-t border-sidebar-border p-3">
          <AccountMenu userName={userName} roleLabel={roleLabel} />
        </div>
      </aside>

      <div id="main-content" tabIndex={-1} className="outline-none lg:pl-64">
        {children}
      </div>
    </div>
  );
}
