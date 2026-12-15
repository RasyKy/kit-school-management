import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiError } from '@/lib/api/errors';
import { can } from '@/lib/rbac';
import { getValidSession } from '@/lib/session';
import { formatDateTime } from '@/modules/feedback/dates';
import { messages } from '@/modules/feedback/messages';
import { getForm } from '@/modules/feedback/service';
import { FeedbackAnswerForm } from './feedback-answer-form';

const t = messages.student;
export const metadata: Metadata = { title: t.title };

/** A short message card instead of the form (already answered, not open, not allowed). */
function Notice({ title, description }: { title: string; description: string }) {
  return (
    <Card data-testid="feedback-notice">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
    </Card>
  );
}

// FBK-04, FBK-06: answer one form. The service decides who may see it (enrolled students only here).
export default async function FeedbackFormPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getValidSession(await headers());
  if (!session) redirect(`/login?next=${encodeURIComponent(`/feedback/${id}`)}`);
  if (!can(session.role, 'feedback.submit')) redirect('/dashboard');

  const result = await getForm(session, id).then(
    (form) => ({ form, forbidden: null }),
    (error: unknown) => {
      if (error instanceof ApiError && error.code === 'NOT_FOUND') notFound();
      if (error instanceof ApiError && error.code === 'FORBIDDEN') {
        return { form: null, forbidden: error.message };
      }
      throw error;
    },
  );

  const back = (
    <Link href="/feedback" className={buttonVariants({ variant: 'ghost' })}>
      {t.back}
    </Link>
  );

  if (!result.form) {
    return (
      <main className="mx-auto w-full max-w-2xl space-y-6 p-4 sm:p-6">
        {back}
        <Notice title={t.forbiddenTitle} description={result.forbidden ?? ''} />
      </main>
    );
  }

  const { form } = result;
  let notice: { title: string; description: string } | null = null;
  if (form.alreadySubmitted) {
    notice = { title: t.alreadyTitle, description: t.alreadyDescription };
  } else if (form.status === 'scheduled') {
    notice = { title: t.notOpenYetTitle, description: t.notOpenYet(formatDateTime(form.opensAt)) };
  } else if (form.status === 'closed') {
    notice = { title: t.closedTitle, description: t.closed(formatDateTime(form.closesAt)) };
  }

  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 p-4 sm:p-6">
      {back}
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          {form.section.code} · {form.section.courseTitle}
        </h1>
        <p className="text-sm text-muted-foreground">
          {form.title} · {t.closes(formatDateTime(form.closesAt))}
        </p>
      </header>

      {notice ? (
        <Notice {...notice} />
      ) : (
        <FeedbackAnswerForm formId={form.id} questions={form.questions} />
      )}
    </main>
  );
}
