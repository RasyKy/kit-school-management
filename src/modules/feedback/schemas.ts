import { z } from 'zod';
import { messages } from './messages';

// Zod schemas for the feedback module (owner C): request bodies, queries and forms. Use .strict().

const t = messages.submit;

/** One answer (docs/openapi.yaml AnswerInput): exactly one value field. The service checks it matches the question type. */
export const answerInputSchema = z
  .object({
    questionId: z.string().min(1).max(100),
    ratingValue: z
      .int({ error: t.ratingRange })
      .min(1, { error: t.ratingRange })
      .max(5, { error: t.ratingRange })
      .optional(),
    boolValue: z.boolean().optional(),
    textValue: z.string().max(2000, { error: t.textTooLong }).optional(),
  })
  .strict()
  .refine(
    (a) => [a.ratingValue, a.boolValue, a.textValue].filter((v) => v !== undefined).length === 1,
    { error: t.oneValue },
  );

export type AnswerInput = z.infer<typeof answerInputSchema>;

/** POST /feedback/forms/{id}/responses (docs/openapi.yaml submitFeedback). */
export const submitFeedbackSchema = z
  .object({
    answers: z.array(answerInputSchema).min(1, { error: t.answersRequired }).max(100),
  })
  .strict();

export type SubmitFeedbackInput = z.infer<typeof submitFeedbackSchema>;
