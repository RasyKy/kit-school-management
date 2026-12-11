import type { Role } from '@/generated/prisma/enums';
import { ApiError } from '@/lib/api/errors';
import { getValidSession } from '@/lib/session';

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

export { ABSOLUTE_SESSION_MS } from '@/lib/session';

export type RequireSessionOptions = {
  /**
   * Only GET /me and POST /me/password set this: they must work while the user still has to
   * change the password. Every other route is blocked until the password is changed (PRT-03).
   */
  allowPasswordChangePending?: boolean;
};

/** Returns the signed-in user's session, or throws 401 (no usable session) or 403 (password change pending). */
export async function requireSession(
  req: Request,
  options: RequireSessionOptions = {},
): Promise<AppSession> {
  const valid = await getValidSession(req.headers);
  if (!valid) {
    throw new ApiError('UNAUTHENTICATED', 'Sign in required.');
  }
  if (valid.mustChangePassword && !options.allowPasswordChangePending) {
    throw new ApiError('FORBIDDEN', 'Change your password to continue.', {
      reason: 'PASSWORD_CHANGE_REQUIRED',
    });
  }
  return {
    userId: valid.userId,
    role: valid.role,
    permissions: ROLE_PERMISSIONS[valid.role],
    mustChangePassword: valid.mustChangePassword,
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
