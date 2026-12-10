import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import {
  createCohort,
  createCourse,
  createEnrollment,
  createFeedbackForm,
  createRoom,
  createSection,
  createTerm,
  createUser,
  resetDb,
} from './factories';

beforeEach(async () => {
  await resetDb();
});

describe('test factories (against TEST_DATABASE_URL)', () => {
  it('runs against the test database, not the dev one', () => {
    expect(process.env.DATABASE_URL).toBe(process.env.TEST_DATABASE_URL);
  });

  it('creates users per role with @kit.example emails and student codes only for students', async () => {
    const student = await createUser({ role: 'STUDENT' });
    const teacher = await createUser({ role: 'TEACHER' });
    const admin = await createUser({ role: 'ADMIN' });
    for (const u of [student, teacher, admin]) expect(u.email.endsWith('@kit.example')).toBe(true);
    expect(student.studentCode).toMatch(/^KIT26\d{3}$/);
    expect(teacher.studentCode).toBeNull();
    expect(admin.role).toBe('ADMIN');
    expect(new Set([student.email, teacher.email, admin.email]).size).toBe(3);
  });

  it('creates the academic structure and links it together', async () => {
    const term = await createTerm({ isCurrent: true });
    const cohort = await createCohort();
    const room = await createRoom();
    const course = await createCourse();
    const teacher = await createUser({ role: 'TEACHER' });
    const student = await createUser();
    const section = await createSection({
      teacherId: teacher.id,
      courseId: course.id,
      termId: term.id,
      cohortId: cohort.id,
    });
    await createEnrollment({ sectionId: section.id, studentId: student.id });

    expect(room.capacity).toBeGreaterThan(0);
    expect(await db.enrollment.count({ where: { sectionId: section.id } })).toBe(1);
    expect(section.teacherId).toBe(teacher.id);
  });

  it('createSection builds its own teacher, course and term when none are passed', async () => {
    const section = await createSection();
    const full = await db.section.findUniqueOrThrow({
      where: { id: section.id },
      include: { teacher: true, course: true, term: true },
    });
    expect(full.teacher.role).toBe('TEACHER');
    expect(full.course.code).toMatch(/^TST/);
    expect(full.term.isCurrent).toBe(false);
  });

  it('creates an open feedback form with ordered questions', async () => {
    const form = await createFeedbackForm();
    const questions = await db.feedbackQuestion.findMany({
      where: { formId: form.id },
      orderBy: { order: 'asc' },
    });
    expect(questions.map((q) => q.type)).toEqual(['RATING_1_5', 'TEXT']);
    expect(form.closesAt.getTime()).toBeGreaterThan(form.opensAt.getTime());
    expect(form.opensAt.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('respects the database CHECK constraints (one current term only)', async () => {
    await createTerm({ isCurrent: true });
    await expect(createTerm({ isCurrent: true })).rejects.toThrow();
  });

  it('resetDb empties every table', async () => {
    await createFeedbackForm();
    expect(await db.user.count()).toBeGreaterThan(0);
    await resetDb();
    expect(await db.user.count()).toBe(0);
    expect(await db.section.count()).toBe(0);
    expect(await db.feedbackForm.count()).toBe(0);
  });
});
