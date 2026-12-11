import { describe, expect, it } from 'vitest';
import { SEED_SIZES, resolveSeedSize } from '../prisma/seed/core';

describe('seed size (NFR-01)', () => {
  it('NFR-01 defaults to demo and accepts demo and load', () => {
    expect(resolveSeedSize(undefined)).toBe('demo');
    expect(resolveSeedSize('')).toBe('demo');
    expect(resolveSeedSize('demo')).toBe('demo');
    expect(resolveSeedSize('load')).toBe('load');
  });

  it('NFR-01 rejects any other SEED_SIZE instead of guessing', () => {
    expect(() => resolveSeedSize('huge')).toThrow(/SEED_SIZE/);
  });

  it('NFR-01 matches the dataset table in docs/seed-plan.md', () => {
    expect(SEED_SIZES.demo).toMatchObject({ students: 120, teachers: 12, admins: 2 });
    expect(SEED_SIZES.demo.programmes).toHaveLength(2); // SE and IT, 4 years each = 8 cohorts
    expect(SEED_SIZES.load).toMatchObject({ students: 1000, teachers: 60, admins: 3 });
    expect(SEED_SIZES.load.programmes).toHaveLength(4); // 16 cohorts
  });
});
