import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { can } from '@/lib/rbac';
import { getValidSession } from '@/lib/session';
import { messages } from '@/modules/schedule/messages';
import { CoursesAdmin } from './courses-admin';

export const metadata: Metadata = { title: messages.courses.title };

export default async function CoursesPage() {
  const session = await getValidSession(await headers());
  if (!session) redirect('/login?next=%2Fadmin%2Fcourses');
  if (!can(session.role, 'schedule.manage')) redirect('/dashboard');

  return <CoursesAdmin />;
}
