import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { PageHeader } from '@/components/patterns/page-header';
import { ApiError } from '@/lib/api/errors';
import { getValidSession } from '@/lib/session';
import { messages } from '@/modules/portal/messages';
import { canManage, getAnnouncement, postingOptionsFor } from '@/modules/portal/service';
import { AnnouncementForm } from '../../announcement-form';

const t = messages.announcements;
export const metadata: Metadata = { title: t.editTitle };

// PRT-08. Only the author (or whoever manages all announcements) gets the form; the API checks again.
export default async function EditAnnouncementPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getValidSession(await headers());
  if (!session) redirect(`/login?next=${encodeURIComponent(`/announcements/${id}/edit`)}`);

  const item = await getAnnouncement(session, id).catch((error: unknown) => {
    if (error instanceof ApiError && error.code === 'NOT_FOUND') return null;
    throw error;
  });
  if (!item) notFound();
  if (!canManage(session, item)) redirect(`/announcements/${id}`);

  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 p-4 sm:p-6">
      <PageHeader title={t.editTitle} description={t.editDescription} />
      <AnnouncementForm options={await postingOptionsFor(session)} existing={item} />
    </main>
  );
}
