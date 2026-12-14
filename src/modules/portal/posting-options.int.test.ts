import { beforeEach, describe, expect, it } from 'vitest';
import { createCohort, createSection, createUser, resetDb } from '../../../tests/factories';
import { postingOptionsFor } from './service';

// D-05, PRT-06: what the "new announcement" form offers each role.
beforeEach(resetDb);

describe('posting options (PRT-06)', () => {
  it('PRT-06 an admin may use every audience and sees all batches and classes', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const cohort = await createCohort();
    await createSection();
    await createSection();
    const options = await postingOptionsFor({ userId: admin.id, role: 'ADMIN' });
    expect(options.audiences).toEqual(['ALL', 'ROLE_STUDENT', 'ROLE_TEACHER', 'COHORT', 'SECTION']);
    expect(options.cohorts.map((c) => c.id)).toContain(cohort.id);
    expect(options.sections).toHaveLength(2);
  });

  it('PRT-06 a teacher gets only class posts and only their own classes', async () => {
    const teacher = await createUser({ role: 'TEACHER' });
    await createCohort();
    const mine = await createSection({ teacherId: teacher.id });
    await createSection();
    const options = await postingOptionsFor({ userId: teacher.id, role: 'TEACHER' });
    expect(options.audiences).toEqual(['SECTION']);
    expect(options.cohorts).toEqual([]);
    expect(options.sections.map((s) => s.id)).toEqual([mine.id]);
  });

  it('PRT-06 a student gets nothing', async () => {
    const student = await createUser({ role: 'STUDENT' });
    await createSection();
    expect(await postingOptionsFor({ userId: student.id, role: 'STUDENT' })).toEqual({
      audiences: [],
      cohorts: [],
      sections: [],
    });
  });
});
