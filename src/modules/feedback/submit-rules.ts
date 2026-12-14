// Pure rules for submitting feedback (no database), so they are unit-tested without one.
// ANONYMITY: never log or echo answer text from here.
import type { QuestionType } from '@/generated/prisma/enums';
import { ApiError } from '@/lib/api/errors';
import { messages } from './messages';
import type { AnswerInput } from './schemas';

const t = messages.submit;

/**
 * Today's calendar date in Asia/Phnom_Penh, as a Date at UTC midnight (what a @db.Date column stores).
 * Submissions and responses keep the date only, never the time of day.
 */
export function phnomPenhDate(now: Date): Date {
  // en-CA formats as YYYY-MM-DD.
  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Phnom_Penh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return new Date(`${ymd}T00:00:00.000Z`);
}

type AnswerRow = {
  questionId: string;
  ratingValue?: number;
  boolValue?: boolean;
  textValue?: string;
};

type FormQuestion = { id: string; type: QuestionType; required: boolean };

/**
 * Checks the answers against the form's questions and returns the rows to store.
 * Blank text counts as not answered. Errors are keyed by question id and never echo answer text.
 */
export function validateAnswers(questions: FormQuestion[], answers: AnswerInput[]): AnswerRow[] {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const fieldErrors: Record<string, string[]> = {};
  const fail = (questionId: string, message: string) => {
    fieldErrors[questionId] = [message];
  };
  const rows = new Map<string, AnswerRow>();

  for (const answer of answers) {
    const question = byId.get(answer.questionId);
    if (!question) {
      fail(answer.questionId, t.unknownQuestion);
      continue;
    }
    if (rows.has(question.id) || fieldErrors[question.id]) {
      fail(question.id, t.duplicateQuestion);
      continue;
    }
    if (question.type === 'RATING_1_5' && answer.ratingValue !== undefined) {
      rows.set(question.id, { questionId: question.id, ratingValue: answer.ratingValue });
    } else if (question.type === 'YES_NO' && answer.boolValue !== undefined) {
      rows.set(question.id, { questionId: question.id, boolValue: answer.boolValue });
    } else if (question.type === 'TEXT' && answer.textValue !== undefined) {
      const text = answer.textValue.trim();
      // Blank text is treated as no answer; the required check below catches it.
      if (text !== '') rows.set(question.id, { questionId: question.id, textValue: text });
    } else {
      fail(question.id, t.wrongType);
    }
  }

  for (const question of questions) {
    if (question.required && !rows.has(question.id) && !fieldErrors[question.id]) {
      fail(question.id, t.required);
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw new ApiError('VALIDATION', t.invalidAnswers, { fieldErrors, formErrors: [] });
  }
  return [...rows.values()];
}
