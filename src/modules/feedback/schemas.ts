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

// ---- Forms (FBK-02; docs/openapi.yaml openFeedbackForms, updateFeedbackForm, listFeedbackForms) ----

const f = messages.forms;

const idField = z.string().min(1).max(100);
const titleField = z
  .string({ error: f.titleRequired })
  .trim()
  .min(1, { error: f.titleRequired })
  .max(120, { error: f.titleTooLong });
const dateTimeField = z.iso.datetime({ offset: true, error: f.dateInvalid });

/** POST /feedback/forms */
export const openFormsSchema = z
  .object({
    termId: z.string({ error: f.termRequired }).min(1, { error: f.termRequired }).max(100),
    sectionIds: z.union(
      [z.literal('ALL'), z.array(idField).min(1, { error: f.sectionsRequired })],
      {
        error: f.sectionsRequired,
      },
    ),
    title: titleField.default(f.defaultTitle),
    opensAt: dateTimeField,
    closesAt: dateTimeField,
    minResponsesToShow: z
      .int({ error: f.thresholdRange })
      .min(3, { error: f.thresholdRange })
      .max(1000, { error: f.thresholdRange })
      .default(5),
  })
  .strict()
  .refine((v) => Date.parse(v.closesAt) > Date.parse(v.opensAt), {
    path: ['closesAt'],
    error: f.closesBeforeOpens,
  });

export type OpenFormsInput = z.infer<typeof openFormsSchema>;

/** PATCH /feedback/forms/{id}. The service checks the window, because one end may come from the database. */
export const updateFormSchema = z
  .object({
    title: titleField.optional(),
    opensAt: dateTimeField.optional(),
    closesAt: dateTimeField.optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((value) => value !== undefined), {
    error: f.nothingToChange,
  });

export type UpdateFormInput = z.infer<typeof updateFormSchema>;

/** GET /feedback/forms query */
export const listFormsQuerySchema = z
  .object({
    termId: idField.optional(),
    sectionId: idField.optional(),
    status: z.enum(['scheduled', 'open', 'closed']).optional(),
  })
  .strict();

export type ListFormsQuery = z.infer<typeof listFormsQuerySchema>;
