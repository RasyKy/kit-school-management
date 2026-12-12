import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { can } from '@/lib/rbac';
import { getValidSession } from '@/lib/session';
import { messages } from '@/modules/schedule/messages';
import { RoomsAdmin } from './rooms-admin';

export const metadata: Metadata = { title: messages.rooms.title };

export default async function RoomsPage() {
  const session = await getValidSession(await headers());
  if (!session) redirect('/login?next=%2Fadmin%2Frooms');
  if (!can(session.role, 'schedule.manage')) redirect('/dashboard');

  return <RoomsAdmin />;
}
