import { z } from 'zod';
import { Role } from '@/generated/prisma/enums';
import { messages } from './messages';

// Zod schemas for the platform module (owner A): request bodies, queries and forms. Use .strict().

/** The sign-in form. The server (Better Auth) validates again; this gives instant field errors. */
export const loginSchema = z
  .object({
    email: z.email({ error: messages.auth.emailInvalid }),
    password: z
      .string({ error: messages.auth.passwordRequired })
      .min(1, { error: messages.auth.passwordRequired })
      .max(128, { error: messages.auth.invalidCredentials }),
  })
  .strict();

export type LoginInput = z.infer<typeof loginSchema>;

/** POST /me/password (docs/openapi.yaml changeMyPassword). */
export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({ error: messages.changePassword.currentRequired })
      .min(1, { error: messages.changePassword.currentRequired })
      .max(128, { error: messages.changePassword.currentWrong }),
    newPassword: z
      .string({ error: messages.changePassword.newTooShort })
      .min(8, { error: messages.changePassword.newTooShort })
      .max(128, { error: messages.changePassword.newTooLong }),
  })
  .strict()
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    error: messages.changePassword.newSameAsCurrent,
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

/** The change-password form: the API body plus a confirmation that only the browser checks. */
export const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, { error: messages.changePassword.currentRequired }),
    newPassword: z
      .string()
      .min(8, { error: messages.changePassword.newTooShort })
      .max(128, { error: messages.changePassword.newTooLong }),
    confirmPassword: z.string(),
  })
  .strict()
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ['confirmPassword'],
    error: messages.changePassword.confirmMismatch,
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    error: messages.changePassword.newSameAsCurrent,
  });

// ---- Users (PRT-05; docs/openapi.yaml UserCreate, UserUpdate, GET /users query) ----

const t = messages.users;

const nameField = z
  .string({ error: t.nameRequired })
  .trim()
  .min(1, { error: t.nameRequired })
  .max(120, { error: t.nameTooLong });

const studentCodeField = z
  .string()
  .trim()
  .toUpperCase()
  .min(1, { error: t.studentCodeRequired })
  .max(20, { error: t.studentCodeTooLong });

/** POST /users. A student needs a student code; only students have a student code or a cohort. */
export const createUserSchema = z
  .object({
    name: nameField,
    email: z
      .string({ error: t.emailInvalid })
      .trim()
      .toLowerCase()
      .pipe(z.email({ error: t.emailInvalid })),
    role: z.enum(Role, { error: t.roleRequired }),
    studentCode: studentCodeField.optional(),
    cohortId: z.string().min(1).optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.role === 'STUDENT' && !v.studentCode) {
      ctx.addIssue({ code: 'custom', path: ['studentCode'], message: t.studentCodeRequired });
    }
    if (v.role !== 'STUDENT' && v.studentCode) {
      ctx.addIssue({ code: 'custom', path: ['studentCode'], message: t.studentCodeNotForRole });
    }
    if (v.role !== 'STUDENT' && v.cohortId) {
      ctx.addIssue({ code: 'custom', path: ['cohortId'], message: t.cohortNotForRole });
    }
  });

export type CreateUserInput = z.infer<typeof createUserSchema>;

/** PATCH /users/{id}. Rules that depend on the stored user (role changes) are checked in the service. */
export const updateUserSchema = z
  .object({
    name: nameField.optional(),
    role: z.enum(Role, { error: t.roleRequired }).optional(),
    studentCode: studentCodeField.nullable().optional(),
    cohortId: z.string().min(1).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((value) => value !== undefined), {
    error: t.nothingToUpdate,
  });

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

/** GET /users query string. Values arrive as text, so numbers and booleans are converted here. */
export const listUsersQuerySchema = z
  .object({
    role: z.enum(Role).optional(),
    cohortId: z.string().min(1).optional(),
    isActive: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    q: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
