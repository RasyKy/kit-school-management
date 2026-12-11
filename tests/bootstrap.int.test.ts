import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bootstrap } from '../scripts/bootstrap';
import { db } from '@/lib/db';
import { requireSession } from '@/lib/rbac';
import { requestWithCookie, signInCookie } from './auth-helpers';
import { createUser, resetDb } from './factories';

// A-11, NFR-12: what a freshly deployed container does about its first administrator.
const noDemo = () => vi.fn(async () => undefined);

beforeEach(async () => {
  await resetDb();
});

describe('bootstrap on an empty database (NFR-12)', () => {
  it('NFR-12 creates the first admin from FIRST_ADMIN_EMAIL with a one-time temporary password', async () => {
    const loadDemo = noDemo();
    const result = await bootstrap(db, { FIRST_ADMIN_EMAIL: '  Admin@School.Example ' }, loadDemo);

    expect(result).toMatchObject({ action: 'created-admin', email: 'admin@school.example' });
    if (result.action !== 'created-admin') throw new Error('unreachable');
    expect(result.temporaryPassword).toMatch(/^[a-km-zA-HJ-NP-Z2-9]{12}$/);
    expect(loadDemo).not.toHaveBeenCalled();

    const admin = await db.user.findUniqueOrThrow({ where: { email: 'admin@school.example' } });
    expect(admin).toMatchObject({
      name: 'Administrator',
      role: 'ADMIN',
      isActive: true,
      mustChangePassword: true,
    });
    const account = await db.account.findFirstOrThrow({ where: { userId: admin.id } });
    expect(account.password).not.toContain(result.temporaryPassword);
  });

  it('NFR-12 the first admin signs in with that password and must change it before anything else', async () => {
    const result = await bootstrap(db, { FIRST_ADMIN_EMAIL: 'first@school.example' }, noDemo());
    if (result.action !== 'created-admin') throw new Error('expected an admin');

    const cookie = await signInCookie('first@school.example', result.temporaryPassword);
    await expect(requireSession(requestWithCookie(cookie))).rejects.toMatchObject({
      status: 403,
      details: { reason: 'PASSWORD_CHANGE_REQUIRED' },
    });
    await expect(
      requireSession(requestWithCookie(cookie), { allowPasswordChangePending: true }),
    ).resolves.toMatchObject({ role: 'ADMIN' });
  });

  it('NFR-12 uses FIRST_ADMIN_NAME when given', async () => {
    await bootstrap(
      db,
      { FIRST_ADMIN_EMAIL: 'named@school.example', FIRST_ADMIN_NAME: ' Sok Dara ' },
      noDemo(),
    );
    expect(
      (await db.user.findUniqueOrThrow({ where: { email: 'named@school.example' } })).name,
    ).toBe('Sok Dara');
  });

  it('NFR-12 SEED_DEMO=true loads the demo data instead, and does not also create an admin', async () => {
    const loadDemo = noDemo();
    const result = await bootstrap(
      db,
      { SEED_DEMO: 'true', FIRST_ADMIN_EMAIL: 'x@school.example' },
      loadDemo,
    );
    expect(result).toEqual({ action: 'seeded-demo' });
    expect(loadDemo).toHaveBeenCalledTimes(1);
    expect(await db.user.count()).toBe(0); // the fake demo loader created nothing, and bootstrap added nothing
  });

  it('NFR-12 SEED_DEMO must be exactly "true" (anything else is off)', async () => {
    const loadDemo = noDemo();
    for (const value of ['false', 'TRUE', '1', 'yes', '']) {
      await bootstrap(db, { SEED_DEMO: value }, loadDemo);
    }
    expect(loadDemo).not.toHaveBeenCalled();
  });

  it('NFR-12 with nothing configured the database stays empty and says so', async () => {
    expect(await bootstrap(db, {}, noDemo())).toEqual({
      action: 'none',
      reason: 'nothing-configured',
    });
    expect(await bootstrap(db, { FIRST_ADMIN_EMAIL: '   ' }, noDemo())).toEqual({
      action: 'none',
      reason: 'nothing-configured',
    });
    expect(await db.user.count()).toBe(0);
  });

  it('NFR-12 a malformed FIRST_ADMIN_EMAIL stops the start-up with a clear message and creates nothing', async () => {
    await expect(bootstrap(db, { FIRST_ADMIN_EMAIL: 'not-an-email' }, noDemo())).rejects.toThrow(
      'FIRST_ADMIN_EMAIL "not-an-email" is not a valid email address.',
    );
    expect(await db.user.count()).toBe(0);
  });
});

describe('bootstrap on a database that already has users (NFR-12)', () => {
  it('NFR-12 does nothing: no admin is added, no demo data is loaded, nothing is overwritten', async () => {
    const existing = await createUser({
      role: 'TEACHER',
      email: 'keep@school.example',
      name: 'Keep Me',
    });
    const loadDemo = noDemo();

    for (const env of [
      { SEED_DEMO: 'true' },
      { FIRST_ADMIN_EMAIL: 'intruder@school.example' },
      { SEED_DEMO: 'true', FIRST_ADMIN_EMAIL: 'x@school.example' },
    ]) {
      expect(await bootstrap(db, env, loadDemo)).toEqual({ action: 'none', reason: 'has-users' });
    }
    expect(loadDemo).not.toHaveBeenCalled();
    expect(await db.user.count()).toBe(1);
    expect(await db.user.findUniqueOrThrow({ where: { id: existing.id } })).toMatchObject({
      name: 'Keep Me',
      role: 'TEACHER',
    });
  });

  it('NFR-12 running it twice is safe: the second start creates nothing new', async () => {
    const first = await bootstrap(db, { FIRST_ADMIN_EMAIL: 'once@school.example' }, noDemo());
    expect(first.action).toBe('created-admin');
    const second = await bootstrap(db, { FIRST_ADMIN_EMAIL: 'once@school.example' }, noDemo());
    expect(second).toEqual({ action: 'none', reason: 'has-users' });
    expect(await db.user.count()).toBe(1);
  });

  it('NFR-12 even a deactivated lone user counts, so a restart never adds a second admin behind it', async () => {
    await createUser({ role: 'ADMIN', email: 'old@school.example', isActive: false });
    expect(await bootstrap(db, { FIRST_ADMIN_EMAIL: 'new@school.example' }, noDemo())).toEqual({
      action: 'none',
      reason: 'has-users',
    });
  });
});
