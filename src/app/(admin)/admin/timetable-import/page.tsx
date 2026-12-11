import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { can } from '@/lib/rbac';
import { getValidSession } from '@/lib/session';
import { messages } from '@/modules/platform/messages';
import { listTermOptions } from '@/modules/platform/service';
import { TimetableImport } from './timetable-import';

export const metadata: Metadata = { title: messages.timetable.title };

// Timetable import (A-10, SCH-12). The server still checks schedule.manage on every API call; this
// only keeps other roles from seeing an unusable page.
export default async function TimetableImportPage() {
  const session = await getValidSession(await headers());
  if (!session) redirect('/login?next=%2Fadmin%2Ftimetable-import');
  if (!can(session.role, 'schedule.manage')) redirect('/dashboard');

  return <TimetableImport terms={await listTermOptions()} />;
}
