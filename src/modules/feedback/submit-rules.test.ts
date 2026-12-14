import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/errors';
import { phnomPenhDate, validateAnswers } from './submit-rules';

const questions = [
  { id: 'rate', type: 'RATING_1_5' as const, required: true },
  { id: 'yes', type: 'YES_NO' as const, required: false },
  { id: 'text', type: 'TEXT' as const, required: false },
];

function validationError(fn: () => unknown): ApiError {
  try {
    fn();
  } catch (err) {
    if (err instanceof ApiError) return err;
    throw err;
  }
  throw new Error('expected a validation error');
}

describe('validateAnswers', () => {
  it('FBK-04 returns one row per answered question with the matching value column', () => {
    const rows = validateAnswers(questions, [
      { questionId: 'rate', ratingValue: 5 },
      { questionId: 'yes', boolValue: true },
      { questionId: 'text', textValue: '  Clear slides.  ' },
    ]);
    expect(rows).toEqual([
      { questionId: 'rate', ratingValue: 5 },
      { questionId: 'yes', boolValue: true },
      { questionId: 'text', textValue: 'Clear slides.' },
    ]);
  });

  it('FBK-04 skips blank optional text', () => {
    const rows = validateAnswers(questions, [
      { questionId: 'rate', ratingValue: 2 },
      { questionId: 'text', textValue: '   ' },
    ]);
    expect(rows).toEqual([{ questionId: 'rate', ratingValue: 2 }]);
  });

  it('FBK-04 rejects a missing required question with 400', () => {
    const err = validationError(() =>
      validateAnswers(questions, [{ questionId: 'yes', boolValue: true }]),
    );
    expect(err.status).toBe(400);
    expect(err.details).toMatchObject({ fieldErrors: { rate: [expect.any(String)] } });
  });

  it('FBK-04 rejects unknown questions, duplicates and type mismatches', () => {
    const err = validationError(() =>
      validateAnswers(questions, [
        { questionId: 'rate', textValue: 'five' },
        { questionId: 'other', ratingValue: 3 },
        { questionId: 'yes', boolValue: true },
        { questionId: 'yes', boolValue: false },
      ]),
    );
    expect(Object.keys((err.details as { fieldErrors: object }).fieldErrors).sort()).toEqual([
      'other',
      'rate',
      'yes',
    ]);
  });

  it('NFR-02 error details never echo answer text', () => {
    const err = validationError(() =>
      validateAnswers(questions, [{ questionId: 'rate', textValue: 'secret opinion' }]),
    );
    expect(JSON.stringify(err.details) + err.message).not.toContain('secret opinion');
  });
});

describe('phnomPenhDate', () => {
  it('NFR-02 keeps the Phnom Penh calendar date at midnight, with no time of day', () => {
    // 2026-12-14 20:30 UTC is already 2026-12-15 03:30 in Phnom Penh (UTC+7).
    expect(phnomPenhDate(new Date('2026-12-14T20:30:00Z')).toISOString()).toBe(
      '2026-12-15T00:00:00.000Z',
    );
    expect(phnomPenhDate(new Date('2026-12-14T09:45:12Z')).toISOString()).toBe(
      '2026-12-14T00:00:00.000Z',
    );
  });
});
