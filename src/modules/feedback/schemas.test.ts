import { describe, expect, it } from 'vitest';
import { submitFeedbackSchema } from './schemas';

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
