import type { User } from '@/generated/prisma/client';
import type { Role } from '@/generated/prisma/enums';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { createUser } from './factories';

// Integration-test helpers for anything that needs a real password (sign-in, sign-out).
// Import in *.int.test.ts only: it writes to the test database.

export const TEST_PASSWORD = 'Test1234!';

/**
 * A user with a working credential account. The password is hashed by Better Auth itself, so the
 * hash is exactly what sign-in checks against.
 */
export async function createUserWithPassword(
  overrides: Partial<{
    role: Role;
    email: string;
    password: string;
    isActive: boolean;
    mustChangePassword: boolean;
  }> = {},
): Promise<{ user: User; password: string }> {
  const password = overrides.password ?? TEST_PASSWORD;
  const user = await createUser({
    role: overrides.role,
    email: overrides.email,
    isActive: overrides.isActive,
    mustChangePassword: overrides.mustChangePassword,
  });
  const { password: passwordHelpers } = await auth.$context;
  await db.account.create({
    data: {
      userId: user.id,
      accountId: user.id,
      providerId: 'credential',
      password: await passwordHelpers.hash(password),
    },
  });
  return { user, password };
}

/**
 * Signs in through the real /api/auth route and returns the session cookie as a "name=value"
 * string, ready to put in a `cookie` header or a Request.
 */
export async function signInCookie(
  email: string,
  password: string = TEST_PASSWORD,
): Promise<string> {
  const { POST } = await import('@/app/api/auth/[...all]/route');
  const origin = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
  const res = await POST(
    new Request(`${origin}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ email, password }),
    }),
  );
  if (res.status !== 200) throw new Error(`Sign-in failed with status ${res.status}`);
  const raw = res.headers.getSetCookie().find((c) => c.includes('session_token'));
  if (!raw) throw new Error('No session cookie in the sign-in response');
  return raw.split(';')[0]!;
}

/** A Request as a browser would send it: cookie header only. */
export function requestWithCookie(cookie?: string, path = '/api/v1/test'): Request {
  const origin = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
  return new Request(`${origin}${path}`, { headers: cookie ? { cookie } : {} });
}
