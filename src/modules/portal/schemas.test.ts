import { describe, expect, it } from 'vitest';
import { createAnnouncementSchema, listAnnouncementsQuerySchema } from './schemas';

const base = { title: 'Hello', body: 'World', audience: 'ALL' as const };

describe('createAnnouncementSchema (PRT-06)', () => {
  it('PRT-06 accepts a minimal announcement and defaults pinned to false', () => {
    expect(createAnnouncementSchema.parse(base)).toEqual({ ...base, pinned: false });
  });

  it('PRT-06 trims the title and the text', () => {
    const parsed = createAnnouncementSchema.parse({ ...base, title: '  Hi  ', body: ' Text ' });
    expect(parsed).toMatchObject({ title: 'Hi', body: 'Text' });
  });

  it('PRT-06 the 120 and 5,000 character limits are inclusive', () => {
    expect(
      createAnnouncementSchema.safeParse({
        ...base,
        title: 'a'.repeat(120),
        body: 'b'.repeat(5000),
      }).success,
    ).toBe(true);
    expect(createAnnouncementSchema.safeParse({ ...base, title: 'a'.repeat(121) }).success).toBe(
      false,
    );
    expect(createAnnouncementSchema.safeParse({ ...base, body: 'b'.repeat(5001) }).success).toBe(
      false,
    );
  });

  it('PRT-06 a batch needs cohortId and a class needs sectionId, and no other audience may have one', () => {
    expect(createAnnouncementSchema.safeParse({ ...base, audience: 'COHORT' }).success).toBe(false);
    expect(
      createAnnouncementSchema.safeParse({ ...base, audience: 'COHORT', cohortId: 'c1' }).success,
    ).toBe(true);
    expect(createAnnouncementSchema.safeParse({ ...base, audience: 'SECTION' }).success).toBe(
      false,
    );
    expect(
      createAnnouncementSchema.safeParse({ ...base, audience: 'SECTION', sectionId: 's1' }).success,
    ).toBe(true);
    expect(createAnnouncementSchema.safeParse({ ...base, cohortId: 'c1' }).success).toBe(false);
    expect(createAnnouncementSchema.safeParse({ ...base, sectionId: 's1' }).success).toBe(false);
    expect(
      createAnnouncementSchema.safeParse({
        ...base,
        audience: 'COHORT',
        cohortId: 'c1',
        sectionId: 's1',
      }).success,
    ).toBe(false);
  });

  it('PRT-06 rejects unknown fields and a bad expiry', () => {
    expect(createAnnouncementSchema.safeParse({ ...base, authorId: 'x' }).success).toBe(false);
    expect(createAnnouncementSchema.safeParse({ ...base, expiresAt: 'soon' }).success).toBe(false);
    expect(
      createAnnouncementSchema.safeParse({ ...base, expiresAt: '2030-01-01T00:00:00Z' }).success,
    ).toBe(true);
  });
});

describe('listAnnouncementsQuerySchema (PRT-07)', () => {
  it('PRT-07 defaults to page 1 of 20 and converts text to numbers', () => {
    expect(listAnnouncementsQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(listAnnouncementsQuerySchema.parse({ page: '3', pageSize: '50' })).toEqual({
      page: 3,
      pageSize: 50,
    });
  });

  it('PRT-07 rejects page 0, a page size over 100 and unknown fields', () => {
    expect(listAnnouncementsQuerySchema.safeParse({ page: '0' }).success).toBe(false);
    expect(listAnnouncementsQuerySchema.safeParse({ pageSize: '101' }).success).toBe(false);
    expect(listAnnouncementsQuerySchema.safeParse({ audience: 'ALL' }).success).toBe(false);
  });
});
