import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/patterns/page-header';
import { db } from '@/lib/db';
import { getValidSession } from '@/lib/session';
import { messages } from '@/modules/portal/messages';
import { getDashboard, todayInPhnomPenh } from '@/modules/portal/service';
import { AdminDashboard, StudentDashboard, TeacherDashboard } from './dashboard-views';

const t = messages.dashboard;
export const metadata: Metadata = { title: t.title };

// PRT-04: the home page after sign-in. One page, three views chosen by getDashboard from permissions.
export default async function DashboardPage() {
  const session = await getValidSession(await headers());
  if (!session) redirect('/login?next=%2Fdashboard');

  const [data, user] = await Promise.all([
    getDashboard(session),
    db.user.findUnique({ where: { id: session.userId }, select: { name: true } }),
  ]);
  const today = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Phnom_Penh',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(`${todayInPhnomPenh()}T12:00:00+07:00`));

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6">
      <PageHeader title={t.welcome(user?.name ?? '')} description={t.today(today)} />
      {data.kind === 'student' ? <StudentDashboard data={data} /> : null}
      {data.kind === 'teacher' ? <TeacherDashboard data={data} /> : null}
      {data.kind === 'admin' ? <AdminDashboard data={data} /> : null}
    </main>
  );
}
