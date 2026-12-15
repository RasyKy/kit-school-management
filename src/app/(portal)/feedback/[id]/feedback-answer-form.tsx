'use client';

import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import {
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import type { components } from '@/lib/api/schema';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { buildAnswers } from '@/modules/feedback/answer-form';
import { messages } from '@/modules/feedback/messages';

// FBK-04: one page, one click per rating, so a form takes well under 3 minutes.
// ANONYMITY: answers stay in this form until they are sent. No localStorage, analytics or console.

type Question = components['schemas']['Question'];
type ApiErrorBody = {
  error?: { message?: string; details?: { fieldErrors?: Record<string, string[]> } };
};

const t = messages.student;

/** A radio drawn as a button: the input is visually hidden but still keyboard and screen-reader friendly. */
const choiceClass = cn(
  'flex h-11 cursor-pointer items-center justify-center rounded-md border border-input px-3 text-sm font-medium transition-colors',
  'hover:bg-muted has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground',
  'has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2',
);

export function FeedbackAnswerForm({
  formId,
  questions,
}: {
  formId: string;
  questions: Question[];
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  /** Moves keyboard focus to the first question with a problem, so it is not missed on a phone. */
  function focusFirstError(next: Record<string, string>) {
    const first = questions.find((q) => next[q.id]);
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first.id}"]`)?.focus();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const data = new FormData(event.currentTarget);
    const { answers, errors: found } = buildAnswers(questions, (id) => {
      const value = data.get(id);
      return typeof value === 'string' ? value : null;
    });
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setFormError(messages.student.fixErrors);
      focusFirstError(found);
      return;
    }

    setPending(true);
    try {
      const { response, error } = await api.POST('/feedback/forms/{id}/responses', {
        params: { path: { id: formId } },
        body: { answers },
      });
      if (response.ok) {
        setSent(true);
        return;
      }
      const body = error as ApiErrorBody | undefined;
      const fieldErrors = body?.error?.details?.fieldErrors ?? {};
      const fromServer: Record<string, string> = {};
      for (const q of questions) {
        const first = fieldErrors[q.id]?.[0];
        if (first) fromServer[q.id] = first;
      }
      setErrors(fromServer);
      focusFirstError(fromServer);
      // 403 (closed meanwhile) and 409 (already submitted) carry a message written for students.
      setFormError(body?.error?.message ?? t.genericError);
    } catch {
      setFormError(t.genericError);
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <Card data-testid="feedback-success">
        <CardHeader>
          <CardTitle>
            <h2 tabIndex={-1} ref={(el) => el?.focus()} className="outline-none">
              {t.thanksTitle}
            </h2>
          </CardTitle>
          <CardDescription>{t.thanksDescription}</CardDescription>
        </CardHeader>
        <CardFooter>
          <Link href="/feedback" className={buttonVariants({ variant: 'outline' })}>
            {t.back}
          </Link>
        </CardFooter>
      </Card>
    );
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate data-testid="feedback-form">
      <FieldGroup>
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>{t.anonymousNote}</p>
          <p>{t.requiredNote}</p>
        </div>

        {questions.map((q) => {
          const error = errors[q.id];
          const errorId = `q-${q.id}-error`;
          const hintId = `q-${q.id}-hint`;
          const hasHint = q.type !== 'YES_NO';
          const describedBy = [hasHint ? hintId : null, error ? errorId : null]
            .filter(Boolean)
            .join(' ');
          return (
            <FieldSet
              key={q.id}
              data-invalid={error ? true : undefined}
              aria-describedby={describedBy || undefined}
              data-testid={`feedback-q-${q.order}`}
            >
              <FieldLegend>
                {q.order}. {q.text}{' '}
                {q.required ? (
                  <span aria-hidden="true" className="text-destructive">
                    {t.requiredMark}
                  </span>
                ) : (
                  <span className="font-normal text-muted-foreground">{t.optional}</span>
                )}
              </FieldLegend>

              {q.type === 'RATING_1_5' ? (
                <>
                  <div className="grid grid-cols-5 gap-2">
                    {t.ratingLabels.map((label, i) => (
                      <label key={label} className={choiceClass}>
                        <input
                          type="radio"
                          name={q.id}
                          value={i + 1}
                          required={q.required}
                          aria-label={t.rating(i + 1, label)}
                          className="sr-only"
                        />
                        <span aria-hidden="true">{i + 1}</span>
                      </label>
                    ))}
                  </div>
                  <FieldDescription id={hintId}>{t.scaleHint}</FieldDescription>
                </>
              ) : null}

              {q.type === 'YES_NO' ? (
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['yes', t.yes],
                      ['no', t.no],
                    ] as const
                  ).map(([value, label]) => (
                    <label key={value} className={choiceClass}>
                      <input
                        type="radio"
                        name={q.id}
                        value={value}
                        required={q.required}
                        className="sr-only"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              ) : null}

              {q.type === 'TEXT' ? (
                <>
                  <Textarea
                    name={q.id}
                    maxLength={2000}
                    rows={4}
                    aria-label={q.text}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={describedBy}
                  />
                  <FieldDescription id={hintId}>{t.textHint}</FieldDescription>
                </>
              ) : null}

              {error ? <FieldError id={errorId}>{error}</FieldError> : null}
            </FieldSet>
          );
        })}

        {formError ? (
          <p role="alert" className="text-sm text-destructive" data-testid="feedback-error">
            {formError}
          </p>
        ) : null}

        <Button type="submit" size="lg" disabled={pending} data-testid="feedback-submit">
          {pending ? t.submitting : t.submit}
        </Button>
      </FieldGroup>
    </form>
  );
}
