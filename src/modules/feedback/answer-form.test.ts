import { describe, expect, it } from 'vitest';
import { buildAnswers } from './answer-form';
import { messages } from './messages';

const questions = [
  { id: 'q1', type: 'RATING_1_5' as const, required: true },
  { id: 'q2', type: 'YES_NO' as const, required: false },
  { id: 'q3', type: 'TEXT' as const, required: false },
];

const reader = (values: Record<string, string>) => (id: string) => values[id] ?? null;

describe('buildAnswers', () => {
  it('FBK-04 turns picked values into one answer per question, typed by question', () => {
    expect(buildAnswers(questions, reader({ q1: '4', q2: 'no', q3: '  More labs  ' }))).toEqual({
      answers: [
        { questionId: 'q1', ratingValue: 4 },
        { questionId: 'q2', boolValue: false },
        { questionId: 'q3', textValue: 'More labs' },
      ],
      errors: {},
    });
  });

  it('FBK-04 a missing required rating gets the required message; optional blanks are skipped', () => {
    expect(buildAnswers(questions, reader({ q3: '   ' }))).toEqual({
      answers: [],
      errors: { q1: messages.submit.required },
    });
  });

  it('FBK-04 rejects a rating outside 1 to 5 and text over 2000 characters', () => {
    const result = buildAnswers(questions, reader({ q1: '6', q3: 'x'.repeat(2001) }));
    expect(result.errors).toEqual({
      q1: messages.submit.ratingRange,
      q3: messages.submit.textTooLong,
    });
  });
});
