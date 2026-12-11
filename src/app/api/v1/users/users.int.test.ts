/* eslint-disable @typescript-eslint/no-explicit-any -- test helpers read loosely typed JSON bodies */
import { beforeEach, describe, expect, it } from 'vitest';
import { PATCH, GET as getUser } from '@/app/api/v1/users/[id]/route';
import { POST as resetPassword } from '@/app/api/v1/users/[id]/reset-password/route';
import { GET as listUsers, POST as createUser } from '@/app/api/v1/users/route';
import { db } from '@/lib/db';
import { requireSession } from '@/lib/rbac';
import { countUsers } from '@/modules/platform';
import {
  createUserWithPassword,
  requestWithCookie,
  signInCookie,
  TEST_PASSWORD,
} from '../../../../../tests/auth-helpers';
import {
  createCohort,
  createSection,
  createUser as makeUser,
  resetDb,
} from '../../../../../tests/factories';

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

let admin: { id: string; email: string; cookie: string };
let teacher: { id: string; email: string; cookie: string };
let student: { id: string; email: string; cookie: string };

async function account(role: 'ADMIN' | 'TEACHER' | 'STUDENT') {
  const { user } = await createUserWithPassword({ role });
  return { id: user.id, email: user.email, cookie: await signInCookie(user.email) };
}

beforeEach(async () => {
  await resetDb();
  admin = await account('ADMIN');
  teacher = await account('TEACHER');
  student = await account('STUDENT');
});

// Every endpoint: 401 without a session, 403 for roles without users.manage (PRT-05).
const endpoints: [string, (cookie?: string) => Promise<Response>][] = [
  ['GET /users', (c) => listUsers(request('GET', '/users', c), undefined)],
  [
    'POST /users',
    (c) =>
      createUser(
        request('POST', '/users', c, { name: 'N', email: 'n@kit.example', role: 'ADMIN' }),
        undefined,
      ),
  ],
  ['GET /users/{id}', (c) => getUser(request('GET', '/users/x', c), ctx('x'))],
  ['PATCH /users/{id}', (c) => PATCH(request('PATCH', '/users/x', c, { name: 'N' }), ctx('x'))],
  [
    'POST /users/{id}/reset-password',
    (c) => resetPassword(request('POST', '/users/x/reset-password', c), ctx('x')),
  ],
];

describe('access control (PRT-05)', () => {
  for (const [name, call] of endpoints) {
    it(`PRT-05 ${name} returns 401 without a session`, async () => {
      const res = await call();
      expect(res.status).toBe(401);
      expect((await json(res)).error.code).toBe('UNAUTHENTICATED');
    });

    it(`PRT-05 ${name} returns 403 for a student`, async () => {
      const res = await call(student.cookie);
      expect(res.status).toBe(403);
      expect((await json(res)).error.code).toBe('FORBIDDEN');
    });

    it(`PRT-05 ${name} returns 403 for a teacher`, async () => {
      expect((await call(teacher.cookie)).status).toBe(403);
    });
  }

  it('PRT-05 an admin who still has to change the password is blocked (PASSWORD_CHANGE_REQUIRED)', async () => {
    const { user } = await createUserWithPassword({ role: 'ADMIN', mustChangePassword: true });
    const res = await listUsers(
      request('GET', '/users', await signInCookie(user.email)),
      undefined,
    );
    expect(res.status).toBe(403);
    expect((await json(res)).error.details.reason).toBe('PASSWORD_CHANGE_REQUIRED');
  });
});

describe('GET /users (PRT-05)', () => {
  it('PRT-05 lists users with page, pageSize and total, sorted by name', async () => {
    const res = await listUsers(request('GET', '/users', admin.cookie), undefined);
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body).toMatchObject({ page: 1, pageSize: 20, total: 3 });
    const names: string[] = body.data.map((u: Json) => u.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(Object.keys(body.data[0]).sort()).toEqual([
      'cohortId',
      'createdAt',
      'email',
      'id',
      'isActive',
      'mustChangePassword',
      'name',
      'role',
      'studentCode',
    ]);
  });

  it('PRT-05 pages through the results', async () => {
    for (let i = 0; i < 25; i++) await makeUser({ role: 'STUDENT' });
    const page3 = await json(
      await listUsers(request('GET', '/users?page=3&pageSize=10', admin.cookie), undefined),
    );
    expect(page3).toMatchObject({ page: 3, pageSize: 10, total: 28 });
    expect(page3.data).toHaveLength(8);
  });

  it('PRT-05 filters by role, active flag and cohort', async () => {
    const cohort = await createCohort({ name: 'SE Year 4' });
    const inCohort = await makeUser({ role: 'STUDENT' });
    await db.cohortMember.create({ data: { userId: inCohort.id, cohortId: cohort.id } });
    await makeUser({ role: 'STUDENT', isActive: false });

    const get = async (qs: string) =>
      json(await listUsers(request('GET', `/users?${qs}`, admin.cookie), undefined));
    expect((await get('role=TEACHER')).total).toBe(1);
    expect((await get('role=STUDENT')).total).toBe(3);
    expect((await get('isActive=false')).total).toBe(1);
    expect((await get('role=STUDENT&isActive=true')).total).toBe(2);
    const byCohort = await get(`cohortId=${cohort.id}`);
    expect(byCohort.data.map((u: Json) => u.id)).toEqual([inCohort.id]);
    expect(byCohort.data[0].cohortId).toBe(cohort.id);
  });

  it('PRT-05 searches name, email and student code, ignoring case', async () => {
    await makeUser({
      role: 'STUDENT',
      name: 'Alice Searchable',
      email: 'alice.s@kit.example',
      studentCode: 'KIT26901',
    });
    const get = async (q: string) =>
      json(await listUsers(request('GET', `/users?q=${q}`, admin.cookie), undefined));
    expect((await get('searchable')).total).toBe(1);
    expect((await get('ALICE.S@')).total).toBe(1);
    expect((await get('kit26901')).total).toBe(1);
    expect((await get('nobody-matches-this')).total).toBe(0);
  });

  it('PRT-05 returns 400 for an unknown parameter or an impossible page size', async () => {
    for (const qs of ['pageSize=500', 'page=0', 'sort=name', 'role=JANITOR']) {
      const res = await listUsers(request('GET', `/users?${qs}`, admin.cookie), undefined);
      expect(res.status, qs).toBe(400);
      expect((await json(res)).error.code).toBe('VALIDATION');
    }
  });
});

describe('POST /users (PRT-05)', () => {
  const body = {
    name: 'Sok Dara',
    email: 'sok.dara@kit.example',
    role: 'STUDENT',
    studentCode: 'KIT26500',
  };
  const post = (payload: unknown) =>
    createUser(request('POST', '/users', admin.cookie, payload), undefined);

  it('PRT-05 creates the user with a one-time temporary password that must be changed', async () => {
    const cohort = await createCohort({ name: 'IT Year 1' });
    const res = await post({ ...body, cohortId: cohort.id });
    expect(res.status).toBe(201);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const { data } = await json(res);
    expect(data.temporaryPassword).toMatch(/^[a-km-zA-HJ-NP-Z2-9]{12}$/);
    expect(data.user).toMatchObject({
      name: 'Sok Dara',
      email: 'sok.dara@kit.example',
      role: 'STUDENT',
      studentCode: 'KIT26500',
      cohortId: cohort.id,
      isActive: true,
      mustChangePassword: true,
    });

    // The password is stored hashed, works for sign-in, and forces a change first.
    const account = await db.account.findFirstOrThrow({ where: { userId: data.user.id } });
    expect(account.password).not.toContain(data.temporaryPassword);
    const cookie = await signInCookie('sok.dara@kit.example', data.temporaryPassword);
    await expect(requireSession(requestWithCookie(cookie))).rejects.toMatchObject({
      status: 403,
      details: { reason: 'PASSWORD_CHANGE_REQUIRED' },
    });
  });

  it('PRT-05 creates a teacher and an admin without a student code', async () => {
    for (const role of ['TEACHER', 'ADMIN']) {
      const res = await post({ name: role, email: `${role.toLowerCase()}.new@kit.example`, role });
      expect(res.status).toBe(201);
      expect((await json(res)).data.user).toMatchObject({
        role,
        studentCode: null,
        cohortId: null,
      });
    }
  });

  it('PRT-05 lower-cases and trims the email', async () => {
    const res = await post({ ...body, email: '  Sok.Dara@KIT.example ' });
    expect((await json(res)).data.user.email).toBe('sok.dara@kit.example');
  });

  it('PRT-05 returns 400 with fieldErrors when the student code is missing or not allowed', async () => {
    const noCode: Record<string, unknown> = { ...body };
    delete noCode.studentCode;
    const missing = await post(noCode);
    expect(missing.status).toBe(400);
    expect((await json(missing)).error.details.fieldErrors.studentCode).toEqual([
      'Students need a student code.',
    ]);

    const notAllowed = await post({
      name: 'T',
      email: 't.new@kit.example',
      role: 'TEACHER',
      studentCode: 'KIT1',
    });
    expect((await json(notAllowed)).error.details.fieldErrors.studentCode).toEqual([
      'Only students have a student code.',
    ]);
  });

  it('PRT-05 returns 400 for a cohort that does not exist, a bad email, extra fields and a non-JSON body', async () => {
    const cohort = await post({ ...body, cohortId: 'no-such-cohort' });
    expect(cohort.status).toBe(400);
    expect((await json(cohort)).error.details.fieldErrors.cohortId).toEqual([
      'This cohort does not exist.',
    ]);

    expect((await post({ ...body, email: 'not-an-email' })).status).toBe(400);
    expect((await post({ ...body, isActive: false })).status).toBe(400);
    expect((await post({ ...body, mustChangePassword: false })).status).toBe(400);
    const notJson = await createUser(
      new Request(`${ORIGIN}/api/v1/users`, {
        method: 'POST',
        headers: { cookie: admin.cookie, 'content-type': 'application/json' },
        body: 'nope',
      }),
      undefined,
    );
    expect(notJson.status).toBe(400);
  });

  it('PRT-05 returns 409 for a duplicate email (any letter case) and a duplicate student code', async () => {
    expect((await post(body)).status).toBe(201);

    const sameEmail = await post({
      ...body,
      email: 'SOK.DARA@kit.example',
      studentCode: 'KIT26501',
    });
    expect(sameEmail.status).toBe(409);
    expect((await json(sameEmail)).error.details.fieldErrors.email).toEqual([
      'A user with this email already exists.',
    ]);

    const sameCode = await post({ ...body, email: 'other@kit.example', studentCode: 'kit26500' });
    expect(sameCode.status).toBe(409);
    expect((await json(sameCode)).error.details.fieldErrors.studentCode).toEqual([
      'This student code is already used.',
    ]);
    expect(await db.user.count({ where: { email: 'other@kit.example' } })).toBe(0);
  });
});

describe('GET /users/{id} (PRT-05)', () => {
  it('PRT-05 returns the user, or 404', async () => {
    const found = await getUser(
      request('GET', `/users/${student.id}`, admin.cookie),
      ctx(student.id),
    );
    expect(found.status).toBe(200);
    expect((await json(found)).data).toMatchObject({ id: student.id, role: 'STUDENT' });

    const missing = await getUser(request('GET', '/users/nope', admin.cookie), ctx('nope'));
    expect(missing.status).toBe(404);
    expect((await json(missing)).error.code).toBe('NOT_FOUND');
  });
});

describe('PATCH /users/{id} (PRT-05)', () => {
  const patch = (id: string, payload: unknown) =>
    PATCH(request('PATCH', `/users/${id}`, admin.cookie, payload), ctx(id));

  it('PRT-05 edits the name and leaves the sessions alone', async () => {
    const res = await patch(student.id, { name: 'Renamed Student' });
    expect(res.status).toBe(200);
    expect((await json(res)).data.name).toBe('Renamed Student');
    expect(await db.session.count({ where: { userId: student.id } })).toBe(1);
  });

  it('PRT-05 returns 400 for an empty body, unknown fields (the email cannot change) and bad values; 404 for an unknown user', async () => {
    expect((await patch(student.id, {})).status).toBe(400);
    expect((await patch(student.id, { email: 'new@kit.example' })).status).toBe(400);
    expect((await patch(student.id, { role: 'JANITOR' })).status).toBe(400);
    expect((await patch('nope', { name: 'X' })).status).toBe(404);
  });

  it('PRT-05 deactivating signs the user out at once and blocks sign-in until reactivated', async () => {
    expect(await db.session.count({ where: { userId: student.id } })).toBe(1);

    const off = await patch(student.id, { isActive: false });
    expect(off.status).toBe(200);
    expect((await json(off)).data.isActive).toBe(false);
    expect(await db.session.count({ where: { userId: student.id } })).toBe(0);
    await expect(requireSession(requestWithCookie(student.cookie))).rejects.toMatchObject({
      status: 401,
    });
    await expect(signInCookie(student.email)).rejects.toThrow(/401/);

    const on = await patch(student.id, { isActive: true });
    expect((await json(on)).data.isActive).toBe(true);
    await expect(signInCookie(student.email)).resolves.toContain('session_token');
  });

  it('PRT-05 an admin cannot deactivate or demote themselves', async () => {
    const off = await patch(admin.id, { isActive: false });
    expect(off.status).toBe(409);
    expect((await json(off)).error.message).toBe(
      'You cannot deactivate or demote your own account.',
    );
    expect((await patch(admin.id, { role: 'TEACHER' })).status).toBe(409);
    expect(await db.user.findUniqueOrThrow({ where: { id: admin.id } })).toMatchObject({
      role: 'ADMIN',
      isActive: true,
    });
    // Renaming oneself is fine.
    expect((await patch(admin.id, { name: 'Me' })).status).toBe(200);
  });

  it('PRT-05 changes a student to a teacher: student code and cohort are cleared', async () => {
    const cohort = await createCohort();
    await patch(student.id, { cohortId: cohort.id });
    const res = await patch(student.id, { role: 'TEACHER' });
    expect(res.status).toBe(200);
    expect((await json(res)).data).toMatchObject({
      role: 'TEACHER',
      studentCode: null,
      cohortId: null,
    });
    expect(await db.cohortMember.count({ where: { userId: student.id } })).toBe(0);
  });

  it('PRT-05 changes a teacher to a student only with a student code', async () => {
    const noCode = await patch(teacher.id, { role: 'STUDENT' });
    expect(noCode.status).toBe(400);
    expect((await json(noCode)).error.details.fieldErrors.studentCode).toEqual([
      'Students need a student code.',
    ]);

    const ok = await patch(teacher.id, { role: 'STUDENT', studentCode: 'kit26777' });
    expect(ok.status).toBe(200);
    expect((await json(ok)).data).toMatchObject({ role: 'STUDENT', studentCode: 'KIT26777' });
  });

  it('PRT-05 moves a student to another cohort and out of cohorts', async () => {
    const a = await createCohort({ name: 'Cohort A' });
    const b = await createCohort({ name: 'Cohort B' });
    expect((await json(await patch(student.id, { cohortId: a.id }))).data.cohortId).toBe(a.id);
    expect((await json(await patch(student.id, { cohortId: b.id }))).data.cohortId).toBe(b.id);
    expect(await db.cohortMember.count({ where: { userId: student.id } })).toBe(1);
    expect((await json(await patch(student.id, { cohortId: null }))).data.cohortId).toBeNull();
    expect((await patch(student.id, { cohortId: 'no-such-cohort' })).status).toBe(400);
  });

  it('PRT-05 returns 409 when the new student code belongs to someone else', async () => {
    const other = await makeUser({ role: 'STUDENT', studentCode: 'KIT26888' });
    const res = await patch(student.id, { studentCode: 'KIT26888' });
    expect(res.status).toBe(409);
    expect((await json(res)).error.details.fieldErrors.studentCode).toEqual([
      'This student code is already used.',
    ]);
    expect(other.studentCode).toBe('KIT26888');
  });

  it('PRT-05 a teacher who still teaches sections cannot change role', async () => {
    await createSection({ teacherId: teacher.id });
    const res = await patch(teacher.id, { role: 'ADMIN' });
    expect(res.status).toBe(409);
    expect((await json(res)).error.message).toBe(
      'This teacher still teaches 1 section. Reassign it first.',
    );
    expect((await db.user.findUniqueOrThrow({ where: { id: teacher.id } })).role).toBe('TEACHER');
  });
});

describe('POST /users/{id}/reset-password (PRT-05)', () => {
  const reset = (id: string, cookie = admin.cookie) =>
    resetPassword(request('POST', `/users/${id}/reset-password`, cookie), ctx(id));

  it('PRT-05 issues a new temporary password, signs the user out everywhere and forces a change', async () => {
    const before = await signInCookie(student.email);
    const res = await reset(student.id);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const { temporaryPassword } = (await json(res)).data;
    expect(temporaryPassword).toMatch(/^[a-km-zA-HJ-NP-Z2-9]{12}$/);

    expect(await db.session.count({ where: { userId: student.id } })).toBe(0);
    await expect(requireSession(requestWithCookie(before))).rejects.toMatchObject({ status: 401 });
    await expect(signInCookie(student.email, TEST_PASSWORD)).rejects.toThrow(/401/);

    const cookie = await signInCookie(student.email, temporaryPassword);
    await expect(requireSession(requestWithCookie(cookie))).rejects.toMatchObject({
      status: 403,
      details: { reason: 'PASSWORD_CHANGE_REQUIRED' },
    });
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: student.id } })).mustChangePassword,
    ).toBe(true);
  });

  it('PRT-05 clears a sign-in lockout, so the user can use the new password at once', async () => {
    await db.loginThrottle.create({
      data: { key: student.email, failedCount: 5, windowStart: new Date() },
    });
    const { temporaryPassword } = (await json(await reset(student.id))).data;
    expect(await db.loginThrottle.count({ where: { key: student.email } })).toBe(0);
    await expect(signInCookie(student.email, temporaryPassword)).resolves.toContain(
      'session_token',
    );
  });

  it('PRT-05 gives a user without a password account one', async () => {
    const bare = await makeUser({ role: 'TEACHER' });
    const { temporaryPassword } = (await json(await reset(bare.id))).data;
    await expect(signInCookie(bare.email, temporaryPassword)).resolves.toContain('session_token');
  });

  it('PRT-05 returns 404 for an unknown user and 409 when an admin resets their own password', async () => {
    expect((await reset('nope')).status).toBe(404);
    const self = await reset(admin.id);
    expect(self.status).toBe(409);
    expect((await json(self)).error.message).toBe(
      'To change your own password, use the change password page.',
    );
    expect(await db.session.count({ where: { userId: admin.id } })).toBe(1);
  });
});

describe('platform.countUsers (PRT-05)', () => {
  it('PRT-05 counts active users by role and leaves deactivated ones out', async () => {
    await makeUser({ role: 'STUDENT' });
    await makeUser({ role: 'STUDENT', isActive: false });
    await makeUser({ role: 'TEACHER', isActive: false });
    expect(await countUsers()).toEqual({ STUDENT: 2, TEACHER: 1, ADMIN: 1, total: 4 });
  });
});
