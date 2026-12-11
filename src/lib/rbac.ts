import type { Role } from '@/generated/prisma/enums';
import { auth } from '@/lib/auth';
import { ApiError } from '@/lib/api/errors';
import { db } from '@/lib/db';

// The only place role names appear. Code everywhere else asks `can()` or `requirePermission()`.
// Source: docs/auth.md section 3 (frozen). Add a permission here only through a lead-approved PR.

export const PERMISSIONS = [
  'announcements.read',
  'announcements.post_section',
  'announcements.post_all',
  'timetable.view_own',
  'timetable.view_rooms',
  'timetable.view_all',
  'schedule.manage',
  'feedback.submit',
  'feedback.view_own',
  'feedback.manage',
  'feedback.view',
  'users.manage',
  'audit.view',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

// Read at call time (not at import time) so tests can flip it; a restart is the only deploy step.
function teacherCanViewFeedback(): boolean {
  return process.env.TEACHER_CAN_VIEW_FEEDBACK !== 'false'; // default true
}

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  STUDENT: ['announcements.read', 'timetable.view_own', 'feedback.submit'],
  get TEACHER(): readonly Permission[] {
    return [
      'announcements.read',
      'announcements.post_section',
      'timetable.view_own',
      'timetable.view_rooms',
      ...(teacherCanViewFeedback() ? (['feedback.view_own'] as const) : []),
    ];
  },
  ADMIN: [
    'announcements.read',
    'announcements.post_section',
    'announcements.post_all',
    'timetable.view_own',
    'timetable.view_rooms',
    'timetable.view_all',
    'schedule.manage',
    'feedback.manage',
    'feedback.view',
    'users.manage',
    'audit.view',
  ],
};

export function can(role: Role, p: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(p);
}

export type AppSession = {
  userId: string;
  role: Role;
  permissions: readonly Permission[];
  mustChangePassword: boolean;
};

export const ABSOLUTE_SESSION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days, whatever the activity

function isRole(value: unknown): value is Role {
  return typeof value === 'string' && Object.hasOwn(ROLE_PERMISSIONS, value);
}

/** Returns the signed-in user's session, or throws 401. */
export async function requireSession(req: Request): Promise<AppSession> {
  const result = await auth.api.getSession({ headers: req.headers });
  if (!result) {
    throw new ApiError('UNAUTHENTICATED', 'Sign in required.');
  }

  const { user, session } = result;

  // Absolute timeout (docs/auth.md section 1): the 8 h idle timeout slides, this one does not.
  // An old session is deleted so the cookie stops working everywhere.
  if (Date.now() - new Date(session.createdAt).getTime() > ABSOLUTE_SESSION_MS) {
    await db.session.deleteMany({ where: { id: session.id } });
    throw new ApiError('UNAUTHENTICATED', 'Sign in required.');
  }

  // A deactivated user loses access at once, even with a session that was already open.
  if (user.isActive === false || !isRole(user.role)) {
    throw new ApiError('UNAUTHENTICATED', 'Sign in required.');
  }
  return {
    userId: user.id,
    role: user.role,
    permissions: ROLE_PERMISSIONS[user.role],
    mustChangePassword: user.mustChangePassword === true,
  };
}

/** 401 without a session, 403 when the user holds none of the listed permissions. */
export async function requirePermission(req: Request, ...anyOf: Permission[]): Promise<AppSession> {
  const session = await requireSession(req);
  if (!anyOf.some((p) => session.permissions.includes(p))) {
    throw new ApiError('FORBIDDEN', 'You do not have permission to do this.');
  }
  return session;
}
