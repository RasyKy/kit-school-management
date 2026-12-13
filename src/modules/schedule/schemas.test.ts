import { describe, expect, it } from 'vitest';
import {
  createCourseSchema,
  createCohortSchema,
  createRoomSchema,
  createSectionSchema,
  createTermSchema,
  enrollStudentsSchema,
  listSectionsQuerySchema,
  listRoomsQuerySchema,
  updateCourseSchema,
  updateCohortSchema,
  updateRoomSchema,
  updateSectionSchema,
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

  describe('course schemas', () => {
    it('SCH-03 validates course codes, titles, credits, and search filters', () => {
      expect(
        createCourseSchema.parse({ code: 'SE301', title: ' Software Architecture ', credits: 3 }),
      ).toEqual({ code: 'SE301', title: 'Software Architecture', credits: 3 });
      expect(updateCourseSchema.safeParse({ credits: 0 }).success).toBe(true);
      expect(updateCourseSchema.safeParse({}).success).toBe(false);
    });

    it('SCH-03 rejects invalid course values and unknown fields', () => {
      expect(
        createCourseSchema.safeParse({ code: 'se301', title: 'Software Architecture', credits: 3 })
          .success,
      ).toBe(false);
      expect(createCourseSchema.safeParse({ code: 'SE301', title: ' ', credits: 3 }).success).toBe(
        false,
      );
      expect(
        createCourseSchema.safeParse({
          code: 'SE301',
          title: 'Software Architecture',
          credits: 11,
          extra: true,
        }).success,
      ).toBe(false);
    });
  });

  describe('section schemas', () => {
    const validSection = {
      courseId: 'course-id',
      termId: 'term-id',
      teacherId: 'teacher-id',
      cohortId: 'cohort-id',
      label: 'A1',
      capacity: 40,
    };

    it('SCH-03 validates section input and pagination filters', () => {
      expect(createSectionSchema.parse(validSection)).toEqual(validSection);
      expect(
        listSectionsQuerySchema.parse({ termId: 'term-id', page: '2', pageSize: '50' }),
      ).toEqual({ termId: 'term-id', page: 2, pageSize: 50 });
      expect(listSectionsQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
      expect(updateSectionSchema.safeParse({ cohortId: null }).success).toBe(true);
    });

    it('SCH-03 rejects invalid section labels, capacities, empty updates, and unknown fields', () => {
      expect(createSectionSchema.safeParse({ ...validSection, label: 'a' }).success).toBe(false);
      expect(createSectionSchema.safeParse({ ...validSection, capacity: 0 }).success).toBe(false);
      expect(createSectionSchema.safeParse({ ...validSection, extra: true }).success).toBe(false);
      expect(updateSectionSchema.safeParse({}).success).toBe(false);
      expect(listSectionsQuerySchema.safeParse({ page: '0' }).success).toBe(false);
      expect(listSectionsQuerySchema.safeParse({ pageSize: '101' }).success).toBe(false);
    });

    it('SCH-03 accepts enrollment by IDs or cohort and rejects malformed payloads', () => {
      expect(enrollStudentsSchema.safeParse({ studentIds: ['student-id'] }).success).toBe(true);
      expect(enrollStudentsSchema.safeParse({ cohortId: 'cohort-id' }).success).toBe(true);
      expect(enrollStudentsSchema.safeParse({ studentIds: [] }).success).toBe(false);
      expect(
        enrollStudentsSchema.safeParse({ studentIds: ['student-id'], extra: true }).success,
      ).toBe(false);
      expect(enrollStudentsSchema.safeParse({}).success).toBe(false);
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
