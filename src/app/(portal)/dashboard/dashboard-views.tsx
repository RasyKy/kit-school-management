import Link from 'next/link';
import type { ReactNode } from 'react';
import { EmptyState } from '@/components/patterns/empty-state';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDateTime } from '@/modules/portal/format';
import { previewText } from '@/modules/portal/markdown';
import { messages } from '@/modules/portal/messages';
import type { DashboardDto } from '@/modules/portal/service';

// The three role dashboards (D-07, PRT-04). Server components: plain lists and numbers, no client code.

const t = messages.dashboard;

type Student = Extract<DashboardDto, { kind: 'student' }>;
type Teacher = Extract<DashboardDto, { kind: 'teacher' }>;
type Admin = Extract<DashboardDto, { kind: 'admin' }>;

function Panel({
  title,
  testId,
  children,
}: {
  title: string;
  testId: string;
  children: ReactNode;
}) {
  return (
    <Card data-testid={testId}>
      <CardHeader>
        <CardTitle>
          <h2 className="text-lg font-semibold">{title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
    </Card>
  );
}

function TodayClasses({
  classes,
  emptyTitle,
}: {
  classes: Student['todayClasses'];
  emptyTitle: string;
}) {
  return (
    <Panel title={t.todayClasses} testId="dashboard-today">
      {classes.length === 0 ? (
        <EmptyState title={emptyTitle} description={t.noClassesHint} />
      ) : (
        <ul className="space-y-2">
          {classes.map((entry) => (
            <li
              key={entry.sessionId}
              className="flex flex-wrap items-baseline justify-between gap-2 rounded-md border p-3"
              data-testid="dashboard-class"
            >
              <div>
                <p className="font-medium">{entry.course.title}</p>
                <p className="text-sm text-muted-foreground">
                  {entry.section.code} · {entry.teacher.name}
                </p>
              </div>
              <div className="text-sm sm:text-right">
                <p className="font-medium tabular-nums">
                  {entry.start} – {entry.end}
                </p>
                <p className="text-muted-foreground">{entry.room.code}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Link href="/schedule" className={buttonVariants({ variant: 'outline' })}>
        {t.openTimetable}
      </Link>
    </Panel>
  );
}

function LatestAnnouncements({ items }: { items: Student['announcements'] }) {
  return (
    <Panel title={t.latestAnnouncements} testId="dashboard-announcements">
      {items.length === 0 ? (
        <EmptyState title={t.noAnnouncements} />
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.id} data-testid="dashboard-announcement">
              <Link href={`/announcements/${item.id}`} className="font-medium hover:underline">
                {item.title}
              </Link>
              <p className="text-xs text-muted-foreground">{formatDateTime(item.publishedAt)}</p>
              <p className="line-clamp-2 text-sm">{previewText(item.body, 120)}</p>
            </li>
          ))}
        </ul>
      )}
      <Link href="/announcements" className={buttonVariants({ variant: 'outline' })}>
        {t.allAnnouncements}
      </Link>
    </Panel>
  );
}

export function StudentDashboard({ data }: { data: Student }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <TodayClasses classes={data.todayClasses} emptyTitle={t.noClassesStudent} />
      <div className="space-y-4">
        <Panel title={t.pendingForms} testId="dashboard-forms">
          <p className="text-sm text-muted-foreground">{t.pendingFormsHint}</p>
          {data.pendingForms.length === 0 ? (
            <EmptyState title={t.noPendingForms} />
          ) : (
            <ul className="space-y-2">
              {data.pendingForms.map((form) => (
                <li
                  key={form.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
                  data-testid="dashboard-form"
                >
                  <div>
                    <p className="font-medium">{form.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.closes} {formatDateTime(form.closesAt)}
                    </p>
                  </div>
                  <Link href={`/feedback/${form.id}`} className={buttonVariants({ size: 'sm' })}>
                    {t.giveFeedback}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <LatestAnnouncements items={data.announcements} />
      </div>
    </div>
  );
}

export function TeacherDashboard({ data }: { data: Teacher }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <TodayClasses classes={data.todayClasses} emptyTitle={t.noClassesTeacher} />
      <div className="space-y-4">
        {data.feedbackStatus ? (
          <Panel title={t.feedbackStatus} testId="dashboard-feedback">
            {data.feedbackStatus.length === 0 ? (
              <EmptyState title={t.noFeedbackForms} />
            ) : (
              <ul className="space-y-2">
                {data.feedbackStatus.map((form) => (
                  <li
                    key={form.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
                    data-testid="dashboard-feedback-row"
                  >
                    <div>
                      <p className="font-medium">{form.section.code}</p>
                      <p className="text-sm text-muted-foreground">
                        {form.responseCount !== undefined && form.enrolledCount !== undefined
                          ? t.responses(form.responseCount, form.enrolledCount)
                          : form.title}
                      </p>
                    </div>
                    <Badge variant={form.status === 'open' ? 'secondary' : 'outline'}>
                      {form.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/feedback/results" className={buttonVariants({ variant: 'outline' })}>
              {t.myResults}
            </Link>
          </Panel>
        ) : null}
        <LatestAnnouncements items={data.announcements} />
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  testId,
  highlight,
}: {
  label: string;
  value: number;
  testId: string;
  highlight?: boolean;
}) {
  return (
    <Card data-testid={testId}>
      <CardContent className="space-y-1 pt-4">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className={`text-3xl font-semibold tabular-nums ${highlight ? 'text-destructive' : ''}`}>
          {value}
        </p>
      </CardContent>
    </Card>
  );
}

export function AdminDashboard({ data }: { data: Admin }) {
  return (
    <div className="space-y-4">
      <section aria-label={t.adminOverview} className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat label={t.users} value={data.counts.users} testId="dashboard-count-users" />
        <Stat label={t.rooms} value={data.counts.rooms} testId="dashboard-count-rooms" />
        <Stat label={t.sections} value={data.counts.sections} testId="dashboard-count-sections" />
        <Stat
          label={t.conflicts}
          value={data.conflictCount}
          testId="dashboard-count-conflicts"
          highlight={data.conflictCount > 0}
        />
        <Stat
          label={t.capacityWarnings}
          value={data.capacityWarningCount}
          testId="dashboard-count-capacity"
        />
        <Stat label={t.openForms} value={data.openForms} testId="dashboard-count-forms" />
      </section>
      <div className="flex flex-wrap gap-2">
        <Link href="/admin/users" className={buttonVariants({ variant: 'outline' })}>
          {t.manageUsers}
        </Link>
        <Link href="/admin/conflicts" className={buttonVariants({ variant: 'outline' })}>
          {t.conflictsAction}
        </Link>
        <Link href="/admin/feedback" className={buttonVariants({ variant: 'outline' })}>
          {t.manageForms}
        </Link>
      </div>
    </div>
  );
}
