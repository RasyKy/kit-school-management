/* eslint-disable @typescript-eslint/no-explicit-any -- test helpers read loosely typed JSON bodies */
import { beforeEach, describe, expect, it } from 'vitest';
import { GET as listTerms, POST as createTerm } from '@/app/api/v1/terms/route';
import { PATCH as updateTerm } from '@/app/api/v1/terms/[id]/route';
import { db } from '@/lib/db';
import { getCurrentTerm } from '@/modules/schedule';
import { createUserWithPassword, signInCookie } from '../../../../../tests/auth-helpers';
import { createTerm as makeTerm, resetDb } from '../../../../../tests/factories';

const ORIGIN = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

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

beforeEach(async () => {
  await resetDb();
  admin = await account('ADMIN');
  teacher = await account('TEACHER');
  student = await account('STUDENT');
});

const validTerm = {
  name: '2027 Semester 1',
  startDate: '2027-01-11',
  endDate: '2027-05-28',
  isCurrent: false,
};

const endpoints: [string, (cookie?: string) => Promise<Response>][] = [
  ['GET /terms', (cookie) => listTerms(request('GET', '/terms', cookie), undefined)],
  ['POST /terms', (cookie) => createTerm(request('POST', '/terms', cookie, validTerm), undefined)],
  [
    'PATCH /terms/{id}',
    (cookie) =>
      updateTerm(request('PATCH', '/terms/term-id', cookie, { name: 'Changed' }), ctx('term-id')),
  ],
];

describe('access control (SCH-01)', () => {
  for (const [name, call] of endpoints) {
    it(`SCH-01 ${name} returns 401 without a session`, async () => {
      const response = await call();
      expect(response.status).toBe(401);
      expect((await json(response)).error.code).toBe('UNAUTHENTICATED');
    });
  }

  for (const [name, call] of endpoints.slice(1)) {
    it(`SCH-01 ${name} returns 403 for a student`, async () => {
      const response = await call(student.cookie);
      expect(response.status).toBe(403);
      expect((await json(response)).error.code).toBe('FORBIDDEN');
    });

    it(`SCH-01 ${name} returns 403 for a teacher`, async () => {
      const response = await call(teacher.cookie);
      expect(response.status).toBe(403);
      expect((await json(response)).error.code).toBe('FORBIDDEN');
    });
  }

  it('SCH-01 allows signed-in students and teachers to list terms', async () => {
    for (const cookie of [student.cookie, teacher.cookie]) {
      expect((await listTerms(request('GET', '/terms', cookie), undefined)).status).toBe(200);
    }
  });
});

describe('term administration (SCH-01)', () => {
  it('SCH-01 creates and lists terms with newest start date first', async () => {
    await makeTerm({ name: 'Older term', startDate: new Date('2026-01-01T00:00:00Z') });
    const response = await createTerm(
      request('POST', '/terms', admin.cookie, validTerm),
      undefined,
    );

    expect(response.status).toBe(201);
    expect((await json(response)).data).toMatchObject(validTerm);

    const list = await json(await listTerms(request('GET', '/terms', admin.cookie), undefined));
    expect(list.data.map((term: Json) => term.name)).toEqual(['2027 Semester 1', 'Older term']);
  });

  it('SCH-01 switches the current term in one create transaction', async () => {
    const previous = await makeTerm({ name: 'Previous current term', isCurrent: true });

    const response = await createTerm(
      request('POST', '/terms', admin.cookie, {
        ...validTerm,
        isCurrent: true,
      }),
      undefined,
    );

    expect(response.status).toBe(201);
    const saved = (await json(response)).data;
    expect(saved.isCurrent).toBe(true);
    expect(await db.term.count({ where: { isCurrent: true } })).toBe(1);
    expect((await db.term.findUniqueOrThrow({ where: { id: previous.id } })).isCurrent).toBe(false);
    await expect(getCurrentTerm()).resolves.toMatchObject({ id: saved.id, isCurrent: true });
  });

  it('SCH-01 switches the current term when editing an existing term', async () => {
    const previous = await makeTerm({ name: 'Previous term', isCurrent: true });
    const next = await makeTerm({ name: 'Next term' });

    const response = await updateTerm(
      request('PATCH', `/terms/${next.id}`, admin.cookie, { isCurrent: true }),
      ctx(next.id),
    );

    expect(response.status).toBe(200);
    expect((await json(response)).data).toMatchObject({ id: next.id, isCurrent: true });
    expect(await db.term.count({ where: { isCurrent: true } })).toBe(1);
    expect((await db.term.findUniqueOrThrow({ where: { id: previous.id } })).isCurrent).toBe(false);
  });

  it('SCH-01 rejects invalid dates, reversed ranges and unknown fields', async () => {
    const invalidPayloads = [
      { ...validTerm, startDate: '2027-02-31' },
      { ...validTerm, startDate: '2027-05-28', endDate: '2027-01-11' },
      { ...validTerm, unexpected: true },
    ];

    for (const payload of invalidPayloads) {
      const response = await createTerm(
        request('POST', '/terms', admin.cookie, payload),
        undefined,
      );
      expect(response.status).toBe(400);
      expect((await json(response)).error.code).toBe('VALIDATION');
    }
  });

  it('SCH-01 validates edited dates against the term dates that remain unchanged', async () => {
    const term = await makeTerm({
      name: 'Date range term',
      startDate: new Date('2027-01-11T00:00:00Z'),
      endDate: new Date('2027-05-28T00:00:00Z'),
    });

    const response = await updateTerm(
      request('PATCH', `/terms/${term.id}`, admin.cookie, { startDate: '2027-06-01' }),
      ctx(term.id),
    );

    expect(response.status).toBe(400);
    expect((await json(response)).error.details.fieldErrors.endDate).toContain(
      'The end date must be after the start date.',
    );
  });

  it('SCH-01 returns 409 when a term name is already in use', async () => {
    await makeTerm({ name: validTerm.name });

    const response = await createTerm(
      request('POST', '/terms', admin.cookie, validTerm),
      undefined,
    );

    expect(response.status).toBe(409);
    expect((await json(response)).error.details.fieldErrors.name).toContain(
      'A term with this name already exists.',
    );
  });

  it('SCH-01 returns 404 when editing a missing term', async () => {
    const response = await updateTerm(
      request('PATCH', '/terms/missing-term', admin.cookie, { name: 'Changed' }),
      ctx('missing-term'),
    );

    expect(response.status).toBe(404);
    expect((await json(response)).error.code).toBe('NOT_FOUND');
  });
});
