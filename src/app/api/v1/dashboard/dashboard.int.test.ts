/* eslint-disable @typescript-eslint/no-explicit-any -- test helpers read loosely typed JSON bodies */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GET } from '@/app/api/v1/dashboard/route';
import { db } from '@/lib/db';
import { dashboardKindFor, todayInPhnomPenh } from '@/modules/portal/service';
import { createUserWithPassword, signInCookie } from '../../../../../tests/auth-helpers';
import { createRoom, createSection, resetDb } from '../../../../../tests/factories';

// D-07, PRT-04. Today's classes, forms and conflicts come from the schedule and feedback modules'
// public functions, which are day-0 stubs until B-07 and C-05. So these tests check the SHAPE of
// those parts and the real data of the parts D owns (announcements, counts of users, rooms, sections).

const ORIGIN = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
type Json = Record<string, any>;

async function asRole(role: 'ADMIN' | 'TEACHER' | 'STUDENT') {
  const { user } = await createUserWithPassword({ role });
  return { id: user.id, cookie: await signInCookie(user.email) };
}
const dashboard = (cookie?: string) =>
  GET(new Request(`${ORIGIN}/api/v1/dashboard`, { headers: cookie ? { cookie } : {} }), undefined);

beforeEach(resetDb);
afterEach(() => {
  delete process.env.TEACHER_CAN_VIEW_FEEDBACK;
});

describe('GET /dashboard (PRT-04)', () => {
  it('PRT-04 answers 401 without a session', async () => {
    const res = await dashboard();
    expect(res.status).toBe(401);
    expect(((await res.json()) as Json).error.code).toBe('UNAUTHENTICATED');
  });

  it('PRT-04 a student gets today’s classes, up to 5 announcements and pending forms', async () => {
    const student = await asRole('STUDENT');
    const admin = await asRole('ADMIN');
    for (let i = 1; i <= 7; i += 1) {
      await db.announcement.create({
        data: {
          authorId: admin.id,
          title: `n${i}`,
          body: 'x',
          audience: 'ALL',
          publishedAt: new Date(`2026-12-0${i}T02:00:00.000Z`),
        },
      });
    }
    const body = ((await (await dashboard(student.cookie)).json()) as Json).data;
    expect(body.kind).toBe('student');
    expect(Array.isArray(body.todayClasses)).toBe(true);
    expect(Array.isArray(body.pendingForms)).toBe(true);
    expect(body.announcements.map((a: Json) => a.title)).toEqual(['n7', 'n6', 'n5', 'n4', 'n3']);
  });

  it('PRT-04 a student does not get announcements meant for teachers', async () => {
    const student = await asRole('STUDENT');
    const admin = await asRole('ADMIN');
    await db.announcement.create({
      data: { authorId: admin.id, title: 'Staff only', body: 'x', audience: 'ROLE_TEACHER' },
    });
    const body = ((await (await dashboard(student.cookie)).json()) as Json).data;
    expect(body.announcements).toEqual([]);
  });

  it('PRT-04 a teacher gets today’s teaching, announcements and the feedback status', async () => {
    const teacher = await asRole('TEACHER');
    const body = ((await (await dashboard(teacher.cookie)).json()) as Json).data;
    expect(body.kind).toBe('teacher');
    expect(Array.isArray(body.todayClasses)).toBe(true);
    expect(Array.isArray(body.announcements)).toBe(true);
    expect(Array.isArray(body.feedbackStatus)).toBe(true);
  });

  it('FBK-03 the teacher’s feedback block is left out when the school switches it off', async () => {
    process.env.TEACHER_CAN_VIEW_FEEDBACK = 'false';
    const teacher = await asRole('TEACHER');
    const body = ((await (await dashboard(teacher.cookie)).json()) as Json).data;
    expect(body.kind).toBe('teacher');
    expect(body).not.toHaveProperty('feedbackStatus');
  });

  it('PRT-04 an admin gets counts of users, rooms and classes plus conflicts and open forms', async () => {
    const admin = await asRole('ADMIN');
    await asRole('STUDENT');
    await createRoom();
    await createRoom();
    await createSection();
    const body = ((await (await dashboard(admin.cookie)).json()) as Json).data;
    expect(body.kind).toBe('admin');
    expect(body.counts.rooms).toBe(2);
    // admin + student + the section's teacher are active users; the stub term may hide the section count
    expect(body.counts.users).toBe(3);
    expect(typeof body.counts.sections).toBe('number');
    for (const key of ['conflictCount', 'capacityWarningCount', 'openForms']) {
      expect(typeof body[key]).toBe('number');
    }
  });

  it('PRT-04 a deactivated user is not counted and cannot read the dashboard', async () => {
    const admin = await asRole('ADMIN');
    const gone = await asRole('STUDENT');
    await db.user.update({ where: { id: gone.id }, data: { isActive: false } });
    const body = ((await (await dashboard(admin.cookie)).json()) as Json).data;
    expect(body.counts.users).toBe(1);
    expect((await dashboard(gone.cookie)).status).toBe(401);
  });
});

describe('dashboard helpers (PRT-04)', () => {
  it('PRT-04 chooses the view from permissions: admin, student, teacher', () => {
    expect(dashboardKindFor('ADMIN')).toBe('admin');
    expect(dashboardKindFor('STUDENT')).toBe('student');
    expect(dashboardKindFor('TEACHER')).toBe('teacher');
  });

  it('PRT-04 today is the date in Cambodia (UTC+7), not UTC', () => {
    expect(todayInPhnomPenh(new Date('2026-12-14T17:30:00.000Z'))).toBe('2026-12-15');
    expect(todayInPhnomPenh(new Date('2026-12-14T16:59:00.000Z'))).toBe('2026-12-14');
  });
});
