import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/patterns/page-header';
import { getValidSession } from '@/lib/session';
import { messages } from '@/modules/portal/messages';
import { postingOptionsFor } from '@/modules/portal/service';
import { NewAnnouncementForm } from './new-announcement-form';

const t = messages.announcements;
export const metadata: Metadata = { title: t.newTitle };

// PRT-06. A user who may not post anything goes back to the list; the API checks again on submit.
export default async function NewAnnouncementPage() {
  const session = await getValidSession(await headers());
  if (!session) redirect('/login?next=%2Fannouncements%2Fnew');
  const options = await postingOptionsFor(session);
  if (options.audiences.length === 0) redirect('/announcements');

  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 p-4 sm:p-6">
      <PageHeader title={t.newTitle} description={t.newDescription} />
      <NewAnnouncementForm options={options} />
    </main>
  );
}
