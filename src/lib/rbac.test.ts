import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Role } from '@/generated/prisma/enums';

const getSession = vi.hoisted(() => vi.fn());
const deleteSessions = vi.hoisted(() => vi.fn());
vi.mock('@/lib/auth', () => ({ auth: { api: { getSession } } }));
vi.mock('@/lib/db', () => ({ db: { session: { deleteMany: deleteSessions } } }));

import { ApiError } from '@/lib/api/errors';
import {
  ABSOLUTE_SESSION_MS,
  PERMISSIONS,
  can,
  requirePermission,
  requireSession,
  type Permission,
} from '@/lib/rbac';

// Independent copy of the table in docs/auth.md section 3. If rbac.ts drifts, this fails.
const EXPECTED: Record<Role, Permission[]> = {
  STUDENT: ['announcements.read', 'timetable.view_own', 'feedback.submit'],
  TEACHER: [
    'announcements.read',
    'announcements.post_section',
    'timetable.view_own',
    'timetable.view_rooms',
    'feedback.view_own',
  ],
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
const ROLES = Object.keys(EXPECTED) as Role[];

function sessionFor(
  role: string,
  extra: Record<string, unknown> = {},
  createdAt: Date = new Date(),
) {
  return {
    session: { id: 's1', createdAt },
    user: { id: 'u1', role, isActive: true, mustChangePassword: false, ...extra },
  };
}

const req = new Request('http://localhost:3000/api/v1/anything');

beforeEach(() => {
  delete process.env.TEACHER_CAN_VIEW_FEEDBACK;
  getSession.mockReset();
  deleteSessions.mockReset();
});
afterEach(() => {
  delete process.env.TEACHER_CAN_VIEW_FEEDBACK;
});

describe('can()', () => {
  for (const role of ROLES) {
    for (const permission of PERMISSIONS) {
      const expected = EXPECTED[role].includes(permission);
      it(`${role} ${expected ? 'has' : 'lacks'} ${permission}`, () => {
        expect(can(role, permission)).toBe(expected);
      });
    }
  }

  it('ADMIN has neither feedback.submit nor feedback.view_own', () => {
    expect(can('ADMIN', 'feedback.submit')).toBe(false);
    expect(can('ADMIN', 'feedback.view_own')).toBe(false);
  });

  it('TEACHER_CAN_VIEW_FEEDBACK=false removes feedback.view_own from teachers only', () => {
    process.env.TEACHER_CAN_VIEW_FEEDBACK = 'false';
    expect(can('TEACHER', 'feedback.view_own')).toBe(false);
    expect(can('TEACHER', 'announcements.post_section')).toBe(true);
    process.env.TEACHER_CAN_VIEW_FEEDBACK = 'true';
    expect(can('TEACHER', 'feedback.view_own')).toBe(true);
  });
});

describe('requireSession()', () => {
  it('throws 401 UNAUTHENTICATED without a session', async () => {
    getSession.mockResolvedValue(null);
    await expect(requireSession(req)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
      status: 401,
    });
  });

  it('throws 401 when the stored role is unknown', async () => {
    getSession.mockResolvedValue(sessionFor('JANITOR'));
    await expect(requireSession(req)).rejects.toBeInstanceOf(ApiError);
  });

  it('returns an AppSession with the role permissions', async () => {
    getSession.mockResolvedValue(sessionFor('STUDENT', { mustChangePassword: true }));
    const session = await requireSession(req, { allowPasswordChangePending: true });
    expect(session).toEqual({
      userId: 'u1',
      role: 'STUDENT',
      permissions: EXPECTED.STUDENT,
      mustChangePassword: true,
    });
  });
});

describe('requireSession() session limits (NFR-03)', () => {
  const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  it('NFR-03 rejects a session older than 7 days and deletes it', async () => {
    getSession.mockResolvedValue(
      sessionFor('STUDENT', {}, new Date(Date.now() - ABSOLUTE_SESSION_MS - 1000)),
    );
    await expect(requireSession(req)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
      status: 401,
    });
    expect(deleteSessions).toHaveBeenCalledWith({ where: { id: 's1' } });
  });

  it('NFR-03 accepts a session that is just under 7 days old and keeps it', async () => {
    getSession.mockResolvedValue(sessionFor('STUDENT', {}, daysAgo(6.9)));
    await expect(requireSession(req)).resolves.toMatchObject({ userId: 'u1' });
    expect(deleteSessions).not.toHaveBeenCalled();
  });

  it('NFR-03 rejects a deactivated user even with a live session', async () => {
    getSession.mockResolvedValue(sessionFor('TEACHER', { isActive: false }));
    await expect(requireSession(req)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
      status: 401,
    });
  });
});

describe('requirePermission()', () => {
  it('returns 401 when there is no session', async () => {
    getSession.mockResolvedValue(null);
    await expect(requirePermission(req, 'users.manage')).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
      status: 401,
    });
  });

  it('returns 403 when no listed permission matches', async () => {
    getSession.mockResolvedValue(sessionFor('STUDENT'));
    await expect(requirePermission(req, 'users.manage', 'audit.view')).rejects.toMatchObject({
      code: 'FORBIDDEN',
      status: 403,
    });
  });

  it('passes when any one listed permission matches', async () => {
    getSession.mockResolvedValue(sessionFor('TEACHER'));
    const session = await requirePermission(req, 'users.manage', 'announcements.post_section');
    expect(session.role).toBe('TEACHER');
  });

  it('returns 403 for a teacher on feedback.view_own when the toggle is off', async () => {
    process.env.TEACHER_CAN_VIEW_FEEDBACK = 'false';
    getSession.mockResolvedValue(sessionFor('TEACHER'));
    await expect(requirePermission(req, 'feedback.view_own')).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe('requireSession() forced password change (PRT-03)', () => {
  it('PRT-03 returns 403 PASSWORD_CHANGE_REQUIRED while the password change is pending', async () => {
    getSession.mockResolvedValue(sessionFor('STUDENT', { mustChangePassword: true }));
    await expect(requireSession(req)).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
      details: { reason: 'PASSWORD_CHANGE_REQUIRED' },
    });
  });

  it('PRT-03 blocks requirePermission too, even for a permission the user holds', async () => {
    getSession.mockResolvedValue(sessionFor('STUDENT', { mustChangePassword: true }));
    await expect(requirePermission(req, 'timetable.view_own')).rejects.toMatchObject({
      status: 403,
      details: { reason: 'PASSWORD_CHANGE_REQUIRED' },
    });
  });

  it('PRT-03 GET /me and POST /me/password opt out, and still see mustChangePassword', async () => {
    getSession.mockResolvedValue(sessionFor('STUDENT', { mustChangePassword: true }));
    await expect(requireSession(req, { allowPasswordChangePending: true })).resolves.toMatchObject({
      userId: 'u1',
      mustChangePassword: true,
    });
  });

  it('PRT-03 401 still wins over 403 when there is no session', async () => {
    getSession.mockResolvedValue(null);
    await expect(requireSession(req, { allowPasswordChangePending: true })).rejects.toMatchObject({
      status: 401,
    });
  });
});
