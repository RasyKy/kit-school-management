import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { can } from '@/lib/rbac';
import { getValidSession } from '@/lib/session';
import { messages } from '@/modules/schedule/messages';
import { CohortsAdmin } from './cohorts-admin';

export const metadata: Metadata = { title: messages.cohorts.title };

export default async function CohortsPage() {
  const session = await getValidSession(await headers());
  if (!session) redirect('/login?next=%2Fadmin%2Fcohorts');
  if (!can(session.role, 'schedule.manage')) redirect('/dashboard');

  return <CohortsAdmin />;
}
