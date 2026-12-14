import { beforeAll, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { requireSession } from '@/lib/rbac';
import { seedCore } from '../prisma/seed/core';
import { wipeAllTables } from '../prisma/seed/wipe';
import { requestWithCookie, signInCookie } from './auth-helpers';

// Runs the real core seed against the test database (demo size) and checks docs/seed-plan.md.
beforeAll(async () => {
  await wipeAllTables(db);
  await seedCore(db);
});

describe('core seed: demo accounts (NFR-01)', () => {
  const byEmail = (email: string) => db.user.findUniqueOrThrow({ where: { email } });

  it('NFR-01 creates the five demo accounts with the roles and flags in the seed plan', async () => {
    expect(await byEmail('admin@kit.example')).toMatchObject({
      role: 'ADMIN',
      mustChangePassword: false,
      isActive: true,
    });
    expect(await byEmail('teacher@kit.example')).toMatchObject({
      role: 'TEACHER',
      mustChangePassword: false,
      isActive: true,
    });
    expect(await byEmail('student@kit.example')).toMatchObject({
      role: 'STUDENT',
      mustChangePassword: false,
      isActive: true,
      studentCode: 'KIT26001',
    });
    expect(await byEmail('newuser@kit.example')).toMatchObject({
      role: 'STUDENT',
      mustChangePassword: true,
    });
    expect(await byEmail('inactive@kit.example')).toMatchObject({
      role: 'TEACHER',
      isActive: false,
    });
  });

  it('NFR-01 admin, teacher and student sign in with the demo password and get their role', async () => {
    for (const [email, role] of [
      ['admin@kit.example', 'ADMIN'],
      ['teacher@kit.example', 'TEACHER'],
      ['student@kit.example', 'STUDENT'],
    ] as const) {
      const cookie = await signInCookie(email, 'Demo1234!');
      expect(await requireSession(requestWithCookie(cookie))).toMatchObject({
        role,
        mustChangePassword: false,
      });
    }
  });

  it('NFR-01 newuser signs in with the temporary password and must change it (PRT-03)', async () => {
    const cookie = await signInCookie('newuser@kit.example', 'Temp1234!');
    const req = requestWithCookie(cookie);
    expect(await requireSession(req, { allowPasswordChangePending: true })).toMatchObject({
      role: 'STUDENT',
      mustChangePassword: true,
    });
    // Everything except /me and /me/password is blocked until the password is changed.
    await expect(requireSession(req)).rejects.toMatchObject({
      status: 403,
      details: { reason: 'PASSWORD_CHANGE_REQUIRED' },
    });
  });

  it('NFR-01 inactive@kit.example cannot sign in', async () => {
    await expect(signInCookie('inactive@kit.example', 'Demo1234!')).rejects.toThrow(/401/);
  });

  it('NFR-01 the demo student is in SE Batch 12', async () => {
    const member = await db.cohortMember.findFirstOrThrow({
      where: { user: { email: 'student@kit.example' } },
      include: { cohort: true },
    });
    expect(member.cohort.name).toBe('SE Batch 12');
  });
});

describe('core seed: dataset (NFR-01)', () => {
  it('NFR-01 creates the demo counts: 120 students, 12 teachers, 2 admins', async () => {
    expect(await db.user.count({ where: { role: 'STUDENT' } })).toBe(120);
    expect(await db.user.count({ where: { role: 'TEACHER' } })).toBe(12);
    expect(await db.user.count({ where: { role: 'ADMIN' } })).toBe(2);
  });

  it('NFR-01 creates two terms and exactly one is current', async () => {
    const terms = await db.term.findMany({ orderBy: { startDate: 'asc' } });
    expect(terms.map((t) => t.name)).toEqual(['2025-26 Semester 2', '2026-27 Semester 1']);
    expect(terms.filter((t) => t.isCurrent).map((t) => t.name)).toEqual(['2026-27 Semester 1']);
    expect(terms[0]!.startDate.toISOString().slice(0, 10)).toBe('2026-03-02');
    expect(terms[1]!.endDate.toISOString().slice(0, 10)).toBe('2027-03-12');
  });

  it('NFR-01 creates 8 batches (SE and TM, Batch 12 to 15) with 15 students each', async () => {
    const cohorts = await db.cohort.findMany({
      include: { _count: { select: { members: true } } },
    });
    expect(cohorts).toHaveLength(8);
    expect(cohorts.map((c) => c.name).sort()).toEqual([
      'SE Batch 12',
      'SE Batch 13',
      'SE Batch 14',
      'SE Batch 15',
      'TM Batch 12',
      'TM Batch 13',
      'TM Batch 14',
      'TM Batch 15',
    ]);
    for (const c of cohorts) expect(c._count.members).toBe(15);
  });

  it('NFR-01 uses only @kit.example emails and KIT26xxx student codes, all unique', async () => {
    const users = await db.user.findMany({
      select: { email: true, studentCode: true, role: true },
    });
    expect(users.every((u) => u.email.endsWith('@kit.example'))).toBe(true);
    expect(new Set(users.map((u) => u.email)).size).toBe(users.length);
    const codes = users.filter((u) => u.role === 'STUDENT').map((u) => u.studentCode);
    expect(codes.every((c) => /^KIT26\d{3}$/.test(c ?? ''))).toBe(true);
    expect(new Set(codes).size).toBe(120);
    expect(users.filter((u) => u.role !== 'STUDENT').every((u) => u.studentCode === null)).toBe(
      true,
    );
  });

  it('NFR-01 gives every user a credential account whose password is hashed', async () => {
    expect(await db.account.count({ where: { providerId: 'credential' } })).toBe(134);
    const accounts = await db.account.findMany({ select: { password: true } });
    // Better Auth's format is "<salt hex>:<key hex>". Checking the shape, not for a substring of the
    // plain password: a random hash can contain "1234" by chance.
    expect(accounts.every((a) => /^[0-9a-f]{32}:[0-9a-f]{128}$/.test(a.password ?? ''))).toBe(true);
    expect(accounts.some((a) => a.password === 'Demo1234!' || a.password === 'Temp1234!')).toBe(
      false,
    );
  });

  it('NFR-01 is reproducible: wiping and seeding again gives the same people', async () => {
    const emails = async () =>
      (await db.user.findMany({ select: { email: true }, orderBy: { email: 'asc' } })).map(
        (u) => u.email,
      );
    const before = await emails();
    await wipeAllTables(db);
    await seedCore(db);
    expect(await emails()).toEqual(before);
    expect(await db.user.count()).toBe(134);
    expect(await db.term.count()).toBe(2);
    expect(await db.cohort.count()).toBe(8);
  });
});
