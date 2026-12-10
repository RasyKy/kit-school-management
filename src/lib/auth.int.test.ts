import { beforeEach, describe, expect, it } from 'vitest';
import { POST } from '@/app/api/auth/[...all]/route';
import { throttleKey } from '@/lib/auth-throttle-rules';
import { db } from '@/lib/db';
import { createUserWithPassword, TEST_PASSWORD } from '../../tests/auth-helpers';
import { resetDb } from '../../tests/factories';

const ORIGIN = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
const SESSION_COOKIE = 'better-auth.session_token';

function authPost(path: string, body: unknown, cookie?: string): Promise<Response> {
  return POST(
    new Request(`${ORIGIN}/api/auth/${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ORIGIN,
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

const signIn = (email: string, password: string) => authPost('sign-in/email', { email, password });

/** The "name=value" pair of the session cookie from a sign-in response. */
function sessionCookieFrom(res: Response): string {
  const raw = res.headers.getSetCookie().find((c) => c.includes(SESSION_COOKIE));
  if (!raw) throw new Error('No session cookie in the response');
  return raw.split(';')[0]!;
}

async function failTimes(email: string, times: number): Promise<void> {
  for (let i = 0; i < times; i++) {
    const res = await signIn(email, 'wrong-password-123');
    expect(res.status).toBe(401);
  }
}

beforeEach(async () => {
  await resetDb();
});

describe('sign-in (PRT-01)', () => {
  it('PRT-01 valid credentials return 200 and set the session cookie', async () => {
    const { user } = await createUserWithPassword({ role: 'ADMIN' });
    const res = await signIn(user.email, TEST_PASSWORD);
    expect(res.status).toBe(200);
    expect(sessionCookieFrom(res)).toContain(SESSION_COOKIE);
    expect(await db.session.count({ where: { userId: user.id } })).toBe(1);
  });

  it('PRT-01 a wrong password and an unknown email give the same generic 401', async () => {
    const { user } = await createUserWithPassword();
    const wrongPassword = await signIn(user.email, 'not-the-password');
    const unknownEmail = await signIn('nobody@kit.example', 'not-the-password');
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    const a = await wrongPassword.json();
    const b = await unknownEmail.json();
    expect(a).toEqual(b);
    expect(a).toEqual({
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Invalid email or password',
        details: { reason: 'INVALID_EMAIL_OR_PASSWORD' },
      },
    });
  });

  it('PRT-01 the 6th failed try within 15 minutes returns 429, even with the right password', async () => {
    const { user } = await createUserWithPassword();
    await failTimes(user.email, 5);

    const blocked = await signIn(user.email, TEST_PASSWORD);
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error.code).toBe('RATE_LIMITED');
    expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
  });

  it('PRT-01 attempts 1 to 5 are still answered with 401, not 429', async () => {
    const { user } = await createUserWithPassword();
    await failTimes(user.email, 5);
    const row = await db.loginThrottle.findUniqueOrThrow({ where: { key: user.email } });
    expect(row.failedCount).toBe(5);
  });

  it('PRT-01 a blocked attempt does not extend the window', async () => {
    const { user } = await createUserWithPassword();
    await failTimes(user.email, 5);
    const before = await db.loginThrottle.findUniqueOrThrow({ where: { key: user.email } });
    await signIn(user.email, TEST_PASSWORD);
    await signIn(user.email, 'still-wrong');
    const after = await db.loginThrottle.findUniqueOrThrow({ where: { key: user.email } });
    expect(after.failedCount).toBe(5);
    expect(after.windowStart.getTime()).toBe(before.windowStart.getTime());
  });

  it('PRT-01 a successful sign-in clears the failed-attempt counter', async () => {
    const { user } = await createUserWithPassword();
    await failTimes(user.email, 3);
    const ok = await signIn(user.email, TEST_PASSWORD);
    expect(ok.status).toBe(200);
    expect(await db.loginThrottle.count({ where: { key: user.email } })).toBe(0);
  });

  it('PRT-01 after 15 minutes the window resets and the user can sign in again', async () => {
    const { user } = await createUserWithPassword();
    await failTimes(user.email, 5);
    await db.loginThrottle.update({
      where: { key: user.email },
      data: { windowStart: new Date(Date.now() - 16 * 60 * 1000) },
    });

    const ok = await signIn(user.email, TEST_PASSWORD);
    expect(ok.status).toBe(200);
  });

  it('PRT-01 an expired window starts counting again from 1', async () => {
    const { user } = await createUserWithPassword();
    await failTimes(user.email, 5);
    await db.loginThrottle.update({
      where: { key: user.email },
      data: { windowStart: new Date(Date.now() - 16 * 60 * 1000) },
    });

    expect((await signIn(user.email, 'wrong-again-123')).status).toBe(401);
    const row = await db.loginThrottle.findUniqueOrThrow({ where: { key: user.email } });
    expect(row.failedCount).toBe(1);
  });

  it('PRT-01 the lockout is per email and ignores letter case', async () => {
    const { user } = await createUserWithPassword({ email: 'case.test@kit.example' });
    const other = await createUserWithPassword();
    await failTimes('Case.Test@KIT.example', 5);

    expect(throttleKey('Case.Test@KIT.example')).toBe(user.email);
    expect((await signIn(user.email, TEST_PASSWORD)).status).toBe(429);
    expect((await signIn(other.user.email, TEST_PASSWORD)).status).toBe(200);
  });

  it('PRT-01 counts failures for unknown emails too, so existence is not revealed', async () => {
    await failTimes('ghost@kit.example', 5);
    const res = await signIn('ghost@kit.example', 'whatever-123');
    expect(res.status).toBe(429);
  });

  it('PRT-01 an inactive user cannot sign in and gets the generic 401', async () => {
    const { user } = await createUserWithPassword({ isActive: false });
    const res = await signIn(user.email, TEST_PASSWORD);
    expect(res.status).toBe(401);
    expect((await res.json()).error.message).toBe('Invalid email or password');
    expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
  });

  it('PRT-01 a malformed request is a 400 and is not counted as a failed attempt', async () => {
    const res = await authPost('sign-in/email', { email: 'not-an-email', password: 'x' });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('VALIDATION');
    expect(await db.loginThrottle.count()).toBe(0);
  });
});

describe('passwords (NFR-06)', () => {
  it('NFR-06 the stored password is a hash, not the plaintext', async () => {
    const { user } = await createUserWithPassword();
    const account = await db.account.findFirstOrThrow({ where: { userId: user.id } });
    expect(account.password).toBeTruthy();
    expect(account.password).not.toBe(TEST_PASSWORD);
    expect(account.password).not.toContain(TEST_PASSWORD);
  });

  it('NFR-06 the session cookie is HttpOnly and SameSite=Lax', async () => {
    const { user } = await createUserWithPassword();
    const res = await signIn(user.email, TEST_PASSWORD);
    const raw = res.headers.getSetCookie().find((c) => c.includes(SESSION_COOKIE))!;
    expect(raw).toMatch(/HttpOnly/i);
    expect(raw).toMatch(/SameSite=Lax/i);
  });
});

describe('sign-out (PRT-02)', () => {
  it('PRT-02 sign-out deletes the session row', async () => {
    const { user } = await createUserWithPassword();
    const cookie = sessionCookieFrom(await signIn(user.email, TEST_PASSWORD));
    expect(await db.session.count({ where: { userId: user.id } })).toBe(1);

    const res = await authPost('sign-out', {}, cookie);
    expect(res.status).toBe(200);
    expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
  });

  it('PRT-02 the old cookie no longer identifies anyone after sign-out', async () => {
    const { user } = await createUserWithPassword();
    const cookie = sessionCookieFrom(await signIn(user.email, TEST_PASSWORD));
    await authPost('sign-out', {}, cookie);

    const { GET } = await import('@/app/api/auth/[...all]/route');
    const res = await GET(new Request(`${ORIGIN}/api/auth/get-session`, { headers: { cookie } }));
    expect(await res.json()).toBeNull();
  });
});
