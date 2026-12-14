import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRightIcon,
  BuildingIcon,
  CalendarClockIcon,
  ClipboardListIcon,
  DoorOpenIcon,
  LayersIcon,
  MapPinIcon,
  MegaphoneIcon,
  MessageSquareHeartIcon,
  PinIcon,
  TriangleAlertIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { EmptyState } from '@/components/patterns/empty-state';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { formatDateTime } from '@/modules/portal/format';
import { previewText } from '@/modules/portal/markdown';
import { messages } from '@/modules/portal/messages';
import type { DashboardDto } from '@/modules/portal/service';

// The three role dashboards (D-07, PRT-04). Server components: plain lists and numbers, no client
// code. Look and feel: docs/design/DESIGN.md "KIT brand" (green band, gold accents, serif display).

const t = messages.dashboard;

type Student = Extract<DashboardDto, { kind: 'student' }>;
type Teacher = Extract<DashboardDto, { kind: 'teacher' }>;
type Admin = Extract<DashboardDto, { kind: 'admin' }>;

/** Panels fade in one after the other on load; people who ask for less motion get none. */
const reveal = (step: number) =>
  cn(
    'animate-in fade-in slide-in-from-bottom-3 fill-mode-both duration-500 motion-reduce:animate-none',
    step === 1 && 'delay-100',
    step === 2 && 'delay-200',
    step === 3 && 'delay-300',
  );

// ---------------------------------------------------------------------------------------------
// Welcome band
// ---------------------------------------------------------------------------------------------

export function WelcomeBand({
  greeting,
  date,
  summary,
  stats,
}: {
  greeting: string;
  date: string;
  summary: string;
  stats?: { label: string; value: number }[];
}) {
  return (
    <section
      className={cn(
        'relative isolate overflow-hidden rounded-2xl bg-brand kit-glow p-6 text-brand-foreground shadow-lg sm:p-8',
        reveal(0),
      )}
      data-testid="dashboard-welcome"
    >
      <Image
        src="/kit-logo.png"
        alt=""
        width={260}
        height={260}
        className="pointer-events-none absolute -right-16 -bottom-20 -z-10 rounded-full opacity-10 sm:-right-8 sm:-bottom-16"
      />
      <p className="text-xs font-medium tracking-widest text-gold uppercase">{date}</p>
      <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
        {greeting}
      </h1>
      <div className="mt-3 h-0.5 w-16 rounded-full kit-rule" aria-hidden="true" />
      <p className="mt-3 max-w-prose text-brand-muted-foreground">{summary}</p>
      {stats && stats.length > 0 ? (
        <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3">
          {stats.map((stat) => (
            <div key={stat.label}>
              <dt className="text-xs text-brand-muted-foreground">{stat.label}</dt>
              <dd className="font-heading text-3xl font-semibold text-gold tabular-nums">
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------------------------

function Panel({
  title,
  icon: Icon,
  testId,
  step,
  footer,
  children,
}: {
  title: string;
  icon: LucideIcon;
  testId: string;
  step: number;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className={cn('gap-4', reveal(step))} data-testid={testId}>
      <CardHeader>
        <CardTitle className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-accent-foreground">
            <Icon className="size-4.5" aria-hidden="true" />
          </span>
          <h2 className="font-heading text-xl font-semibold tracking-tight">{title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
      {footer ? <div className="px-4 pb-1">{footer}</div> : null}
    </Card>
  );
}

function FooterLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(buttonVariants({ variant: 'link' }), 'group px-0 text-primary')}
    >
      {children}
      <ArrowRightIcon
        className="transition-transform group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </Link>
  );
}

function TodayClasses({
  classes,
  emptyTitle,
  step,
}: {
  classes: Student['todayClasses'];
  emptyTitle: string;
  step: number;
}) {
  return (
    <Panel
      title={t.todayClasses}
      icon={CalendarClockIcon}
      testId="dashboard-today"
      step={step}
      footer={<FooterLink href="/schedule">{t.openTimetable}</FooterLink>}
    >
      {classes.length === 0 ? (
        <EmptyState title={emptyTitle} description={t.noClassesHint} />
      ) : (
        <ol className="space-y-3">
          {classes.map((entry) => (
            <li
              key={entry.sessionId}
              className="flex gap-4 rounded-xl border bg-card p-3 transition-colors hover:border-primary/40"
              data-testid="dashboard-class"
            >
              <div className="flex w-16 shrink-0 flex-col items-center justify-center rounded-lg bg-secondary py-2 text-secondary-foreground">
                <span className="font-heading text-lg leading-none font-semibold tabular-nums">
                  {entry.start}
                </span>
                <span className="mt-1 text-xs tabular-nums">{entry.end}</span>
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-medium">{entry.course.title}</p>
                <p className="text-sm text-muted-foreground">
                  {entry.section.code} · {entry.teacher.name}
                </p>
                <p className="flex items-center gap-1 text-sm text-primary">
                  <MapPinIcon className="size-3.5" aria-hidden="true" />
                  {entry.room.code}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

function LatestAnnouncements({ items, step }: { items: Student['announcements']; step: number }) {
  return (
    <Panel
      title={t.latestAnnouncements}
      icon={MegaphoneIcon}
      testId="dashboard-announcements"
      step={step}
      footer={<FooterLink href="/announcements">{t.allAnnouncements}</FooterLink>}
    >
      {items.length === 0 ? (
        <EmptyState title={t.noAnnouncements} />
      ) : (
        <ul className="space-y-4">
          {items.map((item) => (
            <li
              key={item.id}
              className={cn('border-l-2 pl-3', item.pinned ? 'border-gold' : 'border-border')}
              data-testid="dashboard-announcement"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/announcements/${item.id}`}
                  className="font-medium underline-offset-4 hover:text-primary hover:underline"
                >
                  {item.title}
                </Link>
                {item.pinned ? (
                  <Badge className="bg-gold text-gold-foreground">
                    <PinIcon aria-hidden="true" />
                    {t.pinned}
                  </Badge>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">{formatDateTime(item.publishedAt)}</p>
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                {previewText(item.body, 140)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------------------------
// Role views
// ---------------------------------------------------------------------------------------------

export function StudentDashboard({ data }: { data: Student }) {
  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <div className="lg:col-span-3">
        <TodayClasses classes={data.todayClasses} emptyTitle={t.noClassesStudent} step={1} />
      </div>
      <div className="space-y-5 lg:col-span-2">
        <Panel
          title={t.pendingForms}
          icon={MessageSquareHeartIcon}
          testId="dashboard-forms"
          step={2}
        >
          <p className="text-sm text-muted-foreground">{t.pendingFormsHint}</p>
          {data.pendingForms.length === 0 ? (
            <EmptyState title={t.noPendingForms} />
          ) : (
            <ul className="space-y-2">
              {data.pendingForms.map((form) => (
                <li
                  key={form.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-accent p-3"
                  data-testid="dashboard-form"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-accent-foreground">{form.title}</p>
                    <p className="text-xs text-accent-foreground">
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
        <LatestAnnouncements items={data.announcements} step={3} />
      </div>
    </div>
  );
}

export function TeacherDashboard({ data }: { data: Teacher }) {
  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <div className="lg:col-span-3">
        <TodayClasses classes={data.todayClasses} emptyTitle={t.noClassesTeacher} step={1} />
      </div>
      <div className="space-y-5 lg:col-span-2">
        {data.feedbackStatus ? (
          <Panel
            title={t.feedbackStatus}
            icon={MessageSquareHeartIcon}
            testId="dashboard-feedback"
            step={2}
            footer={<FooterLink href="/feedback/results">{t.myResults}</FooterLink>}
          >
            {data.feedbackStatus.length === 0 ? (
              <EmptyState title={t.noFeedbackForms} />
            ) : (
              <ul className="space-y-3">
                {data.feedbackStatus.map((form) => {
                  const replied = form.responseCount ?? 0;
                  const enrolled = form.enrolledCount ?? 0;
                  const share = enrolled > 0 ? Math.round((replied / enrolled) * 100) : 0;
                  return (
                    <li key={form.id} className="space-y-2" data-testid="dashboard-feedback-row">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium">{form.section.code}</p>
                        <Badge variant={form.status === 'open' ? 'secondary' : 'outline'}>
                          {form.status}
                        </Badge>
                      </div>
                      <div
                        className="h-2 overflow-hidden rounded-full bg-muted"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={enrolled}
                        aria-valuenow={replied}
                        aria-label={t.responses(replied, enrolled)}
                      >
                        <div
                          className="h-full rounded-full bg-primary transition-all"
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
          </Panel>
        ) : null}
        <LatestAnnouncements items={data.announcements} step={3} />
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  icon: Icon,
  testId,
  step,
  alert,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  testId: string;
  step: number;
  /** Shows "Needs attention" (word plus colour) when true and the value is above zero. */
  alert?: boolean;
}) {
  const warn = alert === true && value > 0;
  return (
    <Card className={cn('gap-0', reveal(step))} data-testid={testId}>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">{label}</p>
          <span
            className={cn(
              'flex size-9 items-center justify-center rounded-lg',
              warn ? 'bg-destructive/10 text-destructive' : 'bg-accent text-accent-foreground',
            )}
          >
            <Icon className="size-4.5" aria-hidden="true" />
          </span>
        </div>
        <p
          className={cn(
            'font-heading text-4xl font-semibold tracking-tight tabular-nums',
            warn && 'text-destructive',
          )}
        >
          {value}
        </p>
        {alert ? (
          <p className={cn('text-xs font-medium', warn ? 'text-destructive' : 'text-success')}>
            {warn ? t.needsAttention : t.allClear}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function AdminDashboard({ data }: { data: Admin }) {
  return (
    <div className="space-y-5">
      <section aria-label={t.adminOverview} className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat
          label={t.users}
          value={data.counts.users}
          icon={UsersIcon}
          testId="dashboard-count-users"
          step={1}
        />
        <Stat
          label={t.rooms}
          value={data.counts.rooms}
          icon={DoorOpenIcon}
          testId="dashboard-count-rooms"
          step={1}
        />
        <Stat
          label={t.sections}
          value={data.counts.sections}
          icon={LayersIcon}
          testId="dashboard-count-sections"
          step={1}
        />
        <Stat
          label={t.conflicts}
          value={data.conflictCount}
          icon={TriangleAlertIcon}
          testId="dashboard-count-conflicts"
          step={2}
          alert
        />
        <Stat
          label={t.capacityWarnings}
          value={data.capacityWarningCount}
          icon={BuildingIcon}
          testId="dashboard-count-capacity"
          step={2}
          alert
        />
        <Stat
          label={t.openForms}
          value={data.openForms}
          icon={ClipboardListIcon}
          testId="dashboard-count-forms"
          step={2}
        />
      </section>
      <div className={cn('flex flex-wrap gap-2', reveal(3))}>
        <Link href="/admin/users" className={buttonVariants()}>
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
