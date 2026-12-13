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
import { createCourseSchema, updateCourseSchema } from '@/modules/schedule/schemas';

type Course = components['schemas']['Course'];
type CourseFields = 'code' | 'title' | 'credits';
type FieldErrors = Partial<Record<CourseFields, string>>;
type FormTarget = 'create' | Course | null;
type LoadResult =
  { key: string; status: 'success'; courses: Course[] } | { key: string; status: 'error' };

const t = messages.courses;

export function CoursesAdmin() {
  const [search, setSearch] = useState('');
  const [result, setResult] = useState<LoadResult | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [target, setTarget] = useState<FormTarget>(null);
  const key = `${search.trim()}|${reloadCount}`;
  const currentResult = result?.key === key ? result : null;
  const courses = currentResult?.status === 'success' ? currentResult.courses : null;
  const loadFailed = currentResult?.status === 'error';

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { data } = await api.GET('/courses', {
          params: { query: search.trim() ? { q: search.trim() } : {} },
        });
        if (cancelled) return;
        setResult(data ? { key, status: 'success', courses: data.data } : { key, status: 'error' });
      } catch {
        if (!cancelled) setResult({ key, status: 'error' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key, search]);

  function saveCourse(_saved: Course, creating: boolean) {
    toast.success(creating ? t.toastCreated : t.toastSaved);
    setTarget(null);
    setReloadCount((count) => count + 1);
    if (creating) setSearch('');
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
            data-testid="courses-new-button"
          >
            {t.newCourse}
          </Button>
        }
      />

      <Field>
        <FieldLabel htmlFor="courses-search">{t.searchLabel}</FieldLabel>
        <Input
          id="courses-search"
          value={search}
          onChange={(event) => setSearch(event.currentTarget.value)}
          data-testid="courses-search"
        />
      </Field>

      {courses === null && !loadFailed ? <LoadingState label={t.loading} rows={3} /> : null}
      {loadFailed ? (
        <ErrorState title={t.loadErrorTitle} description={t.loadErrorDescription} action={retry} />
      ) : null}
      {courses && courses.length === 0 && !loadFailed ? (
        <EmptyState title={t.emptyTitle} description={t.emptyDescription} />
      ) : null}
      {courses && courses.length > 0 && !loadFailed ? (
        <section
          className="grid gap-4 md:grid-cols-2"
          aria-label={t.title}
          data-testid="courses-list"
        >
          {courses.map((course) => (
            <Card key={course.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <CardTitle className="break-words">{course.code}</CardTitle>
                  <p className="text-sm text-muted-foreground">{course.title}</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setTarget(course)}
                  data-testid="course-edit-button"
                >
                  {t.editCourse}
                </Button>
              </CardHeader>
              <CardContent className="text-sm">
                <p>
                  {t.creditsLabel}: {course.credits}
                </p>
              </CardContent>
            </Card>
          ))}
        </section>
      ) : null}

      <CourseFormDialog target={target} onClose={() => setTarget(null)} onSaved={saveCourse} />
    </main>
  );
}

function CourseFormDialog({
  target,
  onClose,
  onSaved,
}: {
  target: FormTarget;
  onClose: () => void;
  onSaved: (course: Course, creating: boolean) => void;
}) {
  const key = target === null ? 'closed' : target === 'create' ? 'create' : target.id;
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      {target !== null ? (
        <CourseForm key={key} target={target} onClose={onClose} onSaved={onSaved} />
      ) : null}
    </Dialog>
  );
}

function CourseForm({
  target,
  onClose,
  onSaved,
}: {
  target: 'create' | Course;
  onClose: () => void;
  onSaved: (course: Course, creating: boolean) => void;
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
      code: String(form.get('code') ?? ''),
      title: String(form.get('title') ?? ''),
      credits: Number(form.get('credits')),
    };

    setPending(true);
    try {
      if (!editing) {
        const parsed = createCourseSchema.safeParse(values);
        if (!parsed.success) {
          setErrors(firstIssues(parsed.error.issues));
          return;
        }
        const { data, error } = await api.POST('/courses', { body: parsed.data });
        if (data) return onSaved(data.data, true);
        setErrors(apiFieldErrors(error) as FieldErrors);
        if (Object.keys(apiFieldErrors(error)).length === 0) setFormError(true);
        return;
      }

      const changes: Partial<Record<CourseFields, string | number>> = {};
      if (values.code.trim() !== editing.code) changes.code = values.code;
      if (values.title.trim() !== editing.title) changes.title = values.title;
      if (values.credits !== editing.credits) changes.credits = values.credits;
      if (Object.keys(changes).length === 0) return onClose();

      const parsed = updateCourseSchema.safeParse(changes);
      if (!parsed.success) {
        setErrors(firstIssues(parsed.error.issues));
        return;
      }
      const { data, error } = await api.PATCH('/courses/{id}', {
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
      const field = issue.path[0] as CourseFields | undefined;
      if (field && !found[field]) found[field] = issue.message;
    }
    return found;
  }

  function field(name: CourseFields) {
    return {
      'aria-invalid': errors[name] ? true : undefined,
      'aria-describedby': errors[name] ? `course-${name}-error` : undefined,
    };
  }

  function fieldError(name: CourseFields) {
    return errors[name] ? (
      <FieldError id={`course-${name}-error`}>{errors[name]}</FieldError>
    ) : null;
  }

  return (
    <DialogContent className="sm:max-w-md" data-testid="course-form-dialog">
      <DialogHeader>
        <DialogTitle>{editing ? t.editCourse : t.newCourse}</DialogTitle>
        <DialogDescription>{editing ? t.editDescription : t.createDescription}</DialogDescription>
      </DialogHeader>
      <form onSubmit={onSubmit} noValidate data-testid="course-form">
        <FieldGroup>
          <Field data-invalid={errors.code ? true : undefined}>
            <FieldLabel htmlFor="course-code">{t.codeLabel}</FieldLabel>
            <Input
              id="course-code"
              name="code"
              defaultValue={editing?.code ?? ''}
              maxLength={8}
              required
              {...field('code')}
              data-testid="course-code"
            />
            {fieldError('code')}
          </Field>
          <Field data-invalid={errors.title ? true : undefined}>
            <FieldLabel htmlFor="course-title">{t.titleLabel}</FieldLabel>
            <Input
              id="course-title"
              name="title"
              defaultValue={editing?.title ?? ''}
              maxLength={120}
              required
              {...field('title')}
              data-testid="course-title"
            />
            {fieldError('title')}
          </Field>
          <Field data-invalid={errors.credits ? true : undefined}>
            <FieldLabel htmlFor="course-credits">{t.creditsLabel}</FieldLabel>
            <Input
              id="course-credits"
              name="credits"
              type="number"
              min={0}
              max={10}
              step={1}
              defaultValue={editing?.credits ?? 3}
              required
              {...field('credits')}
              data-testid="course-credits"
            />
            {fieldError('credits')}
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
          <Button type="submit" disabled={pending} data-testid="course-save-button">
            {pending ? (editing ? t.saving : t.creating) : editing ? t.save : t.create}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
