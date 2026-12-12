import { describe, expect, it } from 'vitest';
import { createTermSchema, updateTermSchema } from './schemas';

const validTerm = {
  name: '2027 Semester 1',
  startDate: '2027-01-11',
  endDate: '2027-05-28',
};

describe('term schemas', () => {
  it('SCH-01 defaults a new term to not current', () => {
    expect(createTermSchema.parse(validTerm)).toEqual({ ...validTerm, isCurrent: false });
  });

  it('SCH-01 rejects invalid dates, reversed ranges and unknown fields', () => {
    expect(createTermSchema.safeParse({ ...validTerm, startDate: '2027-02-31' }).success).toBe(
      false,
    );
    expect(
      createTermSchema.safeParse({
        ...validTerm,
        startDate: '2027-05-28',
        endDate: '2027-01-11',
      }).success,
    ).toBe(false);
    expect(createTermSchema.safeParse({ ...validTerm, extra: true }).success).toBe(false);
  });

  it('SCH-01 requires at least one field when updating a term', () => {
    expect(updateTermSchema.safeParse({}).success).toBe(false);
    expect(updateTermSchema.safeParse({ isCurrent: true }).success).toBe(true);
  });
});
