'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/patterns/empty-state';
import { ErrorState } from '@/components/patterns/error-state';
import { LoadingState } from '@/components/patterns/loading-state';
import { PageHeader } from '@/components/patterns/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api/client';
import { apiFieldErrors } from '@/lib/api/client-errors';
import type { components } from '@/lib/api/schema';
import { messages } from '@/modules/schedule/messages';
import { createTermSchema, updateTermSchema } from '@/modules/schedule/schemas';

type Term = components['schemas']['Term'];
type TermFields = 'name' | 'startDate' | 'endDate' | 'isCurrent';
type FieldErrors = Partial<Record<TermFields, string>>;
type FormTarget = 'create' | Term | null;

const t = messages.terms;

export function TermsAdmin() {
  const [terms, setTerms] = useState<Term[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  const [target, setTarget] = useState<FormTarget>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { data } = await api.GET('/terms');
        if (cancelled) return;
        if (!data) {
          setLoadFailed(true);
          return;
        }
        setTerms(data.data);
        setLoadFailed(false);
      } catch {
        if (!cancelled) setLoadFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadCount]);

  function saveTerm(saved: Term, creating: boolean) {
    setTerms((existing) => {
      const current = existing ?? [];
      const switched = saved.isCurrent
        ? current.map((term) => (term.id === saved.id ? term : { ...term, isCurrent: false }))
        : current;
      const next = creating
        ? [...switched, saved]
        : switched.map((term) => (term.id === saved.id ? saved : term));
      return next.sort((a, b) => b.startDate.localeCompare(a.startDate));
    });
    toast.success(creating ? t.toastCreated : t.toastSaved);
    setTarget(null);
  }

  const retry = (
    <Button type="button" variant="outline" onClick={() => setReloadCount((count) => count + 1)}>
      {t.retry}
    </Button>
  );

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title={t.title}
        description={t.description}
        action={
          <Button type="button" onClick={() => setTarget('create')} data-testid="terms-new-button">
            {t.newTerm}
          </Button>
        }
      />

      {terms === null && !loadFailed ? <LoadingState label={t.loading} rows={3} /> : null}
      {loadFailed ? (
        <ErrorState title={t.loadErrorTitle} description={t.loadErrorDescription} action={retry} />
      ) : null}
      {terms && terms.length === 0 && !loadFailed ? (
        <EmptyState title={t.emptyTitle} description={t.emptyDescription} />
      ) : null}
      {terms && terms.length > 0 && !loadFailed ? (
        <section className="space-y-4" aria-label={t.title} data-testid="terms-list">
          {terms.map((term) => (
            <Card key={term.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div className="min-w-0 space-y-2">
                  <CardTitle className="break-words">{term.name}</CardTitle>
                  <Badge
                    variant="outline"
                    className={
                      term.isCurrent
                        ? 'border-transparent bg-success/10 text-success'
                        : 'border-transparent bg-muted text-muted-foreground'
                    }
                  >
                    {term.isCurrent ? t.current : t.notCurrent}
                  </Badge>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setTarget(term)}
                  data-testid="term-edit-button"
                >
                  {t.editTerm}
                </Button>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">{t.startDateLabel}</dt>
                    <dd>{formatDate(term.startDate)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t.endDateLabel}</dt>
                    <dd>{formatDate(term.endDate)}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          ))}
        </section>
      ) : null}

      <TermFormDialog target={target} onClose={() => setTarget(null)} onSaved={saveTerm} />
    </main>
  );
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Phnom_Penh',
    dateStyle: 'medium',
  }).format(new Date(`${value}T12:00:00Z`));
}

function TermFormDialog({
  target,
  onClose,
  onSaved,
}: {
  target: FormTarget;
  onClose: () => void;
  onSaved: (term: Term, creating: boolean) => void;
}) {
  const key = target === null ? 'closed' : target === 'create' ? 'create' : target.id;
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      {target !== null ? (
        <TermForm key={key} target={target} onClose={onClose} onSaved={onSaved} />
      ) : null}
    </Dialog>
  );
}

function TermForm({
  target,
  onClose,
  onSaved,
}: {
  target: 'create' | Term;
  onClose: () => void;
  onSaved: (term: Term, creating: boolean) => void;
}) {
  const editing = target === 'create' ? null : target;
  const [isCurrent, setIsCurrent] = useState(editing?.isCurrent ?? false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setFormError(false);
    const form = new FormData(event.currentTarget);
    const values = {
      name: String(form.get('name') ?? ''),
      startDate: String(form.get('startDate') ?? ''),
      endDate: String(form.get('endDate') ?? ''),
      isCurrent,
    };

    setPending(true);
    try {
      if (!editing) {
        const parsed = createTermSchema.safeParse(values);
        if (!parsed.success) return setErrors(firstIssues(parsed.error.issues));
        const { data, error } = await api.POST('/terms', { body: parsed.data });
        if (data) return onSaved(data.data, true);
        setErrors(apiFieldErrors(error) as FieldErrors);
        if (Object.keys(apiFieldErrors(error)).length === 0) setFormError(true);
        return;
      }

      const changes: Partial<Record<TermFields, string | boolean>> = {};
      if (values.name.trim() !== editing.name) changes.name = values.name;
      if (values.startDate !== editing.startDate) changes.startDate = values.startDate;
      if (values.endDate !== editing.endDate) changes.endDate = values.endDate;
      if (isCurrent !== editing.isCurrent) changes.isCurrent = isCurrent;
      if (Object.keys(changes).length === 0) return onClose();

      const parsed = updateTermSchema.safeParse(changes);
      if (!parsed.success) return setErrors(firstIssues(parsed.error.issues));
      const { data, error } = await api.PATCH('/terms/{id}', {
        params: { path: { id: editing.id } },
        body: parsed.data,
      });
      if (data) return onSaved(data.data, false);
      setErrors(apiFieldErrors(error) as FieldErrors);
      if (Object.keys(apiFieldErrors(error)).length === 0) setFormError(true);
    } catch {
      setFormError(true);
    } finally {
      setPending(false);
    }
  }

  function firstIssues(issues: { path: PropertyKey[]; message: string }[]): FieldErrors {
    const found: FieldErrors = {};
    for (const issue of issues) {
      const field = issue.path[0] as TermFields | undefined;
      if (field && !found[field]) found[field] = issue.message;
    }
    return found;
  }

  function field(name: TermFields) {
    return {
      'aria-invalid': errors[name] ? true : undefined,
      'aria-describedby': errors[name] ? `term-${name}-error` : undefined,
    };
  }

  function fieldError(name: TermFields) {
    return errors[name] ? <FieldError id={`term-${name}-error`}>{errors[name]}</FieldError> : null;
  }

  return (
    <DialogContent className="sm:max-w-md" data-testid="term-form-dialog">
      <DialogHeader>
        <DialogTitle>{editing ? t.editTerm : t.newTerm}</DialogTitle>
        <DialogDescription>{editing ? t.editDescription : t.createDescription}</DialogDescription>
      </DialogHeader>
      <form onSubmit={onSubmit} noValidate data-testid="term-form">
        <FieldGroup>
          <Field data-invalid={errors.name ? true : undefined}>
            <FieldLabel htmlFor="term-name">{t.nameLabel}</FieldLabel>
            <Input
              id="term-name"
              name="name"
              defaultValue={editing?.name ?? ''}
              maxLength={60}
              required
              {...field('name')}
              data-testid="term-name"
            />
            {fieldError('name')}
          </Field>
          <Field data-invalid={errors.startDate ? true : undefined}>
            <FieldLabel htmlFor="term-start-date">{t.startDateLabel}</FieldLabel>
            <Input
              id="term-start-date"
              name="startDate"
              type="date"
              defaultValue={editing?.startDate ?? ''}
              required
              {...field('startDate')}
              data-testid="term-start-date"
            />
            {fieldError('startDate')}
          </Field>
          <Field data-invalid={errors.endDate ? true : undefined}>
            <FieldLabel htmlFor="term-end-date">{t.endDateLabel}</FieldLabel>
            <Input
              id="term-end-date"
              name="endDate"
              type="date"
              defaultValue={editing?.endDate ?? ''}
              required
              {...field('endDate')}
              data-testid="term-end-date"
            />
            {fieldError('endDate')}
          </Field>
          <Field>
            <div className="flex items-start gap-3">
              <Checkbox
                id="term-is-current"
                checked={isCurrent}
                onCheckedChange={(checked) => setIsCurrent(checked === true)}
                data-testid="term-is-current"
              />
              <div className="space-y-1">
                <FieldLabel htmlFor="term-is-current">{t.isCurrentLabel}</FieldLabel>
                <FieldDescription>{t.currentHint}</FieldDescription>
              </div>
            </div>
            {fieldError('isCurrent')}
          </Field>
          {formError ? (
            <p role="alert" className="text-sm text-destructive">
              {t.genericError}
            </p>
          ) : null}
        </FieldGroup>
        <DialogFooter className="mt-6">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            {t.cancel}
          </Button>
          <Button type="submit" disabled={pending} data-testid="term-save-button">
            {pending ? (editing ? t.saving : t.creating) : editing ? t.save : t.create}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
