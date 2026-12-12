import { describe, expect, it } from 'vitest';
import {
  createCohortSchema,
  createRoomSchema,
  createTermSchema,
  listRoomsQuerySchema,
  updateCohortSchema,
  updateRoomSchema,
  updateTermSchema,
} from './schemas';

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

describe('cohort schemas', () => {
  it('SCH-03 trims valid cohort details and accepts the supported year range', () => {
    expect(
      createCohortSchema.parse({
        name: ' SE Year 4 ',
        programme: ' Software Engineering ',
        year: 4,
      }),
    ).toEqual({ name: 'SE Year 4', programme: 'Software Engineering', year: 4 });
    expect(
      createCohortSchema.safeParse({ name: 'SE Year 6', programme: 'SE', year: 6 }).success,
    ).toBe(true);
  });

  it('SCH-03 rejects invalid years, blank names and unknown fields', () => {
    expect(createCohortSchema.safeParse({ name: 'SE', programme: 'SE', year: 0 }).success).toBe(
      false,
    );
    expect(createCohortSchema.safeParse({ name: ' ', programme: 'SE', year: 2 }).success).toBe(
      false,
    );
    expect(
      createCohortSchema.safeParse({ name: 'SE', programme: 'SE', year: 2, extra: true }).success,
    ).toBe(false);
    expect(updateCohortSchema.safeParse({}).success).toBe(false);
  });
});

describe('room schemas', () => {
  it('SCH-02 validates room fields and filters', () => {
    const room = { code: ' B201 ', building: ' Building B ', capacity: 40, type: 'LAB' as const };
    expect(createRoomSchema.parse(room)).toEqual({
      code: 'B201',
      building: 'Building B',
      capacity: 40,
      type: 'LAB',
    });
    expect(listRoomsQuerySchema.parse({ isActive: 'false', type: 'LAB' })).toEqual({
      isActive: false,
      type: 'LAB',
    });
  });

  it('SCH-02 rejects invalid capacities, room types, filters and empty updates', () => {
    expect(createRoomSchema.safeParse({ code: 'B201', building: 'B', capacity: 0 }).success).toBe(
      false,
    );
    expect(
      createRoomSchema.safeParse({
        code: 'B201',
        building: 'B',
        capacity: 40,
        type: 'CLASSROOM',
      }).success,
    ).toBe(false);
    expect(listRoomsQuerySchema.safeParse({ isActive: 'yes' }).success).toBe(false);
    expect(updateRoomSchema.safeParse({}).success).toBe(false);
  });
});
