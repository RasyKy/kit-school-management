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
