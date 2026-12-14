import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { PinIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { ApiError } from '@/lib/api/errors';
import { can } from '@/lib/rbac';
import { getValidSession } from '@/lib/session';
import { formatDateTime } from '@/modules/portal/format';
import { Markdown } from '@/modules/portal/markdown-view';
import { messages } from '@/modules/portal/messages';
import { canManage, getAnnouncement } from '@/modules/portal/service';
import { DeleteAnnouncementButton } from './delete-button';
import { MarkAsRead } from './mark-as-read';

const t = messages.announcements;
export const metadata: Metadata = { title: t.listTitle };

// One announcement. Not in the audience = 404 from the service, the same as one that does not exist.
export default async function AnnouncementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getValidSession(await headers());
  if (!session) redirect(`/login?next=${encodeURIComponent(`/announcements/${id}`)}`);
  if (!can(session.role, 'announcements.read')) redirect('/dashboard');

  const item = await getAnnouncement(session, id).catch((error: unknown) => {
    if (error instanceof ApiError && error.code === 'NOT_FOUND') return null;
    throw error;
  });
  if (!item) notFound();

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 p-4 sm:p-6">
      <Link href="/announcements" className={buttonVariants({ variant: 'ghost' })}>
        {t.back}
      </Link>
      <MarkAsRead id={item.id} read={item.read} />
      <article className="space-y-4" data-testid="announcement-detail">
        <header className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {item.pinned ? (
              <Badge variant="secondary">
                <PinIcon aria-hidden="true" />
                {t.pinned}
              </Badge>
            ) : null}
            <Badge variant="outline">{t.audienceLabels[item.audience]}</Badge>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{item.title}</h1>
          <p className="text-sm text-muted-foreground">
            {t.by} {item.author.name} · {formatDateTime(item.publishedAt)}
            {item.expiresAt ? ` · ${t.expires} ${formatDateTime(item.expiresAt)}` : ''}
          </p>
        </header>
        <Markdown source={item.body} />
        {canManage(session, item) ? (
          <div className="flex flex-wrap items-center gap-2 border-t pt-4">
            <Link
              href={`/announcements/${item.id}/edit`}
              className={buttonVariants({ variant: 'outline' })}
              data-testid="announcement-edit"
            >
              {t.edit}
            </Link>
            <DeleteAnnouncementButton id={item.id} />
          </div>
        ) : null}
      </article>
    </main>
  );
}
