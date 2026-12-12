import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { can } from '@/lib/rbac';
import { getValidSession } from '@/lib/session';
import { messages } from '@/modules/schedule/messages';
import { TermsAdmin } from './terms-admin';

export const metadata: Metadata = { title: messages.terms.title };

export default async function TermsPage() {
  const session = await getValidSession(await headers());
  if (!session) redirect('/login?next=%2Fadmin%2Fterms');
  if (!can(session.role, 'schedule.manage')) redirect('/dashboard');

  return <TermsAdmin />;
}
