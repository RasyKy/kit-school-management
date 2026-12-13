/* eslint-disable @typescript-eslint/no-explicit-any -- test helpers read loosely typed JSON bodies */
import { beforeEach, describe, expect, it } from 'vitest';
import { PATCH as updateCourse } from '@/app/api/v1/courses/[id]/route';
import { GET as listCourses, POST as createCourse } from '@/app/api/v1/courses/route';
import { createUserWithPassword, signInCookie } from '../../../../../tests/auth-helpers';
import { createCourse as makeCourse, resetDb } from '../../../../../tests/factories';

const ORIGIN = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const list = (req: Request) => listCourses(req, undefined);
const create = (req: Request) => createCourse(req, undefined);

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

async function account(role: 'ADMIN' | 'TEACHER' | 'STUDENT') {
  const { user } = await createUserWithPassword({ role });
  return { id: user.id, cookie: await signInCookie(user.email) };
}

const validCourse = {
  code: 'SE301',
  title: 'Software Architecture',
  credits: 3,
};

const endpoints: [string, (cookie?: string) => Promise<Response>][] = [
  ['GET /courses', (cookie) => list(request('GET', '/courses', cookie))],
  ['POST /courses', (cookie) => create(request('POST', '/courses', cookie, validCourse))],
  [
    'PATCH /courses/{id}',
    (cookie) =>
      updateCourse(
        request('PATCH', '/courses/course-id', cookie, { title: 'Updated Course' }),
        ctx('course-id'),
      ),
  ],
];

beforeEach(async () => {
  await resetDb();
  admin = await account('ADMIN');
  teacher = await account('TEACHER');
  student = await account('STUDENT');
});

describe('course access control (SCH-03)', () => {
  for (const [name, call] of endpoints) {
    it(`SCH-03 ${name} returns 401 without a session`, async () => {
      const response = await call();
      expect(response.status).toBe(401);
      expect((await json(response)).error.code).toBe('UNAUTHENTICATED');
    });
  }

  for (const [name, call] of endpoints.slice(1)) {
    it(`SCH-03 ${name} returns 403 for students and teachers`, async () => {
      for (const cookie of [student.cookie, teacher.cookie]) {
        const response = await call(cookie);
        expect(response.status).toBe(403);
        expect((await json(response)).error.code).toBe('FORBIDDEN');
      }
    });
  }

  it('SCH-03 lets every signed-in role list courses', async () => {
    for (const cookie of [student.cookie, teacher.cookie, admin.cookie]) {
      expect((await list(request('GET', '/courses', cookie))).status).toBe(200);
    }
  });
});

describe('course administration (SCH-03)', () => {
  it('SCH-03 creates, edits, lists, and searches courses', async () => {
    const created = await create(request('POST', '/courses', admin.cookie, validCourse));
    expect(created.status).toBe(201);
    const course = (await json(created)).data;
    expect(course).toMatchObject(validCourse);

    const updated = await updateCourse(
      request('PATCH', `/courses/${course.id}`, admin.cookie, { credits: 4 }),
      ctx(course.id),
    );
    expect(updated.status).toBe(200);
    expect((await json(updated)).data).toMatchObject({
      ...validCourse,
      credits: 4,
    });

    const listed = await json(
      await list(request('GET', '/courses?q=architecture', student.cookie)),
    );
    expect(listed.data).toHaveLength(1);
    expect(listed.data[0].id).toBe(course.id);
  });

  it('SCH-03 rejects duplicate codes, invalid input, and missing courses', async () => {
    await makeCourse({ code: validCourse.code });
    const duplicate = await create(request('POST', '/courses', admin.cookie, validCourse));
    expect(duplicate.status).toBe(409);

    const invalid = await create(
      request('POST', '/courses', admin.cookie, { ...validCourse, credits: 11, extra: true }),
    );
    expect(invalid.status).toBe(400);

    const missing = await updateCourse(
      request('PATCH', '/courses/missing', admin.cookie, { title: 'Changed Course' }),
      ctx('missing'),
    );
    expect(missing.status).toBe(404);
  });
});
