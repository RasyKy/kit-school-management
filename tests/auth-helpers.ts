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
