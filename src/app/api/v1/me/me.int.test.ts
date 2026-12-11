import { beforeEach, describe, expect, it } from 'vitest';
import { GET as getMe } from '@/app/api/v1/me/route';
import { POST as changePassword } from '@/app/api/v1/me/password/route';
import { db } from '@/lib/db';
import { requirePermission } from '@/lib/rbac';
import {
  createUserWithPassword,
  requestWithCookie,
  signInCookie,
  TEST_PASSWORD,
} from '../../../../../tests/auth-helpers';
import { createCohort, resetDb } from '../../../../../tests/factories';

const ORIGIN = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
const NEW_PASSWORD = 'Brand-new-pass-9';

beforeEach(async () => {
  await resetDb();
});

const get = (cookie?: string) => getMe(requestWithCookie(cookie, '/api/v1/me'), undefined);

function post(body: unknown, cookie?: string) {
  return changePassword(
    new Request(`${ORIGIN}/api/v1/me/password`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    }),
    undefined,
  );
}

describe('GET /api/v1/me (PRT-03)', () => {
  it('PRT-03 returns 401 without a session', async () => {
    const res = await get();
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe('UNAUTHENTICATED');
  });

  it('PRT-03 returns the profile, permissions and cohort of a student', async () => {
    const { user } = await createUserWithPassword({ role: 'STUDENT' });
    const cohort = await createCohort({ name: 'SE Year 4' });
    await db.cohortMember.create({ data: { userId: user.id, cohortId: cohort.id } });

    const res = await get(await signInCookie(user.email));
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data).toMatchObject({
      id: user.id,
      email: user.email,
      role: 'STUDENT',
      studentCode: user.studentCode,
      mustChangePassword: false,
      cohort: { id: cohort.id, name: 'SE Year 4' },
    });
    expect(data.permissions).toEqual([
      'announcements.read',
      'timetable.view_own',
      'feedback.submit',
    ]);
  });

  it('PRT-03 returns cohort null for staff', async () => {
    const { user } = await createUserWithPassword({ role: 'ADMIN' });
    const { data } = await (await get(await signInCookie(user.email))).json();
    expect(data.cohort).toBeNull();
    expect(data.permissions).toContain('users.manage');
  });

  it('PRT-03 works while a password change is still pending', async () => {
    const { user } = await createUserWithPassword({ mustChangePassword: true });
    const res = await get(await signInCookie(user.email));
    expect(res.status).toBe(200);
    expect((await res.json()).data.mustChangePassword).toBe(true);
  });
});

describe('forced password change blocks the rest of the API (PRT-03)', () => {
  it('PRT-03 other routes answer 403 PASSWORD_CHANGE_REQUIRED until the password is changed', async () => {
    const { user } = await createUserWithPassword({ mustChangePassword: true });
    const cookie = await signInCookie(user.email);
    await expect(
      requirePermission(requestWithCookie(cookie), 'timetable.view_own'),
    ).rejects.toMatchObject({ status: 403, details: { reason: 'PASSWORD_CHANGE_REQUIRED' } });
  });
});

describe('POST /api/v1/me/password (PRT-03)', () => {
  it('PRT-03 returns 401 without a session', async () => {
    const res = await post({ currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD });
    expect(res.status).toBe(401);
  });

  it('PRT-03 returns 400 with fieldErrors for a wrong current password', async () => {
    const { user } = await createUserWithPassword({ mustChangePassword: true });
    const cookie = await signInCookie(user.email);
    const res = await post(
      { currentPassword: 'not-my-password', newPassword: NEW_PASSWORD },
      cookie,
    );
    expect(res.status).toBe(400);
    const { error } = await res.json();
    expect(error.code).toBe('VALIDATION');
    expect(error.details.fieldErrors.currentPassword).toHaveLength(1);
    // Nothing changed: the flag is still set and the old password still works.
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).mustChangePassword).toBe(
      true,
    );
    await expect(signInCookie(user.email, TEST_PASSWORD)).resolves.toContain('session_token');
  });

  it('PRT-03 returns 400 for a new password shorter than 8, identical to the old one, or with extra fields', async () => {
    const { user } = await createUserWithPassword();
    const cookie = await signInCookie(user.email);

    const short = await post({ currentPassword: TEST_PASSWORD, newPassword: 'short' }, cookie);
    expect(short.status).toBe(400);
    expect((await short.json()).error.details.fieldErrors.newPassword).toHaveLength(1);

    const same = await post({ currentPassword: TEST_PASSWORD, newPassword: TEST_PASSWORD }, cookie);
    expect(same.status).toBe(400);
    expect((await same.json()).error.details.fieldErrors.newPassword).toHaveLength(1);

    const extra = await post(
      { currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD, role: 'ADMIN' },
      cookie,
    );
    expect(extra.status).toBe(400);
    expect(await db.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({
      role: 'STUDENT',
    });
  });

  it('PRT-03 returns 400 for a body that is not JSON', async () => {
    const { user } = await createUserWithPassword();
    const cookie = await signInCookie(user.email);
    const res = await changePassword(
      new Request(`${ORIGIN}/api/v1/me/password`, {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: 'not json',
      }),
      undefined,
    );
    expect(res.status).toBe(400);
  });

  it('PRT-03 changes the password, clears the flag and keeps this browser signed in', async () => {
    const { user } = await createUserWithPassword({ mustChangePassword: true });
    const oldCookie = await signInCookie(user.email);

    const res = await post(
      { currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD },
      oldCookie,
    );
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');

    // The flag is cleared, and the response carries the cookie of a fresh session.
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).mustChangePassword).toBe(
      false,
    );
    const raw = res.headers.getSetCookie().find((c) => c.includes('session_token'));
    expect(raw).toBeTruthy();
    const newCookie = raw!.split(';')[0]!;
    const me = await (await get(newCookie)).json();
    expect(me.data.mustChangePassword).toBe(false);

    // Other sessions were revoked, so the old cookie is dead.
    expect((await get(oldCookie)).status).toBe(401);
    expect(await db.session.count({ where: { userId: user.id } })).toBe(1);
  });

  it('PRT-03 the new password signs in and the old one no longer does', async () => {
    const { user } = await createUserWithPassword();
    const cookie = await signInCookie(user.email);
    expect(
      (await post({ currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD }, cookie)).status,
    ).toBe(204);

    await expect(signInCookie(user.email, NEW_PASSWORD)).resolves.toContain('session_token');
    await expect(signInCookie(user.email, TEST_PASSWORD)).rejects.toThrow(/401/);
  });

  it('PRT-03 after the change the rest of the API is open again', async () => {
    const { user } = await createUserWithPassword({ mustChangePassword: true });
    const res = await post(
      { currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD },
      await signInCookie(user.email),
    );
    const newCookie = res.headers
      .getSetCookie()
      .find((c) => c.includes('session_token'))!
      .split(';')[0]!;
    await expect(
      requirePermission(requestWithCookie(newCookie), 'timetable.view_own'),
    ).resolves.toMatchObject({ userId: user.id });
  });
});
