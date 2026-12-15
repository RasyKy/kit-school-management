import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { EmptyState } from '@/components/patterns/empty-state';
import { PageHeader } from '@/components/patterns/page-header';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { can } from '@/lib/rbac';
import { getValidSession } from '@/lib/session';
import { formatDateTime } from '@/modules/feedback/dates';
import { messages } from '@/modules/feedback/messages';
import { listPendingForms } from '@/modules/feedback/service';

const t = messages.student;
export const metadata: Metadata = { title: t.title };

// FBK-03: the open forms this student still has to answer, closing soonest first.
export default async function FeedbackPage() {
  const session = await getValidSession(await headers());
  if (!session) redirect('/login?next=%2Ffeedback');
  if (!can(session.role, 'feedback.submit')) redirect('/dashboard');

  const forms = await listPendingForms(session.userId);

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 p-4 sm:p-6">
      <PageHeader title={t.title} description={t.description} />

      {forms.length === 0 ? (
        <EmptyState title={t.emptyTitle} description={t.emptyDescription} />
      ) : (
        <ul className="space-y-3" data-testid="feedback-pending-list">
          {forms.map((form) => (
            <li key={form.id}>
              {/* The link is stretched over the card (after:absolute), as on the announcements list. */}
              <Card className="relative transition-colors hover:bg-muted/40 hover:ring-primary/40 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring">
                <CardHeader>
                  <CardTitle>
                    <Link
                      href={`/feedback/${form.id}`}
                      className="outline-none after:absolute after:inset-0 hover:underline"
                      aria-label={t.answerLink(form.title, form.section.code)}
                      data-testid="feedback-pending-link"
                    >
                      {form.section.code} · {form.section.courseTitle}
                    </Link>
                  </CardTitle>
                  <CardDescription>
                    {form.title} · {t.closes(formatDateTime(form.closesAt))}
                  </CardDescription>
                </CardHeader>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
