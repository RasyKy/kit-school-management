import { Role } from '@/generated/prisma/enums';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';

// One definition of "is this a usable session?", shared by the API guard (requireSession), the
// proxy and the login page, so they can never disagree (a disagreement is a redirect loop).

export const ABSOLUTE_SESSION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days, whatever the activity

export type ValidSession = {
  userId: string;
  role: Role;
  mustChangePassword: boolean;
};

function isRole(value: unknown): value is Role {
  return typeof value === 'string' && Object.hasOwn(Role, value);
}

/**
 * The signed-in user for these request headers, or null when there is no usable session:
 * no cookie, expired (8 h idle, handled by Better Auth), older than 7 days (deleted here),
 * or the user is deactivated.
 */
export async function getValidSession(headers: Headers): Promise<ValidSession | null> {
  const result = await auth.api.getSession({ headers });
  if (!result) return null;
  const { user, session } = result;

  // Absolute timeout (docs/auth.md section 1): the 8 h idle timeout slides, this one does not.
  // An old session is deleted so the cookie stops working everywhere.
  if (Date.now() - new Date(session.createdAt).getTime() > ABSOLUTE_SESSION_MS) {
    await db.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  // A deactivated user loses access at once, even with a session that was already open.
  if (user.isActive === false || !isRole(user.role)) return null;

  return {
    userId: user.id,
    role: user.role,
    mustChangePassword: user.mustChangePassword === true,
  };
}
