import Image from 'next/image';
import Link from 'next/link';
import {
  BuildingIcon,
  CalendarDaysIcon,
  ChartColumnIcon,
  LayoutGridIcon,
  MegaphoneIcon,
  MessageSquareTextIcon,
  ZapIcon,
  ChevronRightIcon,
  ClipboardListIcon,
  ClockIcon,
  DoorOpenIcon,
  LayersIcon,
  MapPinIcon,
  PinIcon,
  TriangleAlertIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { EmptyState } from '@/components/patterns/empty-state';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { formatDateTime } from '@/modules/portal/format';
import { previewText } from '@/modules/portal/markdown';
import { messages } from '@/modules/portal/messages';
import type { DashboardDto } from '@/modules/portal/service';

// The three role dashboards (D-07, PRT-04). Server components: plain lists and numbers, no client
// code. Layout rules (docs/design/DESIGN.md "Dashboard"): read top to bottom, most urgent first;
// one welcome band, then full-width "today", then two equal columns. Section headings sit on the
// page (title left, "View ..." link right); only the content is boxed.

const t = messages.dashboard;

type Student = Extract<DashboardDto, { kind: 'student' }>;
type Teacher = Extract<DashboardDto, { kind: 'teacher' }>;
type Admin = Extract<DashboardDto, { kind: 'admin' }>;

/** Sections fade in one after the other on load; people who ask for less motion get none. */
const reveal = (step: number) =>
  cn(
    'animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-500 motion-reduce:animate-none',
    step === 1 && 'delay-75',
    step === 2 && 'delay-150',
    step === 3 && 'delay-200',
  );

// ---------------------------------------------------------------------------------------------
// Welcome band: the one strong colour block on the page.
// ---------------------------------------------------------------------------------------------

export function WelcomeBand({
  greeting,
  date,
  summary,
}: {
  greeting: string;
  date: string;
  summary: string;
}) {
  return (
    <section
      className={cn(
        'relative isolate overflow-hidden rounded-2xl bg-linear-to-br from-brand to-primary px-6 py-7 text-brand-foreground sm:px-8',
        reveal(0),
      )}
      data-testid="dashboard-welcome"
    >
      <Image
        src="/kit-logo.png"
        alt=""
        width={220}
        height={220}
        className="pointer-events-none absolute -right-12 -bottom-24 -z-10 rounded-full opacity-10"
      />
      <p className="text-sm text-brand-muted-foreground">{date}</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{greeting}</h1>
      <p className="mt-2 max-w-prose text-brand-muted-foreground">{summary}</p>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------------------------

/**
 * Every dashboard section: a quiet heading row on the page (icon, title, count; one "View ..." link
 * on the right) and the content below it. Only the content gets a box, never the heading, so
 * there is no box inside a box.
 */
function Section({
  title,
  icon: Icon,
  count,
  action,
  testId,
  step,
  className,
  children,
}: {
  title: string;
  icon: LucideIcon;
  count?: number;
  action?: { href: string; label: string };
  testId: string;
  step: number;
  className?: string;
  children: ReactNode;
}) {
  const headingId = `${testId}-heading`;
  return (
    <section
      className={cn('flex flex-col gap-4', reveal(step), className)}
      data-testid={testId}
      aria-labelledby={headingId}
    >
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Icon className="size-4" aria-hidden="true" />
          <h2 id={headingId} className="text-sm font-medium">
            {title}
          </h2>
          {count !== undefined && count > 0 ? (
            <span className="text-sm text-muted-foreground">· {count}</span>
          ) : null}
        </div>
        {action ? (
          <Link
            href={action.href}
            className="group inline-flex items-center gap-0.5 rounded-md text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {action.label}
            <ChevronRightIcon
              className="size-4 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** The one box around a list of rows. It fits its content; the headings above line up instead. */
function ListBox({ children }: { children: ReactNode }) {
  return <div className="overflow-hidden rounded-xl border bg-card">{children}</div>;
}

/** Empty state inside a box: no second border. */
function SectionEmpty({ title, description }: { title: string; description?: string }) {
  return <EmptyState title={title} description={description} className="border-none py-8" />;
}

/**
 * Today's classes as small cards: time and room on one line, the course, and one line about the
 * "other side" of the class. A student sees the teacher; a teacher sees the group (section), never
 * their own name. Each line has to earn its place.
 */
function TodayClasses({
  classes,
  emptyTitle,
  audience,
}: {
  classes: Student['todayClasses'];
  emptyTitle: string;
  audience: 'student' | 'teacher';
}) {
  return (
    <Section
      title={t.todayClasses}
      count={classes.length}
      action={{ href: '/schedule', label: t.openTimetable }}
      icon={CalendarDaysIcon}
      testId="dashboard-today"
      step={1}
    >
      {classes.length === 0 ? (
        <ListBox>
          <SectionEmpty title={emptyTitle} description={t.noClassesHint} />
        </ListBox>
      ) : (
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {classes.map((entry) => (
            <li
              key={entry.sessionId}
              className="space-y-2.5 rounded-xl border bg-card p-5 transition-colors hover:border-primary/30"
              data-testid="dashboard-class"
            >
              <div className="flex items-center justify-between gap-3 text-sm">
                <p className="flex items-center gap-1.5 font-medium text-primary">
                  <ClockIcon className="size-4" aria-hidden="true" />
                  {entry.start} – {entry.end}
                </p>
                <p className="flex items-center gap-1 text-muted-foreground">
                  <MapPinIcon className="size-3.5" aria-hidden="true" />
                  <span className="sr-only">{t.roomWord}</span>
                  {entry.room.code}
                </p>
              </div>
              <div>
                <p className="truncate font-semibold">{entry.course.title}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {audience === 'student' ? entry.teacher.name : entry.section.code}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

function LatestAnnouncements({
  items,
  step,
  className,
}: {
  items: Student['announcements'];
  step: number;
  className?: string;
}) {
  return (
    <Section
      title={t.latestAnnouncements}
      action={{ href: '/announcements', label: t.allAnnouncements }}
      icon={MegaphoneIcon}
      testId="dashboard-announcements"
      step={step}
      className={className}
    >
      <ListBox>
        {items.length === 0 ? (
          <SectionEmpty title={t.noAnnouncements} />
        ) : (
          <ul className="divide-y">
            {items.map((item) => (
              <li
                key={item.id}
                className="space-y-1.5 px-6 py-5"
                data-testid="dashboard-announcement"
              >
                <div className="flex items-start justify-between gap-3">
                  <Link
                    href={`/announcements/${item.id}`}
                    className="font-medium underline-offset-4 outline-none hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {item.title}
                  </Link>
                  {item.pinned ? (
                    <Badge variant="secondary" className="shrink-0">
                      <PinIcon aria-hidden="true" />
                      {t.pinned}
                    </Badge>
                  ) : null}
                </div>
                <p className="text-xs text-muted-foreground">{formatDateTime(item.publishedAt)}</p>
                <p className="line-clamp-2 text-sm text-muted-foreground">
                  {previewText(item.body, 160)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </ListBox>
    </Section>
  );
}

// ---------------------------------------------------------------------------------------------
// Role views
// ---------------------------------------------------------------------------------------------

export function StudentDashboard({ data }: { data: Student }) {
  return (
    <div className="space-y-12">
      <TodayClasses
        classes={data.todayClasses}
        emptyTitle={t.noClassesStudent}
        audience="student"
      />
      <div className="grid items-start gap-x-10 gap-y-12 lg:grid-cols-2">
        <Section
          title={t.pendingForms}
          count={data.pendingForms.length}
          icon={MessageSquareTextIcon}
          testId="dashboard-forms"
          step={2}
        >
          <ListBox>
            <p className="border-b px-6 py-4 text-sm text-muted-foreground">{t.pendingFormsHint}</p>
            {data.pendingForms.length === 0 ? (
              <SectionEmpty title={t.noPendingForms} />
            ) : (
              <ul className="divide-y">
                {data.pendingForms.map((form) => (
                  <li
                    key={form.id}
                    className="flex items-center justify-between gap-4 px-6 py-5"
                    data-testid="dashboard-form"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{form.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.closes} {formatDateTime(form.closesAt)}
                      </p>
                    </div>
                    <Link
                      href={`/feedback/${form.id}`}
                      className={cn(buttonVariants({ size: 'sm', variant: 'outline' }), 'shrink-0')}
                    >
                      {t.giveFeedback}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </ListBox>
        </Section>
        <LatestAnnouncements items={data.announcements} step={3} />
      </div>
    </div>
  );
}

export function TeacherDashboard({ data }: { data: Teacher }) {
  return (
    <div className="space-y-12">
      <TodayClasses
        classes={data.todayClasses}
        emptyTitle={t.noClassesTeacher}
        audience="teacher"
      />
      <div className="grid items-start gap-x-10 gap-y-12 lg:grid-cols-2">
        {data.feedbackStatus ? (
          <Section
            title={t.feedbackStatus}
            action={{ href: '/feedback/results', label: t.myResults }}
            icon={ChartColumnIcon}
            testId="dashboard-feedback"
            step={2}
          >
            <ListBox>
              {data.feedbackStatus.length === 0 ? (
                <SectionEmpty title={t.noFeedbackForms} />
              ) : (
                <ul className="divide-y">
                  {data.feedbackStatus.map((form) => {
                    const replied = form.responseCount ?? 0;
                    const enrolled = form.enrolledCount ?? 0;
                    const share = enrolled > 0 ? Math.round((replied / enrolled) * 100) : 0;
                    return (
                      <li
                        key={form.id}
                        className="space-y-2.5 px-6 py-5"
                        data-testid="dashboard-feedback-row"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-medium">{form.section.code}</p>
                          <Badge variant={form.status === 'open' ? 'secondary' : 'outline'}>
                            {form.status}
                          </Badge>
                        </div>
                        <div
                          className="h-1.5 overflow-hidden rounded-full bg-muted"
                          role="progressbar"
                          aria-valuemin={0}
                          aria-valuemax={enrolled}
                          aria-valuenow={replied}
                          aria-label={t.responses(replied, enrolled)}
                        >
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${share}%` }}
                          />
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {t.responses(replied, enrolled)}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </ListBox>
          </Section>
        ) : null}
        <LatestAnnouncements
          items={data.announcements}
          step={3}
          className={data.feedbackStatus ? undefined : 'lg:col-span-2'}
        />
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  icon: Icon,
  testId,
  alert,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  testId: string;
  /** Shows "Needs attention" or "All clear" (word plus colour) under the number. */
  alert?: boolean;
}) {
  const warn = alert === true && value > 0;
  return (
    <Card className="gap-2.5 px-6 py-6" data-testid={testId}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{label}</p>
        <Icon
          className={cn('size-4.5 shrink-0', warn ? 'text-destructive' : 'text-muted-foreground')}
          aria-hidden="true"
        />
      </div>
      <p className="text-3xl font-semibold tracking-tight">{value}</p>
      {alert ? (
        <p className={cn('text-xs font-medium', warn ? 'text-destructive' : 'text-success')}>
          {warn ? t.needsAttention : t.allClear}
        </p>
      ) : (
        // Keeps every tile the same height whether or not it has a status line.
        <p className="text-xs" aria-hidden="true">
          &nbsp;
        </p>
      )}
    </Card>
  );
}

function Shortcut({ href, label, icon: Icon }: { href: string; label: string; icon: LucideIcon }) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-3 rounded-xl border bg-card p-5 text-sm font-medium transition-colors outline-none hover:border-primary/40 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex size-9 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
        <Icon className="size-4.5" aria-hidden="true" />
      </span>
      <span className="flex-1">{label}</span>
      <ChevronRightIcon
        className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </Link>
  );
}

export function AdminDashboard({ data }: { data: Admin }) {
  return (
    <div className="space-y-12">
      <section aria-labelledby="dashboard-overview" className={cn('space-y-4', reveal(1))}>
        <div className="flex items-center gap-2 px-1 text-muted-foreground">
          <LayoutGridIcon className="size-4" aria-hidden="true" />
          <h2 id="dashboard-overview" className="text-sm font-medium">
            {t.adminOverview}
          </h2>
        </div>
        <div className="grid grid-cols-2 gap-5 lg:grid-cols-3">
          <Stat
            label={t.conflicts}
            value={data.conflictCount}
            icon={TriangleAlertIcon}
            testId="dashboard-count-conflicts"
            alert
          />
          <Stat
            label={t.capacityWarnings}
            value={data.capacityWarningCount}
            icon={BuildingIcon}
            testId="dashboard-count-capacity"
            alert
          />
          <Stat
            label={t.openForms}
            value={data.openForms}
            icon={ClipboardListIcon}
            testId="dashboard-count-forms"
          />
          <Stat
            label={t.users}
            value={data.counts.users}
            icon={UsersIcon}
            testId="dashboard-count-users"
          />
          <Stat
            label={t.rooms}
            value={data.counts.rooms}
            icon={DoorOpenIcon}
            testId="dashboard-count-rooms"
          />
          <Stat
            label={t.sections}
            value={data.counts.sections}
            icon={LayersIcon}
            testId="dashboard-count-sections"
          />
        </div>
      </section>
      <section aria-labelledby="dashboard-shortcuts" className={cn('space-y-4', reveal(2))}>
        <div className="flex items-center gap-2 px-1 text-muted-foreground">
          <ZapIcon className="size-4" aria-hidden="true" />
          <h2 id="dashboard-shortcuts" className="text-sm font-medium">
            {t.shortcuts}
          </h2>
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          <Shortcut href="/admin/users" label={t.manageUsers} icon={UsersIcon} />
          <Shortcut href="/admin/conflicts" label={t.conflictsAction} icon={TriangleAlertIcon} />
          <Shortcut href="/admin/feedback" label={t.manageForms} icon={ClipboardListIcon} />
        </div>
      </section>
    </div>
  );
}
