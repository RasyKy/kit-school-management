/* eslint-disable @typescript-eslint/no-explicit-any -- test helpers read loosely typed JSON bodies */
import { beforeEach, describe, expect, it } from 'vitest';
import { DELETE as unenroll } from '@/app/api/v1/sections/[id]/enrollments/[studentId]/route';
import { POST as enroll } from '@/app/api/v1/sections/[id]/enrollments/route';
import { GET as getSection, PATCH as updateSection } from '@/app/api/v1/sections/[id]/route';
import { GET as listSections, POST as createSection } from '@/app/api/v1/sections/route';
import { db } from '@/lib/db';
import { createUserWithPassword, signInCookie } from '../../../../../tests/auth-helpers';
import {
  createCohort as makeCohort,
  createCourse as makeCourse,
  createEnrollment,
  createRoom as makeRoom,
  createSection as makeSection,
  createTerm as makeTerm,
  createUser,
  resetDb,
} from '../../../../../tests/factories';

const ORIGIN = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const enrollmentCtx = (id: string, studentId: string) => ({
  params: Promise.resolve({ id, studentId }),
});
const list = (req: Request) => listSections(req, undefined);
const create = (req: Request) => createSection(req, undefined);

function request(method: string, path: string, cookie?: string, body?: unknown): Request {
  return new Request(`${ORIGIN}/api/v1${path}`, {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

type Json = Record<string, any>;
const json = async (res: Response): Promise<Json> => (await res.json()) as Json;

let admin: { id: string; cookie: string };
let teacher: { id: string; cookie: string };
let student: { id: string; cookie: string };
let courseId: string;
let courseCode: string;
let termId: string;

async function account(role: 'ADMIN' | 'TEACHER' | 'STUDENT') {
  const { user } = await createUserWithPassword({ role });
  return { id: user.id, cookie: await signInCookie(user.email) };
}

const endpoints: [string, (cookie?: string) => Promise<Response>][] = [
  ['GET /sections', (cookie) => list(request('GET', '/sections', cookie))],
  ['POST /sections', (cookie) => create(request('POST', '/sections', cookie, {}))],
  [
    'GET /sections/{id}',
    (cookie) => getSection(request('GET', '/sections/section-id', cookie), ctx('section-id')),
  ],
  [
    'PATCH /sections/{id}',
    (cookie) =>
      updateSection(
        request('PATCH', '/sections/section-id', cookie, { capacity: 35 }),
        ctx('section-id'),
      ),
  ],
  [
    'POST /sections/{id}/enrollments',
    (cookie) =>
      enroll(
        request('POST', '/sections/section-id/enrollments', cookie, { studentIds: ['student-id'] }),
        ctx('section-id'),
      ),
  ],
  [
    'DELETE /sections/{id}/enrollments/{studentId}',
    (cookie) =>
      unenroll(
        request('DELETE', '/sections/section-id/enrollments/student-id', cookie),
        enrollmentCtx('section-id', 'student-id'),
      ),
  ],
];

beforeEach(async () => {
  await resetDb();
  admin = await account('ADMIN');
  teacher = await account('TEACHER');
  student = await account('STUDENT');
  const course = await makeCourse();
  courseId = course.id;
  courseCode = course.code;
  termId = (await makeTerm({ isCurrent: true })).id;
});

describe('section access control (SCH-03)', () => {
  for (const [name, call] of endpoints) {
    it(`SCH-03 ${name} returns 401 without a session`, async () => {
      const response = await call();
      expect(response.status).toBe(401);
      expect((await json(response)).error.code).toBe('UNAUTHENTICATED');
    });
  }

  for (const [name, call] of endpoints.filter(
    ([name]) => name.startsWith('POST') || name.startsWith('PATCH') || name.startsWith('DELETE'),
  )) {
    it(`SCH-03 ${name} returns 403 for students and teachers`, async () => {
      for (const cookie of [student.cookie, teacher.cookie]) {
        const response = await call(cookie);
        expect(response.status).toBe(403);
        expect((await json(response)).error.code).toBe('FORBIDDEN');
      }
    });
  }

  it('SCH-03 limits section list and detail to the teaching user unless timetable.view_all is granted', async () => {
    const section = await makeSection({ courseId, termId, teacherId: teacher.id });
    const otherTeacher = await createUser({ role: 'TEACHER' });
    const otherSection = await makeSection({
      courseId,
      termId,
      teacherId: otherTeacher.id,
      label: 'B',
    });
    const ownList = await json(await list(request('GET', '/sections', teacher.cookie)));
    expect(ownList.data.map((item: Json) => item.id)).toContain(section.id);
    expect(ownList.data.map((item: Json) => item.id)).not.toContain(otherSection.id);

    const filteredOther = await json(
      await list(request('GET', `/sections?teacherId=${otherTeacher.id}`, teacher.cookie)),
    );
    expect(filteredOther.data).toEqual([]);

    const studentList = await json(await list(request('GET', '/sections', student.cookie)));
    expect(studentList.data).toEqual([]);

    const hidden = await getSection(
      request('GET', `/sections/${section.id}`, student.cookie),
      ctx(section.id),
    );
    expect(hidden.status).toBe(404);

    const adminView = await getSection(
      request('GET', `/sections/${section.id}`, admin.cookie),
      ctx(section.id),
    );
    expect(adminView.status).toBe(200);
  });
});

describe('section administration and enrollment (SCH-03)', () => {
  it('SCH-03 creates, filters, paginates, and updates sections', async () => {
    const cohort = await makeCohort();
    const payload = {
      courseId,
      termId,
      teacherId: teacher.id,
      cohortId: cohort.id,
      label: 'A',
      capacity: 40,
    };
    const created = await create(request('POST', '/sections', admin.cookie, payload));
    expect(created.status).toBe(201);
    const section = (await json(created)).data;
    expect(section).toMatchObject({
      code: `${courseCode}-A`,
      capacity: 40,
      enrolledCount: 0,
      termId,
      teacher: { id: teacher.id },
      cohort: { id: cohort.id },
    });

    const listed = await json(
      await list(
        request(
          'GET',
          `/sections?courseId=${courseId}&termId=${termId}&page=1&pageSize=1`,
          admin.cookie,
        ),
      ),
    );
    expect(listed).toMatchObject({ page: 1, pageSize: 1, total: 1 });
    expect(listed.data[0].id).toBe(section.id);

    const changed = await updateSection(
      request('PATCH', `/sections/${section.id}`, admin.cookie, {
        cohortId: null,
        capacity: 35,
      }),
      ctx(section.id),
    );
    expect(changed.status).toBe(200);
    expect((await json(changed)).data).toMatchObject({ cohort: null, capacity: 35 });
  });

  it('SCH-03 returns section details and validates references and unique labels', async () => {
    const section = await makeSection({ courseId, termId, teacherId: teacher.id });
    const room = await makeRoom();
    const term = await db.term.findUniqueOrThrow({ where: { id: termId } });
    await db.classSession.create({
      data: {
        sectionId: section.id,
        roomId: room.id,
        dayOfWeek: 1,
        startMin: 540,
        endMin: 630,
        validFrom: term.startDate,
        validTo: term.endDate,
      },
    });
    const rosterStudent = await createUser({ role: 'STUDENT' });
    await createEnrollment({ sectionId: section.id, studentId: rosterStudent.id });

    const response = await getSection(
      request('GET', `/sections/${section.id}`, teacher.cookie),
      ctx(section.id),
    );
    expect((await json(response)).data).toMatchObject({
      code: `${courseCode}-A`,
      sessions: [{ startTime: '09:00', endTime: '10:30' }],
      students: [{ id: rosterStudent.id }],
    });

    const duplicate = await create(
      request('POST', '/sections', admin.cookie, {
        courseId,
        termId,
        teacherId: teacher.id,
        label: 'A',
        capacity: 40,
      }),
    );
    expect(duplicate.status).toBe(409);

    const invalid = await create(
      request('POST', '/sections', admin.cookie, {
        courseId: 'missing',
        termId,
        teacherId: teacher.id,
        label: 'B',
        capacity: 40,
      }),
    );
    expect(invalid.status).toBe(400);
  });

  it('SCH-03 enrolls every cohort member, skips existing enrollment, warns on room capacity, and unenrolls individually', async () => {
    const cohort = await makeCohort();
    const memberOne = await createUser({ role: 'STUDENT' });
    const memberTwo = await createUser({ role: 'STUDENT' });
    await db.cohortMember.createMany({
      data: [
        { cohortId: cohort.id, userId: memberOne.id },
        { cohortId: cohort.id, userId: memberTwo.id },
      ],
    });
    const section = await makeSection({
      courseId,
      termId,
      teacherId: teacher.id,
      cohortId: cohort.id,
      capacity: 1,
    });
    const room = await makeRoom({ capacity: 1 });
    const term = await db.term.findUniqueOrThrow({ where: { id: termId } });
    await db.classSession.create({
      data: {
        sectionId: section.id,
        roomId: room.id,
        dayOfWeek: 2,
        startMin: 600,
        endMin: 690,
        validFrom: term.startDate,
        validTo: term.endDate,
      },
    });

    const first = await enroll(
      request('POST', `/sections/${section.id}/enrollments`, admin.cookie, { cohortId: cohort.id }),
      ctx(section.id),
    );
    expect(first.status).toBe(200);
    expect((await json(first)).data).toMatchObject({
      added: 2,
      skipped: 0,
      warnings: [
        {
          section: `${courseCode}-A`,
          room: room.code,
          roomCapacity: 1,
          enrolledCount: 2,
        },
      ],
    });

    const repeated = await enroll(
      request('POST', `/sections/${section.id}/enrollments`, admin.cookie, { cohortId: cohort.id }),
      ctx(section.id),
    );
    expect((await json(repeated)).data).toMatchObject({ added: 0, skipped: 2 });
    const newStudent = await createUser({ role: 'STUDENT' });
    const individual = await enroll(
      request('POST', `/sections/${section.id}/enrollments`, admin.cookie, {
        studentIds: [newStudent.id],
      }),
      ctx(section.id),
    );
    expect((await json(individual)).data).toMatchObject({
      added: 1,
      skipped: 0,
      warnings: [{ enrolledCount: 3 }],
    });
    expect(await db.enrollment.count({ where: { sectionId: section.id } })).toBe(3);

    const removed = await unenroll(
      request('DELETE', `/sections/${section.id}/enrollments/${memberOne.id}`, admin.cookie),
      enrollmentCtx(section.id, memberOne.id),
    );
    expect(removed.status).toBe(204);
    expect(await db.enrollment.count({ where: { sectionId: section.id } })).toBe(2);

    const invalidStudent = await enroll(
      request('POST', `/sections/${section.id}/enrollments`, admin.cookie, {
        studentIds: [teacher.id],
      }),
      ctx(section.id),
    );
    expect(invalidStudent.status).toBe(400);
  });
});
