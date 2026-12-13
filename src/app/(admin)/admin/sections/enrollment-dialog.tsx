'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/patterns/empty-state';
import { ErrorState } from '@/components/patterns/error-state';
import { LoadingState } from '@/components/patterns/loading-state';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { messages } from '@/modules/schedule/messages';
import { enrollStudentsSchema } from '@/modules/schedule/schemas';

type Section = components['schemas']['Section'];
type SectionDetail = components['schemas']['SectionDetail'];
type User = components['schemas']['User'];
type Cohort = components['schemas']['Cohort'];
type CapacityWarning = components['schemas']['CapacityWarning'];
type Mode = 'students' | 'cohort';

const t = messages.sections;

async function fetchSection(id: string): Promise<SectionDetail> {
  const { data } = await api.GET('/sections/{id}', { params: { path: { id } } });
  if (!data) throw new Error(t.detailErrorTitle);
  return data.data;
}

export function EnrollmentDialog({
  target,
  cohorts,
  onClose,
  onChanged,
}: {
  target: Section | null;
  cohorts: Cohort[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const key = target?.id ?? 'closed';
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      {target ? (
        <EnrollmentPanel
          key={key}
          section={target}
          cohorts={cohorts}
          onClose={onClose}
          onChanged={onChanged}
        />
      ) : null}
    </Dialog>
  );
}

function EnrollmentPanel({
  section,
  cohorts,
  onClose,
  onChanged,
}: {
  section: Section;
  cohorts: Cohort[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [detail, setDetail] = useState<SectionDetail | null>(null);
  const [detailFailed, setDetailFailed] = useState(false);
  const [mode, setMode] = useState<Mode>('students');
  const [cohortId, setCohortId] = useState(cohorts[0]?.id ?? '');
  const [studentSearch, setStudentSearch] = useState('');
  const [studentResult, setStudentResult] = useState<{
    key: string;
    users: User[];
    failed: boolean;
  } | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState(false);
  const [summary, setSummary] = useState('');
  const [warnings, setWarnings] = useState<CapacityWarning[]>([]);

  useEffect(() => {
    let cancelled = false;
    void fetchSection(section.id)
      .then((result) => {
        if (!cancelled) {
          setDetail(result);
          setDetailFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setDetailFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [section.id]);

  const query = studentSearch.trim();
  const studentKey = `${query}|${detail?.students.length ?? 0}`;
  useEffect(() => {
    if (mode !== 'students' || query.length < 2) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const { data } = await api.GET('/users', {
            params: { query: { role: 'STUDENT', q: query, page: 1, pageSize: 20 } },
          });
          if (!cancelled) {
            setStudentResult(
              data
                ? { key: studentKey, users: data.data, failed: false }
                : { key: studentKey, users: [], failed: true },
            );
          }
        } catch {
          if (!cancelled) setStudentResult({ key: studentKey, users: [], failed: true });
        }
      })();
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode, query, studentKey]);

  const enrolledIds = new Set(detail?.students.map((student) => student.id) ?? []);
  const searchActive = mode === 'students' && query.length >= 2;
  const students = searchActive && studentResult?.key === studentKey ? studentResult.users : [];
  const studentSearchFailed =
    searchActive && studentResult?.key === studentKey && studentResult.failed;

  async function reloadDetail() {
    try {
      setDetail(await fetchSection(section.id));
      setDetailFailed(false);
    } catch {
      setDetailFailed(true);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(false);
    setSummary('');
    setWarnings([]);
    const values = mode === 'cohort' ? { cohortId } : { studentIds: selectedIds };
    const parsed = enrollStudentsSchema.safeParse(values);
    if (!parsed.success) {
      setFormError(true);
      return;
    }

    setPending(true);
    try {
      const { data, error } = await api.POST('/sections/{id}/enrollments', {
        params: { path: { id: section.id } },
        body: parsed.data,
      });
      if (!data) {
        if (error) setFormError(true);
        return;
      }
      setSummary(t.enrollmentSummary(data.data.added, data.data.skipped));
      setWarnings(data.data.warnings);
      setSelectedIds([]);
      await reloadDetail();
      onChanged();
      toast.success(t.toastEnrollmentSaved);
    } catch {
      setFormError(true);
    } finally {
      setPending(false);
    }
  }

  async function removeStudent(studentId: string) {
    setFormError(false);
    setPending(true);
    try {
      const { error } = await api.DELETE('/sections/{id}/enrollments/{studentId}', {
        params: { path: { id: section.id, studentId } },
      });
      if (error) {
        setFormError(true);
        return;
      }
      await reloadDetail();
      onChanged();
      toast.success(t.toastStudentRemoved);
    } catch {
      setFormError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <DialogContent className="sm:max-w-2xl" data-testid="section-enrollment-dialog">
      <DialogHeader>
        <DialogTitle>
          {t.enrollmentTitle}: {section.code}
        </DialogTitle>
        <DialogDescription>{t.description}</DialogDescription>
      </DialogHeader>

      {detail === null && !detailFailed ? <LoadingState label={t.loadingDetail} rows={3} /> : null}
      {detailFailed ? (
        <ErrorState
          title={t.detailErrorTitle}
          description={t.detailErrorDescription}
          action={
            <Button type="button" variant="outline" onClick={() => void reloadDetail()}>
              {t.retry}
            </Button>
          }
        />
      ) : null}
      {detail ? (
        <div className="space-y-6">
          <section aria-labelledby="section-roster-heading" className="space-y-3">
            <h2 id="section-roster-heading" className="text-lg font-semibold">
              {t.rosterTitle} ({detail.students.length})
            </h2>
            {detail.students.length === 0 ? (
              <EmptyState title={t.rosterEmpty} />
            ) : (
              <ul className="space-y-2" data-testid="section-roster">
                {detail.students.map((student) => (
                  <li
                    key={student.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                  >
                    <span>
                      {student.name}
                      {student.studentCode ? ` (${student.studentCode})` : ''}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label={t.unenrollLabel(student.name)}
                      disabled={pending}
                      onClick={() => void removeStudent(student.id)}
                    >
                      {t.unenroll}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <form onSubmit={onSubmit} noValidate className="space-y-4" data-testid="enrollment-form">
            <Field>
              <FieldLabel htmlFor="enrollment-mode">{t.enrollModeLabel}</FieldLabel>
              <Select
                value={mode}
                items={{ students: t.studentsMode, cohort: t.cohortMode }}
                onValueChange={(value) => {
                  if (value === 'students' || value === 'cohort') setMode(value);
                  setSummary('');
                  setWarnings([]);
                  setFormError(false);
                }}
              >
                <SelectTrigger id="enrollment-mode" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="students">{t.studentsMode}</SelectItem>
                  <SelectItem value="cohort">{t.cohortMode}</SelectItem>
                </SelectContent>
              </Select>
            </Field>

            {mode === 'cohort' ? (
              <Field>
                <FieldLabel htmlFor="enrollment-cohort">{t.cohortToEnrollLabel}</FieldLabel>
                <Select
                  value={cohortId}
                  items={Object.fromEntries(cohorts.map((cohort) => [cohort.id, cohort.name]))}
                  onValueChange={(value) => value && setCohortId(value)}
                  disabled={cohorts.length === 0}
                >
                  <SelectTrigger id="enrollment-cohort" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {cohorts.map((cohort) => (
                      <SelectItem key={cohort.id} value={cohort.id}>
                        {cohort.name} ({cohort.memberCount})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            ) : (
              <div className="space-y-3">
                <Field>
                  <FieldLabel htmlFor="enrollment-student-search">
                    {t.studentSearchLabel}
                  </FieldLabel>
                  <Input
                    id="enrollment-student-search"
                    value={studentSearch}
                    onChange={(event) => setStudentSearch(event.currentTarget.value)}
                    aria-describedby="enrollment-student-hint"
                    data-testid="enrollment-student-search"
                  />
                  <p id="enrollment-student-hint" className="text-sm text-muted-foreground">
                    {t.studentSearchHint}
                  </p>
                </Field>
                {studentSearchFailed ? (
                  <p role="alert" className="text-sm text-destructive">
                    {t.enrollmentError}
                  </p>
                ) : null}
                {query.length >= 2 && !studentSearchFailed && students.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t.noStudentsFound}</p>
                ) : null}
                {students.length > 0 ? (
                  <fieldset className="space-y-2">
                    <legend className="mb-2 text-sm font-medium">{t.studentSelectLabel}</legend>
                    {students
                      .filter((student) => !enrolledIds.has(student.id))
                      .map((student) => (
                        <label
                          key={student.id}
                          className="flex items-center gap-3 rounded-lg border p-3 text-sm"
                        >
                          <Checkbox
                            checked={selectedIds.includes(student.id)}
                            onCheckedChange={(checked) => {
                              setSelectedIds((ids) =>
                                checked === true
                                  ? [...new Set([...ids, student.id])]
                                  : ids.filter((id) => id !== student.id),
                              );
                            }}
                          />
                          <span>
                            {student.name}
                            {student.studentCode ? ` (${student.studentCode})` : ''}
                          </span>
                        </label>
                      ))}
                  </fieldset>
                ) : null}
              </div>
            )}

            {summary ? (
              <p role="status" className="text-sm text-success">
                {summary}
              </p>
            ) : null}
            {warnings.map((warning) => (
              <p key={warning.sessionId} role="status" className="text-sm text-warning">
                {t.capacityWarning(
                  warning.section,
                  warning.room,
                  warning.enrolledCount,
                  warning.roomCapacity,
                )}
              </p>
            ))}
            {formError ? <FieldError role="alert">{t.enrollmentError}</FieldError> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
                {t.cancel}
              </Button>
              <Button
                type="submit"
                disabled={pending || (mode === 'cohort' ? !cohortId : selectedIds.length === 0)}
                data-testid="enrollment-submit"
              >
                {pending ? t.enrolling : t.enroll}
              </Button>
            </DialogFooter>
          </form>
        </div>
      ) : null}
    </DialogContent>
  );
}
