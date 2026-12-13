'use client';

import { useEffect, useState } from 'react';
import { EmptyState } from '@/components/patterns/empty-state';
import { ErrorState } from '@/components/patterns/error-state';
import { LoadingState } from '@/components/patterns/loading-state';
import { PageHeader } from '@/components/patterns/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldLabel } from '@/components/ui/field';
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
import { EnrollmentDialog } from './enrollment-dialog';
import { SectionFormDialog } from './section-form-dialog';

type Section = components['schemas']['Section'];
type Term = components['schemas']['Term'];
type Course = components['schemas']['Course'];
type Cohort = components['schemas']['Cohort'];
type User = components['schemas']['User'];
type Options = { terms: Term[]; courses: Course[]; cohorts: Cohort[]; teachers: User[] };
type SectionLoad =
  | { key: string; status: 'success'; sections: Section[]; total: number }
  | { key: string; status: 'error' };
type FormTarget = 'create' | Section | null;
type Filter = 'all' | string;

const t = messages.sections;
const PAGE_SIZE = 20;

export function SectionsAdmin() {
  const [options, setOptions] = useState<Options | null>(null);
  const [optionsError, setOptionsError] = useState(false);
  const [optionsReload, setOptionsReload] = useState(0);
  const [termFilter, setTermFilter] = useState('');
  const [courseFilter, setCourseFilter] = useState<Filter>('all');
  const [cohortFilter, setCohortFilter] = useState<Filter>('all');
  const [teacherFilter, setTeacherFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const [reloadCount, setReloadCount] = useState(0);
  const [loadResult, setLoadResult] = useState<SectionLoad | null>(null);
  const [formTarget, setFormTarget] = useState<FormTarget>(null);
  const [enrollmentTarget, setEnrollmentTarget] = useState<Section | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [termsResult, coursesResult, cohortsResult, teachersResult] = await Promise.all([
          api.GET('/terms'),
          api.GET('/courses'),
          api.GET('/cohorts'),
          api.GET('/users', { params: { query: { role: 'TEACHER', page: 1, pageSize: 100 } } }),
        ]);
        if (
          !termsResult.data ||
          !coursesResult.data ||
          !cohortsResult.data ||
          !teachersResult.data
        ) {
          throw new Error('Section options could not be loaded.');
        }
        if (cancelled) return;
        const nextOptions: Options = {
          terms: termsResult.data.data,
          courses: coursesResult.data.data,
          cohorts: cohortsResult.data.data,
          teachers: teachersResult.data.data,
        };
        setOptions(nextOptions);
        const currentTerm = nextOptions.terms.find((term) => term.isCurrent);
        if (currentTerm) setTermFilter((selected) => selected || currentTerm.id);
        setOptionsError(false);
      } catch {
        if (!cancelled) setOptionsError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [optionsReload]);

  const key = [termFilter, courseFilter, cohortFilter, teacherFilter, page, reloadCount].join('|');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { data } = await api.GET('/sections', {
          params: {
            query: {
              page,
              pageSize: PAGE_SIZE,
              ...(termFilter ? { termId: termFilter } : {}),
              ...(courseFilter !== 'all' ? { courseId: courseFilter } : {}),
              ...(cohortFilter !== 'all' ? { cohortId: cohortFilter } : {}),
              ...(teacherFilter !== 'all' ? { teacherId: teacherFilter } : {}),
            },
          },
        });
        if (cancelled) return;
        setLoadResult(
          data
            ? { key, status: 'success', sections: data.data, total: data.total }
            : { key, status: 'error' },
        );
      } catch {
        if (!cancelled) setLoadResult({ key, status: 'error' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key, page, termFilter, courseFilter, cohortFilter, teacherFilter]);

  const currentResult = loadResult?.key === key ? loadResult : null;
  const sections = currentResult?.status === 'success' ? currentResult.sections : null;
  const total = currentResult?.status === 'success' ? currentResult.total : 0;
  const loadFailed = currentResult?.status === 'error';
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentTerm = options?.terms.find((term) => term.isCurrent);
  const termItems = Object.fromEntries((options?.terms ?? []).map((term) => [term.id, term.name]));
  const courseItems = {
    all: t.allCourses,
    ...Object.fromEntries((options?.courses ?? []).map((course) => [course.id, course.code])),
  };
  const cohortItems = {
    all: t.allCohorts,
    ...Object.fromEntries((options?.cohorts ?? []).map((cohort) => [cohort.id, cohort.name])),
  };
  const teacherItems = {
    all: t.allTeachers,
    ...Object.fromEntries((options?.teachers ?? []).map((teacher) => [teacher.id, teacher.name])),
  };
  const termValue = termFilter || currentTerm?.id || '';

  function changeFilter(setter: (value: string) => void, value: string) {
    setter(value);
    setPage(1);
  }

  const retry = (
    <Button
      type="button"
      variant="outline"
      onClick={() => {
        setOptionsReload((count) => count + 1);
        setReloadCount((count) => count + 1);
      }}
    >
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
            onClick={() => setFormTarget('create')}
            data-testid="sections-new-button"
          >
            {t.newSection}
          </Button>
        }
      />

      {optionsError ? (
        <ErrorState title={t.loadErrorTitle} description={t.loadErrorDescription} action={retry} />
      ) : null}
      {!options && !optionsError ? <LoadingState label={t.loadingOptions} rows={2} /> : null}
      {options ? (
        <section className="grid gap-4 sm:grid-cols-2" aria-label={t.title}>
          <Field>
            <FieldLabel htmlFor="sections-term-filter">{t.filterTermLabel}</FieldLabel>
            <Select
              value={termValue}
              items={termItems}
              onValueChange={(value) => value && changeFilter(setTermFilter, value)}
            >
              <SelectTrigger id="sections-term-filter" className="w-full">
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
          </Field>
          <Field>
            <FieldLabel htmlFor="sections-course-filter">{t.filterCourseLabel}</FieldLabel>
            <Select
              value={courseFilter}
              items={courseItems}
              onValueChange={(value) => value && changeFilter(setCourseFilter, value)}
            >
              <SelectTrigger id="sections-course-filter" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t.allCourses}</SelectItem>
                {options.courses.map((course) => (
                  <SelectItem key={course.id} value={course.id}>
                    {course.code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="sections-cohort-filter">{t.filterCohortLabel}</FieldLabel>
            <Select
              value={cohortFilter}
              items={cohortItems}
              onValueChange={(value) => value && changeFilter(setCohortFilter, value)}
            >
              <SelectTrigger id="sections-cohort-filter" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t.allCohorts}</SelectItem>
                {options.cohorts.map((cohort) => (
                  <SelectItem key={cohort.id} value={cohort.id}>
                    {cohort.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="sections-teacher-filter">{t.filterTeacherLabel}</FieldLabel>
            <Select
              value={teacherFilter}
              items={teacherItems}
              onValueChange={(value) => value && changeFilter(setTeacherFilter, value)}
            >
              <SelectTrigger id="sections-teacher-filter" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t.allTeachers}</SelectItem>
                {options.teachers.map((teacher) => (
                  <SelectItem key={teacher.id} value={teacher.id}>
                    {teacher.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </section>
      ) : null}

      {sections === null && !loadFailed ? <LoadingState label={t.loading} rows={3} /> : null}
      {loadFailed ? (
        <ErrorState title={t.loadErrorTitle} description={t.loadErrorDescription} action={retry} />
      ) : null}
      {sections && sections.length === 0 && !loadFailed ? (
        <EmptyState title={t.emptyTitle} description={t.emptyDescription} />
      ) : null}
      {sections && sections.length > 0 && !loadFailed ? (
        <>
          <section
            className="grid gap-4 md:grid-cols-2"
            aria-label={t.title}
            data-testid="sections-list"
          >
            {sections.map((section) => (
              <Card key={section.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <CardTitle className="break-words">{section.code}</CardTitle>
                    <p className="text-sm text-muted-foreground">{section.course.title}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setFormTarget(section)}
                      data-testid="section-edit-button"
                    >
                      {t.editSection}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setEnrollmentTarget(section)}
                      data-testid="section-enrollment-button"
                    >
                      {t.enrollment}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-muted-foreground">{t.teacherLabel}</dt>
                      <dd>{section.teacher.name}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t.cohortLabel}</dt>
                      <dd>{section.cohort?.name ?? t.noCohort}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t.capacityLabel}</dt>
                      <dd>
                        {section.enrolledCount} / {section.capacity}
                      </dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>
            ))}
          </section>
          <nav className="flex flex-wrap items-center justify-between gap-3" aria-label={t.title}>
            <Button
              type="button"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              {t.previous}
            </Button>
            <p className="text-sm text-muted-foreground">{t.pageOf(page, pages)}</p>
            <Button
              type="button"
              variant="outline"
              disabled={page >= pages}
              onClick={() => setPage((value) => Math.min(pages, value + 1))}
            >
              {t.next}
            </Button>
          </nav>
        </>
      ) : null}

      {options ? (
        <>
          <SectionFormDialog
            target={formTarget}
            options={options}
            onClose={() => setFormTarget(null)}
            onSaved={() => {
              setFormTarget(null);
              setReloadCount((count) => count + 1);
            }}
          />
          <EnrollmentDialog
            target={enrollmentTarget}
            cohorts={options.cohorts}
            onClose={() => setEnrollmentTarget(null)}
            onChanged={() => setReloadCount((count) => count + 1)}
          />
        </>
      ) : null}
    </main>
  );
}
