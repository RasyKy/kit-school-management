import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { ABSOLUTE_SESSION_MS, requirePermission, requireSession } from '@/lib/rbac';
import { createUserWithPassword, requestWithCookie, signInCookie } from '../../tests/auth-helpers';
import { resetDb } from '../../tests/factories';

beforeEach(async () => {
  await resetDb();
  delete process.env.TEACHER_CAN_VIEW_FEEDBACK;
});

describe('requireSession with a real session (NFR-03)', () => {
  it('NFR-03 returns 401 without a cookie', async () => {
    await expect(requireSession(requestWithCookie())).rejects.toMatchObject({ status: 401 });
  });

  it('NFR-03 returns the AppSession for a signed-in user', async () => {
    const { user } = await createUserWithPassword({ role: 'TEACHER' });
    const cookie = await signInCookie(user.email);
    const session = await requireSession(requestWithCookie(cookie));
    expect(session).toMatchObject({ userId: user.id, role: 'TEACHER', mustChangePassword: false });
    expect(session.permissions).toContain('announcements.post_section');
  });

  it('NFR-03 a session older than 7 days is refused and its row deleted', async () => {
    const { user } = await createUserWithPassword();
    const cookie = await signInCookie(user.email);
    await db.session.updateMany({
      where: { userId: user.id },
      data: { createdAt: new Date(Date.now() - ABSOLUTE_SESSION_MS - 60_000) },
    });

    await expect(requireSession(requestWithCookie(cookie))).rejects.toMatchObject({ status: 401 });
    expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
  });

  it('NFR-03 a session just under 7 days old still works', async () => {
    const { user } = await createUserWithPassword();
    const cookie = await signInCookie(user.email);
    await db.session.updateMany({
      where: { userId: user.id },
      data: { createdAt: new Date(Date.now() - ABSOLUTE_SESSION_MS + 60 * 60 * 1000) },
    });
    await expect(requireSession(requestWithCookie(cookie))).resolves.toMatchObject({
      userId: user.id,
    });
  });

  it('NFR-03 a user deactivated after signing in is refused on the next request', async () => {
    const { user } = await createUserWithPassword();
    const cookie = await signInCookie(user.email);
    await db.user.update({ where: { id: user.id }, data: { isActive: false } });
    await expect(requireSession(requestWithCookie(cookie))).rejects.toMatchObject({ status: 401 });
  });

  it('NFR-03 an expired idle session (8 h) is refused', async () => {
    const { user } = await createUserWithPassword();
    const cookie = await signInCookie(user.email);
    await db.session.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await expect(requireSession(requestWithCookie(cookie))).rejects.toMatchObject({ status: 401 });
  });
});

describe('requirePermission with a real session (NFR-03)', () => {
  it('NFR-03 401 without a session, 403 for a student on users.manage, ok for an admin', async () => {
    const student = await createUserWithPassword({ role: 'STUDENT' });
    const admin = await createUserWithPassword({ role: 'ADMIN' });

    await expect(requirePermission(requestWithCookie(), 'users.manage')).rejects.toMatchObject({
      status: 401,
    });
    const studentCookie = await signInCookie(student.user.email);
    await expect(
      requirePermission(requestWithCookie(studentCookie), 'users.manage'),
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
    const adminCookie = await signInCookie(admin.user.email);
    await expect(
      requirePermission(requestWithCookie(adminCookie), 'users.manage'),
    ).resolves.toMatchObject({ role: 'ADMIN' });
  });

  it('NFR-03 TEACHER_CAN_VIEW_FEEDBACK=true lets a teacher through feedback.view_own', async () => {
    const { user } = await createUserWithPassword({ role: 'TEACHER' });
    const cookie = await signInCookie(user.email);
    process.env.TEACHER_CAN_VIEW_FEEDBACK = 'true';
    await expect(
      requirePermission(requestWithCookie(cookie), 'feedback.view_own'),
    ).resolves.toMatchObject({ role: 'TEACHER' });
  });

  it('NFR-03 TEACHER_CAN_VIEW_FEEDBACK=false returns 403 for the same teacher and session', async () => {
    const { user } = await createUserWithPassword({ role: 'TEACHER' });
    const cookie = await signInCookie(user.email);
    process.env.TEACHER_CAN_VIEW_FEEDBACK = 'false';
    await expect(
      requirePermission(requestWithCookie(cookie), 'feedback.view_own'),
    ).rejects.toMatchObject({ status: 403 });
  });
});
