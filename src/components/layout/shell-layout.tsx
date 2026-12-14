import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { db } from '@/lib/db';
import { messages } from '@/modules/portal/messages';
import { getValidSession } from '@/lib/session';
import { AppShell } from './app-shell';
import { buildNav } from './build-nav';

// Server side of the app shell: finds out who is signed in and what their menu is. The proxy has
// already sent signed-out visitors to /login; this is the second check, so a page never renders
// the shell for nobody.
export async function ShellLayout({ children }: { children: ReactNode }) {
  const session = await getValidSession(await headers());
  if (!session) redirect('/login');

  const user = await db.user.findUnique({ where: { id: session.userId }, select: { name: true } });
  return (
    <AppShell
      links={buildNav(session.role)}
      userName={user?.name ?? ''}
      roleLabel={messages.shell.roles[session.role]}
    >
      {children}
    </AppShell>
  );
}
