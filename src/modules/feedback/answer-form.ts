// Turns what a student picked on the feedback page into the API's answer list (pure, no React),
// with the same rules the server checks: one value per question, blank text means "not answered".
// The server checks again (submit-rules.ts); this only gives instant messages under each question.
import type { QuestionType } from '@/generated/prisma/enums';
import { messages } from './messages';
import type { AnswerInput } from './schemas';

const t = messages.submit;

type Question = { id: string; type: QuestionType; required: boolean };

/** Reads one field of the form: the radio or textarea named after the question id. */
type ReadValue = (questionId: string) => string | null;

export function buildAnswers(
  questions: Question[],
  read: ReadValue,
): { answers: AnswerInput[]; errors: Record<string, string> } {
  const answers: AnswerInput[] = [];
  const errors: Record<string, string> = {};

  for (const q of questions) {
    const value = (read(q.id) ?? '').trim();
    if (value === '') {
      if (q.required) errors[q.id] = t.required;
      continue;
    }
    if (q.type === 'RATING_1_5') {
      const rating = Number(value);
      if (Number.isInteger(rating) && rating >= 1 && rating <= 5) {
        answers.push({ questionId: q.id, ratingValue: rating });
      } else {
        errors[q.id] = t.ratingRange;
      }
    } else if (q.type === 'YES_NO') {
      answers.push({ questionId: q.id, boolValue: value === 'yes' });
    } else if (value.length > 2000) {
      errors[q.id] = t.textTooLong;
    } else {
      answers.push({ questionId: q.id, textValue: value });
    }
  }
  return { answers, errors };
}
