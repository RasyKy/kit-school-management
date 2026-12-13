import { describe, expect, it } from 'vitest';
import {
  listFormsQuerySchema,
  openFormsSchema,
  submitFeedbackSchema,
  updateFormSchema,
} from './schemas';

describe('submitFeedbackSchema', () => {
  it('FBK-04 accepts one value per answer', () => {
    const parsed = submitFeedbackSchema.safeParse({
      answers: [
        { questionId: 'q1', ratingValue: 4 },
        { questionId: 'q2', textValue: 'Good pace.' },
        { questionId: 'q3', boolValue: false },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  it('FBK-04 rejects an answer with no value or two values', () => {
    expect(submitFeedbackSchema.safeParse({ answers: [{ questionId: 'q1' }] }).success).toBe(false);
    expect(
      submitFeedbackSchema.safeParse({
        answers: [{ questionId: 'q1', ratingValue: 3, textValue: 'x' }],
      }).success,
    ).toBe(false);
  });

  it('FBK-04 rejects ratings outside 1 to 5 and non-integers', () => {
    for (const ratingValue of [0, 6, 2.5]) {
      expect(
        submitFeedbackSchema.safeParse({ answers: [{ questionId: 'q1', ratingValue }] }).success,
      ).toBe(false);
    }
  });

  it('FBK-04 rejects text over 2000 characters and an empty answer list', () => {
    expect(
      submitFeedbackSchema.safeParse({
        answers: [{ questionId: 'q1', textValue: 'a'.repeat(2001) }],
      }).success,
    ).toBe(false);
    expect(submitFeedbackSchema.safeParse({ answers: [] }).success).toBe(false);
  });

  it('NFR-02 rejects unknown fields such as a student id in the body', () => {
    expect(
      submitFeedbackSchema.safeParse({
        answers: [{ questionId: 'q1', ratingValue: 3 }],
        studentId: 'someone',
      }).success,
    ).toBe(false);
    expect(
      submitFeedbackSchema.safeParse({
        answers: [{ questionId: 'q1', ratingValue: 3, userId: 'someone' }],
      }).success,
    ).toBe(false);
  });
});

describe('openFormsSchema', () => {
  const valid = {
    termId: 't1',
    sectionIds: 'ALL',
    opensAt: '2026-12-14T08:00:00+07:00',
    closesAt: '2026-12-21T08:00:00+07:00',
  };
  const accepts = (change: object) => openFormsSchema.safeParse({ ...valid, ...change }).success;

  it('FBK-02 accepts ALL or a list of sections and fills in the defaults', () => {
    expect(openFormsSchema.parse(valid)).toMatchObject({
      title: 'End of term feedback',
      minResponsesToShow: 5,
    });
    expect(accepts({ sectionIds: ['s1', 's2'] })).toBe(true);
  });

  it('FBK-02 rejects an empty list, any other word, and unknown fields', () => {
    for (const sectionIds of [[], 'SOME']) {
      const result = openFormsSchema.safeParse({ ...valid, sectionIds });
      expect(result.error?.issues.map((i) => i.message)).toEqual(['Choose at least one class.']);
    }
    expect(accepts({ createdById: 'someone' })).toBe(false);
  });

  it('FBK-02 rejects a window that ends at or before its start, and values that are not times', () => {
    expect(accepts({ closesAt: valid.opensAt })).toBe(false);
    // 01:00 UTC is the same moment as 08:00 in Phnom Penh.
    expect(accepts({ closesAt: '2026-12-14T01:00:00Z' })).toBe(false);
    expect(accepts({ opensAt: '2026-12-14' })).toBe(false);
  });

  it('FBK-02 keeps the threshold at 3 or more and the title at 1 to 120 characters', () => {
    expect(accepts({ minResponsesToShow: 2 })).toBe(false);
    expect(accepts({ minResponsesToShow: 3 })).toBe(true);
    expect(accepts({ title: '   ' })).toBe(false);
    expect(accepts({ title: 'a'.repeat(120) })).toBe(true);
    expect(accepts({ title: 'a'.repeat(121) })).toBe(false);
  });
});

describe('updateFormSchema and listFormsQuerySchema', () => {
  it('FBK-02 an edit needs at least one field and cannot change the threshold', () => {
    expect(updateFormSchema.safeParse({}).success).toBe(false);
    expect(updateFormSchema.safeParse({ title: 'New title' }).success).toBe(true);
    expect(updateFormSchema.safeParse({ minResponsesToShow: 3 }).success).toBe(false);
  });

  it('FBK-02 the list accepts only known filters and statuses', () => {
    expect(listFormsQuerySchema.safeParse({ termId: 't1', status: 'open' }).success).toBe(true);
    expect(listFormsQuerySchema.safeParse({ status: 'draft' }).success).toBe(false);
    expect(listFormsQuerySchema.safeParse({ page: '1' }).success).toBe(false);
  });
});
