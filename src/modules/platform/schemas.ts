import { z } from 'zod';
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
