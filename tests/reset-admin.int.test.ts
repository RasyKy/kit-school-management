import { beforeEach, describe, expect, it } from 'vitest';
import { resetAdmin } from '../scripts/reset-admin';
import { db } from '@/lib/db';
import { requireSession } from '@/lib/rbac';
import {
  createUserWithPassword,
  requestWithCookie,
  signInCookie,
  TEST_PASSWORD,
} from './auth-helpers';
import { resetDb } from './factories';

// A-11, NFR-12: getting back in when the only administrator's password is lost.
beforeEach(async () => {
  await resetDb();
});

describe('reset-admin rescue command (NFR-12)', () => {
  it('NFR-12 gives an admin a new one-time password, forces a change, and the old password stops working', async () => {
    const { user } = await createUserWithPassword({ role: 'ADMIN', email: 'lost@school.example' });
    const result = await resetAdmin(db, ' Lost@School.Example ');

    expect(result.email).toBe('lost@school.example');
    expect(result.temporaryPassword).toMatch(/^[a-km-zA-HJ-NP-Z2-9]{12}$/);
    await expect(signInCookie(user.email, TEST_PASSWORD)).rejects.toThrow(/401/);
    const cookie = await signInCookie(user.email, result.temporaryPassword);
    await expect(requireSession(requestWithCookie(cookie))).rejects.toMatchObject({
      status: 403,
      details: { reason: 'PASSWORD_CHANGE_REQUIRED' },
    });
  });

  it('NFR-12 reactivates a deactivated admin, signs them out everywhere and clears a sign-in lockout', async () => {
    const { user } = await createUserWithPassword({
      role: 'ADMIN',
      email: 'locked@school.example',
    });
    const oldCookie = await signInCookie(user.email);
    await db.user.update({ where: { id: user.id }, data: { isActive: false } });
    await db.loginThrottle.create({
      data: { key: user.email, failedCount: 5, windowStart: new Date() },
    });

    const result = await resetAdmin(db, user.email);

    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).isActive).toBe(true);
    expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
    await expect(requireSession(requestWithCookie(oldCookie))).rejects.toMatchObject({
      status: 401,
    });
    expect(await db.loginThrottle.count({ where: { key: user.email } })).toBe(0);
    await expect(signInCookie(user.email, result.temporaryPassword)).resolves.toContain(
      'session_token',
    );
  });

  it('NFR-12 an admin without a password account gets one', async () => {
    const admin = await db.user.create({
      data: {
        name: 'No Account',
        email: 'bare@school.example',
        role: 'ADMIN',
        emailVerified: true,
      },
    });
    const result = await resetAdmin(db, admin.email);
    await expect(signInCookie(admin.email, result.temporaryPassword)).resolves.toContain(
      'session_token',
    );
  });

  it('NFR-12 refuses an unknown email and anyone who is not an admin, and changes nothing', async () => {
    const { user } = await createUserWithPassword({
      role: 'TEACHER',
      email: 'teacher@school.example',
    });

    await expect(resetAdmin(db, 'nobody@school.example')).rejects.toThrow(
      'No user has the email nobody@school.example.',
    );
    await expect(resetAdmin(db, user.email)).rejects.toThrow('is not an administrator');
    // The teacher is untouched: same password still works, still a teacher, no forced change.
    await expect(signInCookie(user.email, TEST_PASSWORD)).resolves.toContain('session_token');
    expect(await db.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({
      role: 'TEACHER',
      mustChangePassword: false,
    });
  });

  it('NFR-12 only touches the named admin: another admin keeps their password and sessions', async () => {
    const target = await createUserWithPassword({ role: 'ADMIN', email: 'target@school.example' });
    const other = await createUserWithPassword({ role: 'ADMIN', email: 'other@school.example' });
    const otherCookie = await signInCookie(other.user.email);

    await resetAdmin(db, target.user.email);

    await expect(requireSession(requestWithCookie(otherCookie))).resolves.toMatchObject({
      userId: other.user.id,
    });
    await expect(signInCookie(other.user.email, TEST_PASSWORD)).resolves.toContain('session_token');
  });
});
