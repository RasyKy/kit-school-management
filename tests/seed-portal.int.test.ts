import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { getLatestAnnouncements } from '@/modules/portal';
import { seedCore } from '../prisma/seed/core';
import { seedPortal } from '../prisma/seed/portal';
import { wipeAllTables } from '../prisma/seed/wipe';
import { createCourse, createSection, createTerm } from './factories';

// D-04 (NFR-01): the portal seed against the test database, after the core seed.
beforeEach(async () => {
  await wipeAllTables(db);
  await seedCore(db);
});

const counts = async () => {
  const rows = await db.announcement.groupBy({ by: ['audience'], _count: true });
  return Object.fromEntries(rows.map((r) => [r.audience, r._count]));
};

/** What the schedule seed (B-06) will provide: classes taught by the demo teacher. */
async function addClasses() {
  const teacher = await db.user.findUniqueOrThrow({ where: { email: 'teacher@kit.example' } });
  const term = await createTerm();
  const a = await createSection({
    teacherId: teacher.id,
    termId: term.id,
    courseId: (await createCourse()).id,
  });
  const b = await createSection({
    teacherId: teacher.id,
    termId: term.id,
    courseId: (await createCourse()).id,
  });
  return [a, b];
}

describe('portal seed (NFR-01)', () => {
  it('NFR-01 creates all 8 announcements of the seed plan once there are classes', async () => {
    await addClasses();
    await seedPortal(db);
    expect(await db.announcement.count()).toBe(8);
    expect(await counts()).toEqual({
      ALL: 2, // the pinned welcome and the expired one
      ROLE_STUDENT: 1,
      ROLE_TEACHER: 1,
      COHORT: 2,
      SECTION: 2,
    });
  });

  it('NFR-01 exactly one pinned ALL announcement and one that has expired', async () => {
    await addClasses();
    await seedPortal(db);
    const pinned = await db.announcement.findMany({ where: { pinned: true } });
    expect(pinned).toHaveLength(1);
    expect(pinned[0]).toMatchObject({ audience: 'ALL' });
    expect(await db.announcement.count({ where: { expiresAt: { lt: new Date() } } })).toBe(1);
  });

  it('NFR-01 without classes the 6 other announcements are still created', async () => {
    await seedPortal(db);
    expect(await db.announcement.count()).toBe(6);
    expect((await counts()).SECTION).toBeUndefined();
  });

  it('NFR-01 running it twice does not duplicate anything', async () => {
    await addClasses();
    await seedPortal(db);
    await seedPortal(db);
    expect(await db.announcement.count()).toBe(8);
  });

  it('NFR-01 class announcements are written by the teacher of that class', async () => {
    const [first] = await addClasses();
    await seedPortal(db);
    const rows = await db.announcement.findMany({ where: { audience: 'SECTION' } });
    for (const row of rows) {
      const section = await db.section.findUniqueOrThrow({ where: { id: row.sectionId! } });
      expect(row.authorId).toBe(section.teacherId);
    }
    expect(rows.map((r) => r.sectionId)).toContain(first!.id);
  });

  it('NFR-01 the demo student sees the welcome, student and own batch posts but not the expired one', async () => {
    await addClasses();
    await seedPortal(db);
    const student = await db.user.findUniqueOrThrow({ where: { email: 'student@kit.example' } });
    const titles = (await getLatestAnnouncements(student.id, 20)).map((a) => a.title);
    expect(titles[0]).toBe('Welcome to the new term'); // pinned first
    expect(titles).toContain('Student ID cards');
    expect(titles).toContain('Project showcase for your batch');
    expect(titles).not.toContain('Library hours during the holidays');
    expect(titles).not.toContain('Staff meeting on Friday');
    expect(titles).not.toContain('Internship briefing'); // another batch
  });

  it('NFR-01 the core seed has to run first', async () => {
    await wipeAllTables(db);
    await expect(seedPortal(db)).rejects.toThrow(/core seed/);
  });
});
