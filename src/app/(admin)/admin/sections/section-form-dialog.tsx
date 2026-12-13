'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { api } from '@/lib/api/client';
import { apiFieldErrors } from '@/lib/api/client-errors';
import type { components } from '@/lib/api/schema';
import { messages } from '@/modules/schedule/messages';
import { createSectionSchema, updateSectionSchema } from '@/modules/schedule/schemas';

type Section = components['schemas']['Section'];
type Options = {
  terms: components['schemas']['Term'][];
  courses: components['schemas']['Course'][];
  cohorts: components['schemas']['Cohort'][];
  teachers: components['schemas']['User'][];
};
type FormTarget = 'create' | Section | null;
type SectionFields = 'courseId' | 'termId' | 'teacherId' | 'cohortId' | 'label' | 'capacity';
type FieldErrors = Partial<Record<SectionFields, string>>;

const t = messages.sections;
const NO_COHORT = 'none';

export function SectionFormDialog({
  target,
  options,
  onClose,
  onSaved,
}: {
  target: FormTarget;
  options: Options;
  onClose: () => void;
  onSaved: () => void;
}) {
  const key = target === null ? 'closed' : target === 'create' ? 'create' : target.id;
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      {target !== null ? (
        <SectionForm
          key={key}
          target={target}
          options={options}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </Dialog>
  );
}

function SectionForm({
  target,
  options,
  onClose,
  onSaved,
}: {
  target: 'create' | Section;
  options: Options;
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = target === 'create' ? null : target;
  const [courseId, setCourseId] = useState(editing?.course.id ?? options.courses[0]?.id ?? '');
  const [termId, setTermId] = useState(
    editing?.termId ??
      options.terms.find((term) => term.isCurrent)?.id ??
      options.terms[0]?.id ??
      '',
  );
  const [teacherId, setTeacherId] = useState(editing?.teacher.id ?? options.teachers[0]?.id ?? '');
  const [cohortId, setCohortId] = useState(editing?.cohort?.id ?? NO_COHORT);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState(false);
  const [pending, setPending] = useState(false);
  const courseItems = Object.fromEntries(options.courses.map((course) => [course.id, course.code]));
  const termItems = Object.fromEntries(options.terms.map((term) => [term.id, term.name]));
  const teacherItems = Object.fromEntries(
    options.teachers.map((teacher) => [teacher.id, teacher.name]),
  );
  const cohortItems = {
    [NO_COHORT]: t.noCohort,
    ...Object.fromEntries(options.cohorts.map((cohort) => [cohort.id, cohort.name])),
  };

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setFormError(false);
    const form = new FormData(event.currentTarget);
    const label = String(form.get('label') ?? '');
    const capacity = Number(form.get('capacity'));

    setPending(true);
    try {
      if (!editing) {
        const values = {
          courseId,
          termId,
          teacherId,
          ...(cohortId !== NO_COHORT ? { cohortId } : {}),
          label,
          capacity,
        };
        const parsed = createSectionSchema.safeParse(values);
        if (!parsed.success) {
          setErrors(firstIssues(parsed.error.issues));
          return;
        }
        const { data, error } = await api.POST('/sections', { body: parsed.data });
        if (data) return onSaved();
        setErrors(apiFieldErrors(error) as FieldErrors);
        if (Object.keys(apiFieldErrors(error)).length === 0) setFormError(true);
        return;
      }

      const changes: Partial<Record<SectionFields, string | number | null>> = {};
      if (teacherId !== editing.teacher.id) changes.teacherId = teacherId;
      if (cohortId !== (editing.cohort?.id ?? NO_COHORT)) {
        changes.cohortId = cohortId === NO_COHORT ? null : cohortId;
      }
      if (label.trim() !== editing.label) changes.label = label;
      if (capacity !== editing.capacity) changes.capacity = capacity;
      if (Object.keys(changes).length === 0) return onClose();

      const parsed = updateSectionSchema.safeParse(changes);
      if (!parsed.success) {
        setErrors(firstIssues(parsed.error.issues));
        return;
      }
      const { data, error } = await api.PATCH('/sections/{id}', {
        params: { path: { id: editing.id } },
        body: parsed.data,
      });
      if (data) return onSaved();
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
      const field = issue.path[0] as SectionFields | undefined;
      if (field && !found[field]) found[field] = issue.message;
    }
    return found;
  }

  function field(name: SectionFields) {
    return {
      'aria-invalid': errors[name] ? true : undefined,
      'aria-describedby': errors[name] ? `section-${name}-error` : undefined,
    };
  }

  function fieldError(name: SectionFields) {
    return errors[name] ? (
      <FieldError id={`section-${name}-error`}>{errors[name]}</FieldError>
    ) : null;
  }

  return (
    <DialogContent className="sm:max-w-lg" data-testid="section-form-dialog">
      <DialogHeader>
        <DialogTitle>{editing ? t.editSection : t.newSection}</DialogTitle>
        <DialogDescription>{editing ? t.editDescription : t.createDescription}</DialogDescription>
      </DialogHeader>
      <form onSubmit={onSubmit} noValidate data-testid="section-form">
        <FieldGroup>
          {editing ? (
            <>
              <Field>
                <FieldLabel>{t.courseLabel}</FieldLabel>
                <p className="text-sm">
                  {editing.course.code} — {editing.course.title}
                </p>
              </Field>
              <Field>
                <FieldLabel>{t.termLabel}</FieldLabel>
                <p className="text-sm">
                  {options.terms.find((term) => term.id === editing.termId)?.name ?? editing.termId}
                </p>
              </Field>
            </>
          ) : (
            <>
              <Field data-invalid={errors.courseId ? true : undefined}>
                <FieldLabel htmlFor="section-course">{t.courseLabel}</FieldLabel>
                <Select
                  value={courseId}
                  items={courseItems}
                  onValueChange={(value) => value && setCourseId(value)}
                  disabled={options.courses.length === 0}
                >
                  <SelectTrigger
                    id="section-course"
                    className="w-full"
                    aria-invalid={errors.courseId ? true : undefined}
                    aria-describedby={errors.courseId ? 'section-courseId-error' : undefined}
                    data-testid="section-course"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {options.courses.map((course) => (
                      <SelectItem key={course.id} value={course.id}>
                        {course.code} — {course.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldError('courseId')}
              </Field>
              <Field data-invalid={errors.termId ? true : undefined}>
                <FieldLabel htmlFor="section-term">{t.termLabel}</FieldLabel>
                <Select
                  value={termId}
                  items={termItems}
                  onValueChange={(value) => value && setTermId(value)}
                  disabled={options.terms.length === 0}
                >
                  <SelectTrigger
                    id="section-term"
                    className="w-full"
                    aria-invalid={errors.termId ? true : undefined}
                    aria-describedby={errors.termId ? 'section-termId-error' : undefined}
                    data-testid="section-term"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {options.terms.map((term) => (
                      <SelectItem key={term.id} value={term.id}>
                        {term.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldError('termId')}
              </Field>
            </>
          )}
          <Field data-invalid={errors.teacherId ? true : undefined}>
            <FieldLabel htmlFor="section-teacher">{t.teacherLabel}</FieldLabel>
            <Select
              value={teacherId}
              items={teacherItems}
              onValueChange={(value) => value && setTeacherId(value)}
              disabled={options.teachers.length === 0}
            >
              <SelectTrigger
                id="section-teacher"
                className="w-full"
                aria-invalid={errors.teacherId ? true : undefined}
                aria-describedby={errors.teacherId ? 'section-teacherId-error' : undefined}
                data-testid="section-teacher"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.teachers.map((teacher) => (
                  <SelectItem key={teacher.id} value={teacher.id}>
                    {teacher.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {fieldError('teacherId')}
          </Field>
          <Field data-invalid={errors.cohortId ? true : undefined}>
            <FieldLabel htmlFor="section-cohort">{t.cohortLabel}</FieldLabel>
            <Select
              value={cohortId}
              items={cohortItems}
              onValueChange={(value) => value && setCohortId(value)}
            >
              <SelectTrigger
                id="section-cohort"
                className="w-full"
                aria-invalid={errors.cohortId ? true : undefined}
                aria-describedby={errors.cohortId ? 'section-cohortId-error' : undefined}
                data-testid="section-cohort"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_COHORT}>{t.noCohort}</SelectItem>
                {options.cohorts.map((cohort) => (
                  <SelectItem key={cohort.id} value={cohort.id}>
                    {cohort.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {fieldError('cohortId')}
          </Field>
          <Field data-invalid={errors.label ? true : undefined}>
            <FieldLabel htmlFor="section-label">{t.labelLabel}</FieldLabel>
            <Input
              id="section-label"
              name="label"
              defaultValue={editing?.label ?? 'A'}
              maxLength={4}
              required
              {...field('label')}
              data-testid="section-label"
            />
            {fieldError('label')}
          </Field>
          <Field data-invalid={errors.capacity ? true : undefined}>
            <FieldLabel htmlFor="section-capacity">{t.capacityLabel}</FieldLabel>
            <Input
              id="section-capacity"
              name="capacity"
              type="number"
              min={1}
              max={1000}
              step={1}
              defaultValue={editing?.capacity ?? 40}
              required
              {...field('capacity')}
              data-testid="section-capacity"
            />
            {fieldError('capacity')}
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
          <Button
            type="submit"
            disabled={
              pending ||
              options.courses.length === 0 ||
              options.terms.length === 0 ||
              options.teachers.length === 0
            }
            data-testid="section-save-button"
          >
            {pending ? (editing ? t.saving : t.creating) : editing ? t.save : t.create}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
