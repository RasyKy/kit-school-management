/* eslint-disable @typescript-eslint/no-explicit-any -- test helpers read loosely typed JSON bodies */
import { beforeEach, describe, expect, it } from 'vitest';
import { PATCH as updateCohort } from '@/app/api/v1/cohorts/[id]/route';
import { GET as listCohorts, POST as createCohort } from '@/app/api/v1/cohorts/route';
import { db } from '@/lib/db';
import { createUserWithPassword, signInCookie } from '../../../../../tests/auth-helpers';
import { createCohort as makeCohort, resetDb } from '../../../../../tests/factories';

const ORIGIN = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const list = (req: Request) => listCohorts(req, undefined);
const create = (req: Request) => createCohort(req, undefined);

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

const validCohort = {
  name: 'SE Year 4',
  programme: 'Software Engineering',
  year: 4,
};

const endpoints: [string, (cookie?: string) => Promise<Response>][] = [
  ['GET /cohorts', (cookie) => list(request('GET', '/cohorts', cookie))],
  ['POST /cohorts', (cookie) => create(request('POST', '/cohorts', cookie, validCohort))],
  [
    'PATCH /cohorts/{id}',
    (cookie) =>
      updateCohort(
        request('PATCH', '/cohorts/cohort-id', cookie, { programme: 'Information Technology' }),
        ctx('cohort-id'),
      ),
  ],
];

beforeEach(async () => {
  await resetDb();
  admin = await account('ADMIN');
  teacher = await account('TEACHER');
  student = await account('STUDENT');
});

describe('cohort access control (SCH-03)', () => {
  for (const [name, call] of endpoints) {
    it(`SCH-03 ${name} returns 401 without a session`, async () => {
      const response = await call();
      expect(response.status).toBe(401);
      expect((await json(response)).error.code).toBe('UNAUTHENTICATED');
    });
  }

  for (const [name, call] of endpoints.slice(1)) {
    it(`SCH-03 ${name} returns 403 for a student and teacher`, async () => {
      for (const cookie of [student.cookie, teacher.cookie]) {
        const response = await call(cookie);
        expect(response.status).toBe(403);
        expect((await json(response)).error.code).toBe('FORBIDDEN');
      }
    });
  }

  it('SCH-03 allows every signed-in role to list cohorts', async () => {
    for (const cookie of [student.cookie, teacher.cookie, admin.cookie]) {
      expect((await list(request('GET', '/cohorts', cookie))).status).toBe(200);
    }
  });
});

describe('cohort administration (SCH-03)', () => {
  it('SCH-03 creates, edits and lists cohorts with their current member count', async () => {
    const created = await create(request('POST', '/cohorts', admin.cookie, validCohort));
    expect(created.status).toBe(201);
    const cohort = (await json(created)).data;
    expect(cohort).toMatchObject({ ...validCohort, memberCount: 0 });

    await db.cohortMember.create({ data: { cohortId: cohort.id, userId: student.id } });
    const updated = await updateCohort(
      request('PATCH', `/cohorts/${cohort.id}`, admin.cookie, {
        programme: 'Information Technology',
        year: 3,
      }),
      ctx(cohort.id),
    );
    expect(updated.status).toBe(200);
    expect((await json(updated)).data).toMatchObject({
      id: cohort.id,
      name: validCohort.name,
      programme: 'Information Technology',
      year: 3,
      memberCount: 1,
    });

    const listed = await json(await list(request('GET', '/cohorts', student.cookie)));
    expect(listed.data).toHaveLength(1);
    expect(listed.data[0]).toMatchObject({ id: cohort.id, memberCount: 1 });
  });

  it('SCH-03 rejects duplicate names, invalid bodies and missing cohorts', async () => {
    await makeCohort({ name: validCohort.name });
    const other = await makeCohort({ name: 'IT Year 2' });
    const duplicate = await create(request('POST', '/cohorts', admin.cookie, validCohort));
    expect(duplicate.status).toBe(409);

    const invalid = await create(
      request('POST', '/cohorts', admin.cookie, { ...validCohort, year: 7, extra: true }),
    );
    expect(invalid.status).toBe(400);

    const conflict = await updateCohort(
      request('PATCH', `/cohorts/${other.id}`, admin.cookie, { name: validCohort.name }),
      ctx(other.id),
    );
    expect(conflict.status).toBe(409);

    const missing = await updateCohort(
      request('PATCH', '/cohorts/missing', admin.cookie, { name: 'Changed cohort' }),
      ctx('missing'),
    );
    expect(missing.status).toBe(404);
  });
});
