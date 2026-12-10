import type { Role } from '@/generated/prisma/enums';
import { auth } from '@/lib/auth';
import { ApiError } from '@/lib/api/errors';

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

function isRole(value: unknown): value is Role {
  return typeof value === 'string' && Object.hasOwn(ROLE_PERMISSIONS, value);
}

/** Returns the signed-in user's session, or throws 401. */
export async function requireSession(req: Request): Promise<AppSession> {
  const result = await auth.api.getSession({ headers: req.headers });
  if (!result) {
    throw new ApiError('UNAUTHENTICATED', 'Sign in required.');
  }

  // TODO(A-02): absolute 7-day timeout (delete the session and return 401 when
  // now - session.createdAt > 7 days) and the isActive check (docs/auth.md section 1).

  const { user } = result;
  if (!isRole(user.role)) {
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
