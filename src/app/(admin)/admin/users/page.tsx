import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { can } from '@/lib/rbac';
import { getValidSession } from '@/lib/session';
import { messages } from '@/modules/platform/messages';
import { listCohortOptions } from '@/modules/platform/service';
import { UsersAdmin } from './users-admin';

export const metadata: Metadata = { title: messages.users.title };

// User administration (A-08, PRT-05). The server still checks users.manage on every API call;
// this only keeps other roles from seeing an empty admin page.
export default async function UsersPage() {
  const session = await getValidSession(await headers());
  if (!session) redirect('/login?next=%2Fadmin%2Fusers');
  if (!can(session.role, 'users.manage')) redirect('/dashboard');

  return <UsersAdmin cohorts={await listCohortOptions()} currentUserId={session.userId} />;
}
