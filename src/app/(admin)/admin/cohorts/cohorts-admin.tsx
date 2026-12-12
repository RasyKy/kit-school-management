'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/patterns/empty-state';
import { ErrorState } from '@/components/patterns/error-state';
import { LoadingState } from '@/components/patterns/loading-state';
import { PageHeader } from '@/components/patterns/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api/client';
import { apiFieldErrors } from '@/lib/api/client-errors';
import type { components } from '@/lib/api/schema';
import { messages } from '@/modules/schedule/messages';
import { createCohortSchema, updateCohortSchema } from '@/modules/schedule/schemas';

type Cohort = components['schemas']['Cohort'];
type CohortFields = 'name' | 'programme' | 'year';
type FieldErrors = Partial<Record<CohortFields, string>>;
type FormTarget = 'create' | Cohort | null;

const t = messages.cohorts;

export function CohortsAdmin() {
  const [cohorts, setCohorts] = useState<Cohort[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  const [target, setTarget] = useState<FormTarget>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { data } = await api.GET('/cohorts');
        if (cancelled) return;
        if (!data) {
          setLoadFailed(true);
          return;
        }
        setCohorts(data.data);
        setLoadFailed(false);
      } catch {
        if (!cancelled) setLoadFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadCount]);

  function saveCohort(saved: Cohort, creating: boolean) {
    setCohorts((current) => {
      const next = creating
        ? [...(current ?? []), saved]
        : (current ?? []).map((cohort) => (cohort.id === saved.id ? saved : cohort));
      return next.sort((a, b) => a.name.localeCompare(b.name));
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
          <Button
            type="button"
            onClick={() => setTarget('create')}
            data-testid="cohorts-new-button"
          >
            {t.newCohort}
          </Button>
        }
      />

      {cohorts === null && !loadFailed ? <LoadingState label={t.loading} rows={3} /> : null}
      {loadFailed ? (
        <ErrorState title={t.loadErrorTitle} description={t.loadErrorDescription} action={retry} />
      ) : null}
      {cohorts && cohorts.length === 0 && !loadFailed ? (
        <EmptyState title={t.emptyTitle} description={t.emptyDescription} />
      ) : null}
      {cohorts && cohorts.length > 0 && !loadFailed ? (
        <section
          className="grid gap-4 md:grid-cols-2"
          aria-label={t.title}
          data-testid="cohorts-list"
        >
          {cohorts.map((cohort) => (
            <Card key={cohort.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <CardTitle className="break-words">{cohort.name}</CardTitle>
                  <p className="text-sm text-muted-foreground">{cohort.programme}</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setTarget(cohort)}
                  data-testid="cohort-edit-button"
                >
                  {t.editCohort}
                </Button>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">{t.yearLabel}</dt>
                    <dd>{cohort.year}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t.memberCountLabel}</dt>
                    <dd>{cohort.memberCount}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          ))}
        </section>
      ) : null}

      <CohortFormDialog target={target} onClose={() => setTarget(null)} onSaved={saveCohort} />
    </main>
  );
}

function CohortFormDialog({
  target,
  onClose,
  onSaved,
}: {
  target: FormTarget;
  onClose: () => void;
  onSaved: (cohort: Cohort, creating: boolean) => void;
}) {
  const key = target === null ? 'closed' : target === 'create' ? 'create' : target.id;
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      {target !== null ? (
        <CohortForm key={key} target={target} onClose={onClose} onSaved={onSaved} />
      ) : null}
    </Dialog>
  );
}

function CohortForm({
  target,
  onClose,
  onSaved,
}: {
  target: 'create' | Cohort;
  onClose: () => void;
  onSaved: (cohort: Cohort, creating: boolean) => void;
}) {
  const editing = target === 'create' ? null : target;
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
      programme: String(form.get('programme') ?? ''),
      year: Number(form.get('year')),
    };

    setPending(true);
    try {
      if (!editing) {
        const parsed = createCohortSchema.safeParse(values);
        if (!parsed.success) return setErrors(firstIssues(parsed.error.issues));
        const { data, error } = await api.POST('/cohorts', { body: parsed.data });
        if (data) return onSaved(data.data, true);
        setErrors(apiFieldErrors(error) as FieldErrors);
        if (Object.keys(apiFieldErrors(error)).length === 0) setFormError(true);
        return;
      }

      const changes: Partial<Record<CohortFields, string | number>> = {};
      if (values.name.trim() !== editing.name) changes.name = values.name;
      if (values.programme.trim() !== editing.programme) changes.programme = values.programme;
      if (values.year !== editing.year) changes.year = values.year;
      if (Object.keys(changes).length === 0) return onClose();

      const parsed = updateCohortSchema.safeParse(changes);
      if (!parsed.success) return setErrors(firstIssues(parsed.error.issues));
      const { data, error } = await api.PATCH('/cohorts/{id}', {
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
      const field = issue.path[0] as CohortFields | undefined;
      if (field && !found[field]) found[field] = issue.message;
    }
    return found;
  }

  function field(name: CohortFields) {
    return {
      'aria-invalid': errors[name] ? true : undefined,
      'aria-describedby': errors[name] ? `cohort-${name}-error` : undefined,
    };
  }

  function fieldError(name: CohortFields) {
    return errors[name] ? (
      <FieldError id={`cohort-${name}-error`}>{errors[name]}</FieldError>
    ) : null;
  }

  return (
    <DialogContent className="sm:max-w-md" data-testid="cohort-form-dialog">
      <DialogHeader>
        <DialogTitle>{editing ? t.editCohort : t.newCohort}</DialogTitle>
        <DialogDescription>{editing ? t.editDescription : t.createDescription}</DialogDescription>
      </DialogHeader>
      <form onSubmit={onSubmit} noValidate data-testid="cohort-form">
        <FieldGroup>
          <Field data-invalid={errors.name ? true : undefined}>
            <FieldLabel htmlFor="cohort-name">{t.nameLabel}</FieldLabel>
            <Input
              id="cohort-name"
              name="name"
              defaultValue={editing?.name ?? ''}
              maxLength={60}
              required
              {...field('name')}
              data-testid="cohort-name"
            />
            {fieldError('name')}
          </Field>
          <Field data-invalid={errors.programme ? true : undefined}>
            <FieldLabel htmlFor="cohort-programme">{t.programmeLabel}</FieldLabel>
            <Input
              id="cohort-programme"
              name="programme"
              defaultValue={editing?.programme ?? ''}
              maxLength={80}
              required
              {...field('programme')}
              data-testid="cohort-programme"
            />
            {fieldError('programme')}
          </Field>
          <Field data-invalid={errors.year ? true : undefined}>
            <FieldLabel htmlFor="cohort-year">{t.yearLabel}</FieldLabel>
            <Input
              id="cohort-year"
              name="year"
              type="number"
              min={1}
              max={6}
              step={1}
              defaultValue={editing?.year ?? 1}
              required
              {...field('year')}
              data-testid="cohort-year"
            />
            {fieldError('year')}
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
          <Button type="submit" disabled={pending} data-testid="cohort-save-button">
            {pending ? (editing ? t.saving : t.creating) : editing ? t.save : t.create}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
