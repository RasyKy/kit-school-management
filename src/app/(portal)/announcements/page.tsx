import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { PinIcon } from 'lucide-react';
import { EmptyState } from '@/components/patterns/empty-state';
import { PageHeader } from '@/components/patterns/page-header';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { can } from '@/lib/rbac';
import { cn } from '@/lib/utils';
import { getValidSession } from '@/lib/session';
import { formatDateTime } from '@/modules/portal/format';
import { previewText } from '@/modules/portal/markdown';
import { messages } from '@/modules/portal/messages';
import { UnreadDot } from '@/modules/portal/unread-dot';
import { listAnnouncementsQuerySchema } from '@/modules/portal/schemas';
import { listAnnouncements } from '@/modules/portal/service';

const t = messages.announcements;
export const metadata: Metadata = { title: t.listTitle };

// PRT-07: what this user may read, pinned first, then newest. The service applies the audience rules.
export default async function AnnouncementsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const session = await getValidSession(await headers());
  if (!session) redirect('/login?next=%2Fannouncements');
  if (!can(session.role, 'announcements.read')) redirect('/dashboard');

  const { page } = await searchParams;
  const parsed = listAnnouncementsQuerySchema.safeParse({ page, pageSize: 10 });
  const query = parsed.success ? parsed.data : { page: 1, pageSize: 10 };
  const result = await listAnnouncements(session, query);
  const pages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const mayPost =
    can(session.role, 'announcements.post_all') || can(session.role, 'announcements.post_section');

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title={t.listTitle}
        description={t.listDescription}
        action={
          mayPost ? (
            <Link
              href="/announcements/new"
              className={buttonVariants()}
              data-testid="announcement-new"
            >
              {t.newButton}
            </Link>
          ) : undefined
        }
      />

      {result.data.length === 0 ? (
        <EmptyState title={t.empty} description={t.emptyHint} />
      ) : (
        <ul className="space-y-3" data-testid="announcement-list">
          {result.data.map((item) => (
            <li key={item.id}>
              {/* The title's link is stretched over the whole card (after:absolute), so the card is
                  one big click target but there is still a single link for keyboards and readers. */}
              <Card className="relative transition-colors hover:bg-muted/40 hover:ring-primary/40 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring">
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center gap-2">
                    {item.read ? null : <UnreadDot />}
                    {item.pinned ? (
                      <Badge variant="secondary">
                        <PinIcon aria-hidden="true" />
                        {t.pinned}
                      </Badge>
                    ) : null}
                    <Link
                      href={`/announcements/${item.id}`}
                      className={cn(
                        'outline-none after:absolute after:inset-0 hover:underline',
                        item.read ? 'font-normal' : 'font-semibold',
                      )}
                      data-testid="announcement-link"
                    >
                      {item.title}
                    </Link>
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {t.audienceLabels[item.audience]} · {t.by} {item.author.name} ·{' '}
                    {formatDateTime(item.publishedAt)}
                  </p>
                </CardHeader>
                <CardContent>
                  <p className="line-clamp-2 max-w-prose text-muted-foreground">
                    {previewText(item.body)}
                  </p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 ? (
        <nav className="flex items-center justify-between gap-3" aria-label={t.listTitle}>
          {query.page > 1 ? (
            <Link
              href={`/announcements?page=${query.page - 1}`}
              className={buttonVariants({ variant: 'outline' })}
            >
              {t.previous}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">{t.pageOf(query.page, pages)}</span>
          {query.page < pages ? (
            <Link
              href={`/announcements?page=${query.page + 1}`}
              className={buttonVariants({ variant: 'outline' })}
            >
              {t.next}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </main>
  );
}
