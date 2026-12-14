import { z } from 'zod';
import { messages } from './messages';

// Zod schemas for the portal module (owner D): request bodies, queries and forms. Use .strict().

const t = messages.announcements;

export const AUDIENCES = ['ALL', 'ROLE_STUDENT', 'ROLE_TEACHER', 'COHORT', 'SECTION'] as const;
export type Audience = (typeof AUDIENCES)[number];

const idField = z.string().min(1).max(100);

const titleField = z
  .string({ error: t.titleRequired })
  .trim()
  .min(1, { error: t.titleRequired })
  .max(120, { error: t.titleTooLong });

const bodyField = z
  .string({ error: t.bodyRequired })
  .trim()
  .min(1, { error: t.bodyRequired })
  .max(5000, { error: t.bodyTooLong });

const audienceField = z.enum(AUDIENCES, { error: t.audienceInvalid });
const expiresField = z.iso.datetime({ offset: true, error: t.expiresInvalid });

/**
 * The audience, its target and the rule between them: cohortId exactly when the audience is COHORT,
 * sectionId exactly when it is SECTION. Shared by create (now) and edit (D-06).
 */
export function checkAudienceTarget(
  value: { audience: Audience; cohortId?: string | null; sectionId?: string | null },
  ctx: z.RefinementCtx,
) {
  const { audience, cohortId, sectionId } = value;
  if (audience === 'COHORT' && !cohortId) {
    ctx.addIssue({ code: 'custom', path: ['cohortId'], message: t.cohortRequired });
  }
  if (audience !== 'COHORT' && cohortId) {
    ctx.addIssue({ code: 'custom', path: ['cohortId'], message: t.cohortNotAllowed });
  }
  if (audience === 'SECTION' && !sectionId) {
    ctx.addIssue({ code: 'custom', path: ['sectionId'], message: t.sectionRequired });
  }
  if (audience !== 'SECTION' && sectionId) {
    ctx.addIssue({ code: 'custom', path: ['sectionId'], message: t.sectionNotAllowed });
  }
}

/** POST /announcements (docs/openapi.yaml AnnouncementCreate). */
export const createAnnouncementSchema = z
  .object({
    title: titleField,
    body: bodyField,
    audience: audienceField,
    cohortId: idField.optional(),
    sectionId: idField.optional(),
    pinned: z.boolean().default(false),
    expiresAt: expiresField.optional(),
  })
  .strict()
  .superRefine(checkAudienceTarget);

export type CreateAnnouncementInput = z.infer<typeof createAnnouncementSchema>;

/**
 * PATCH /announcements/{id} (docs/openapi.yaml AnnouncementUpdate): send only what changes, at least
 * one field. A batch or class can only change together with `audience`, so the pair is always
 * checked as a whole (the same rule as create). `null` clears the expiry.
 */
export const updateAnnouncementSchema = z
  .object({
    title: titleField.optional(),
    body: bodyField.optional(),
    audience: audienceField.optional(),
    cohortId: idField.nullable().optional(),
    sectionId: idField.nullable().optional(),
    pinned: z.boolean().optional(),
    expiresAt: expiresField.nullable().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (Object.keys(value).length === 0) {
      ctx.addIssue({ code: 'custom', path: [], message: t.updateEmpty });
      return;
    }
    if (value.audience) {
      checkAudienceTarget({ ...value, audience: value.audience }, ctx);
    } else {
      for (const field of ['cohortId', 'sectionId'] as const) {
        if (value[field] !== undefined) {
          ctx.addIssue({ code: 'custom', path: [field], message: t.targetNeedsAudience });
        }
      }
    }
  });

export type UpdateAnnouncementInput = z.infer<typeof updateAnnouncementSchema>;

/** GET /announcements query string. */
export const listAnnouncementsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export type ListAnnouncementsQuery = z.infer<typeof listAnnouncementsQuerySchema>;
