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

function bandFor(data: DashboardDto) {
  if (data.kind === 'student') {
    return {
      summary: t.summaryStudent(data.todayClasses.length, data.pendingForms.length),
      stats: [
        { label: t.statClasses, value: data.todayClasses.length },
        { label: t.statForms, value: data.pendingForms.length },
        { label: t.statAnnouncements, value: data.announcements.length },
      ],
    };
  }
  if (data.kind === 'teacher') {
    return {
      summary: t.summaryTeacher(data.todayClasses.length),
      stats: [
        { label: t.statClasses, value: data.todayClasses.length },
        { label: t.statAnnouncements, value: data.announcements.length },
      ],
    };
  }
  return { summary: t.summaryAdmin(data.conflictCount), stats: undefined };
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
  const band = bandFor(data);

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <WelcomeBand
        greeting={t.greeting(partOfDay(now), firstName)}
        date={date}
        summary={band.summary}
        stats={band.stats}
      />
      {data.kind === 'student' ? <StudentDashboard data={data} /> : null}
      {data.kind === 'teacher' ? <TeacherDashboard data={data} /> : null}
      {data.kind === 'admin' ? <AdminDashboard data={data} /> : null}
    </main>
  );
}
