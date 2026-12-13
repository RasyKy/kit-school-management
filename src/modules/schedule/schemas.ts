// Zod schemas for the schedule module (owner B): request bodies, queries and forms. Use .strict().
import { z } from 'zod';
import { messages } from './messages';

const t = messages.terms;
const c = messages.cohorts;
const r = messages.rooms;
const co = messages.courses;
const s = messages.sections;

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

const cohortName = z
  .string({ error: c.nameRequired })
  .trim()
  .min(1, { error: c.nameRequired })
  .max(60, { error: c.nameTooLong });

const programmeName = z
  .string({ error: c.programmeRequired })
  .trim()
  .min(1, { error: c.programmeRequired })
  .max(80, { error: c.programmeTooLong });

const cohortYear = z
  .number({ error: c.yearInvalid })
  .int({ error: c.yearInvalid })
  .min(1, { error: c.yearInvalid })
  .max(6, { error: c.yearInvalid });

export const createCohortSchema = z
  .object({
    name: cohortName,
    programme: programmeName,
    year: cohortYear,
  })
  .strict();

export type CreateCohortInput = z.infer<typeof createCohortSchema>;

export const updateCohortSchema = z
  .object({
    name: cohortName.optional(),
    programme: programmeName.optional(),
    year: cohortYear.optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    error: c.nothingToUpdate,
  });

export type UpdateCohortInput = z.infer<typeof updateCohortSchema>;

const roomCode = z
  .string({ error: r.codeRequired })
  .trim()
  .min(1, { error: r.codeRequired })
  .max(20, { error: r.codeTooLong });

const roomBuilding = z
  .string({ error: r.buildingRequired })
  .trim()
  .min(1, { error: r.buildingRequired })
  .max(60, { error: r.buildingTooLong });

const roomCapacity = z
  .number({ error: r.capacityInvalid })
  .int({ error: r.capacityInvalid })
  .min(1, { error: r.capacityInvalid })
  .max(1000, { error: r.capacityInvalid });

export const roomTypeSchema = z.enum(['LECTURE', 'LAB', 'OTHER'], {
  error: r.typeInvalid,
});

export const createRoomSchema = z
  .object({
    code: roomCode,
    building: roomBuilding,
    capacity: roomCapacity,
    type: roomTypeSchema.optional(),
  })
  .strict();

export type CreateRoomInput = z.infer<typeof createRoomSchema>;

export const updateRoomSchema = z
  .object({
    code: roomCode.optional(),
    building: roomBuilding.optional(),
    capacity: roomCapacity.optional(),
    type: roomTypeSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    error: r.nothingToUpdate,
  });

export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;

export const listRoomsQuerySchema = z
  .object({
    isActive: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
    type: roomTypeSchema.optional(),
  })
  .strict();

export type ListRoomsQuery = z.infer<typeof listRoomsQuerySchema>;

const courseCode = z
  .string({ error: co.codeInvalid })
  .trim()
  .regex(/^[A-Z]{2,5}[0-9]{3}$/, { error: co.codeInvalid });

const courseTitle = z
  .string({ error: co.titleRequired })
  .trim()
  .min(1, { error: co.titleRequired })
  .max(120, { error: co.titleTooLong });

const courseCredits = z
  .number({ error: co.creditsInvalid })
  .int({ error: co.creditsInvalid })
  .min(0, { error: co.creditsInvalid })
  .max(10, { error: co.creditsInvalid });

export const listCoursesQuerySchema = z.object({ q: z.string().trim().optional() }).strict();

export type ListCoursesQuery = z.infer<typeof listCoursesQuerySchema>;

export const createCourseSchema = z
  .object({ code: courseCode, title: courseTitle, credits: courseCredits })
  .strict();

export type CreateCourseInput = z.infer<typeof createCourseSchema>;

export const updateCourseSchema = z
  .object({
    code: courseCode.optional(),
    title: courseTitle.optional(),
    credits: courseCredits.optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    error: co.nothingToUpdate,
  });

export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;

const sectionId = z.string({ error: s.idRequired }).trim().min(1, { error: s.idRequired });
const sectionLabel = z
  .string({ error: s.labelInvalid })
  .trim()
  .regex(/^[A-Z0-9]{1,4}$/, { error: s.labelInvalid });
const sectionCapacity = z
  .number({ error: s.capacityInvalid })
  .int({ error: s.capacityInvalid })
  .min(1, { error: s.capacityInvalid })
  .max(1000, { error: s.capacityInvalid });

export const listSectionsQuerySchema = z
  .object({
    termId: sectionId.optional(),
    teacherId: sectionId.optional(),
    courseId: sectionId.optional(),
    cohortId: sectionId.optional(),
    page: z
      .string()
      .regex(/^[0-9]+$/)
      .transform(Number)
      .pipe(z.number().int().min(1))
      .optional()
      .default(1),
    pageSize: z
      .string()
      .regex(/^[0-9]+$/)
      .transform(Number)
      .pipe(z.number().int().min(1).max(100))
      .optional()
      .default(20),
  })
  .strict();

export type ListSectionsQuery = z.infer<typeof listSectionsQuerySchema>;

export const createSectionSchema = z
  .object({
    courseId: sectionId,
    termId: sectionId,
    teacherId: sectionId,
    cohortId: sectionId.optional(),
    label: sectionLabel,
    capacity: sectionCapacity,
  })
  .strict();

export type CreateSectionInput = z.infer<typeof createSectionSchema>;

export const updateSectionSchema = z
  .object({
    teacherId: sectionId.optional(),
    cohortId: sectionId.nullable().optional(),
    label: sectionLabel.optional(),
    capacity: sectionCapacity.optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    error: s.nothingToUpdate,
  });

export type UpdateSectionInput = z.infer<typeof updateSectionSchema>;

export const enrollStudentsSchema = z.union([
  z
    .object({
      studentIds: z.array(sectionId).min(1).max(500),
    })
    .strict(),
  z
    .object({
      cohortId: sectionId,
    })
    .strict(),
]);

export type EnrollStudentsInput = z.infer<typeof enrollStudentsSchema>;
