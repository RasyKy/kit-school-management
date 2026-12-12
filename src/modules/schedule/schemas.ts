// Zod schemas for the schedule module (owner B): request bodies, queries and forms. Use .strict().
import { z } from 'zod';
import { messages } from './messages';

const t = messages.terms;

const termName = z
  .string({ error: t.nameRequired })
  .trim()
  .min(1, { error: t.nameRequired })
  .max(60, { error: t.nameTooLong });

const termDate = z.iso.date({ error: t.dateInvalid });

function checkTermDates(
  value: { startDate?: string; endDate?: string },
  ctx: z.RefinementCtx,
): void {
  if (value.startDate && value.endDate && value.endDate <= value.startDate) {
    ctx.addIssue({
      code: 'custom',
      path: ['endDate'],
      message: t.dateOrder,
    });
  }
}

export const createTermSchema = z
  .object({
    name: termName,
    startDate: termDate,
    endDate: termDate,
    isCurrent: z.boolean().default(false),
  })
  .strict()
  .superRefine(checkTermDates);

export type CreateTermInput = z.infer<typeof createTermSchema>;

export const updateTermSchema = z
  .object({
    name: termName.optional(),
    startDate: termDate.optional(),
    endDate: termDate.optional(),
    isCurrent: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    error: t.nothingToUpdate,
  })
  .superRefine(checkTermDates);

export type UpdateTermInput = z.infer<typeof updateTermSchema>;
