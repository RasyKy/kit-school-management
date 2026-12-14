import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { getValidSession } from '@/lib/session';
import { messages } from '@/modules/portal/messages';
import { getDashboard, todayInPhnomPenh, type DashboardDto } from '@/modules/portal/service';
import { AdminDashboard, StudentDashboard, TeacherDashboard, WelcomeBand } from './dashboard-views';

const t = messages.dashboard;
export const metadata: Metadata = { title: t.title };

/** Morning, afternoon or evening in Cambodia. */
function partOfDay(now: Date): 'morning' | 'afternoon' | 'evening' {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Phnom_Penh',
      hour: 'numeric',
      hour12: false,
    }).format(now),
  );
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
}

function summaryFor(data: DashboardDto): string {
  if (data.kind === 'student') {
    return t.summaryStudent(data.todayClasses.length, data.pendingForms.length);
  }
  if (data.kind === 'teacher') return t.summaryTeacher(data.todayClasses.length);
  return t.summaryAdmin(data.conflictCount);
}

// PRT-04: the home page after sign-in. One page, three views chosen by getDashboard from permissions.
export default async function DashboardPage() {
  const session = await getValidSession(await headers());
  if (!session) redirect('/login?next=%2Fdashboard');

  const now = new Date();
  const [data, user] = await Promise.all([
    getDashboard(session, now),
    db.user.findUnique({ where: { id: session.userId }, select: { name: true } }),
  ]);
  const firstName = (user?.name ?? '').split(/\s+/)[0] ?? '';
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Phnom_Penh',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(`${todayInPhnomPenh(now)}T12:00:00+07:00`));

  return (
    <main className="mx-auto w-full max-w-5xl space-y-10 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <WelcomeBand
        greeting={t.greeting(partOfDay(now), firstName)}
        date={date}
        summary={summaryFor(data)}
      />
      {data.kind === 'student' ? <StudentDashboard data={data} /> : null}
      {data.kind === 'teacher' ? <TeacherDashboard data={data} /> : null}
      {data.kind === 'admin' ? <AdminDashboard data={data} /> : null}
    </main>
  );
}
