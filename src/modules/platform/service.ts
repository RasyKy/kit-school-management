import { APIError } from 'better-auth/api';
import type { components } from '@/lib/api/schema';
import { ApiError } from '@/lib/api/errors';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import type { AppSession } from '@/lib/rbac';
import { messages } from './messages';
import type { ChangePasswordInput } from './schemas';

// Business logic of the platform module (owner A). Takes plain inputs, returns plain data.
// Route handlers stay thin and call into here.

type Me = components['schemas']['Me'];

/** The current user's profile (GET /me, PRT-03). `permissions` lets the UI hide menus; the server still checks. */
export async function getMe(session: AppSession): Promise<Me> {
  const user = await db.user.findUniqueOrThrow({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      studentCode: true,
      mustChangePassword: true,
      cohortMembership: { select: { cohort: { select: { id: true, name: true } } } },
    },
  });
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    permissions: [...session.permissions],
    studentCode: user.studentCode,
    mustChangePassword: user.mustChangePassword,
    cohort: user.cohortMembership?.cohort ?? null,
  };
}

/**
 * POST /me/password (PRT-03): check the current password, set the new one, sign out every other
 * device and clear `mustChangePassword`. Better Auth issues a fresh session for this device, so
 * the Set-Cookie headers it returns must reach the browser; they are handed back to the route.
 */
export async function changeOwnPassword(
  headers: Headers,
  session: AppSession,
  input: ChangePasswordInput,
): Promise<Headers> {
  let cookies: Headers;
  try {
    const result = await auth.api.changePassword({
      headers,
      body: {
        currentPassword: input.currentPassword,
        newPassword: input.newPassword,
        revokeOtherSessions: true,
      },
      returnHeaders: true,
    });
    cookies = result.headers;
  } catch (err) {
    // Better Auth answers a wrong current password with INVALID_PASSWORD (400).
    if (err instanceof APIError && err.statusCode === 400) {
      const message = messages.changePassword.currentWrong;
      throw new ApiError('VALIDATION', message, {
        fieldErrors: { currentPassword: [message] },
        formErrors: [],
      });
    }
    throw err;
  }
  await db.user.update({ where: { id: session.userId }, data: { mustChangePassword: false } });
  return cookies;
}
