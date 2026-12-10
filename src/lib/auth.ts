import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { nextCookies } from 'better-auth/next-js';
import { db } from '@/lib/db';

// Settings follow docs/auth.md section 1. Keep them in sync with that table.
const baseURL = process.env.BETTER_AUTH_URL;
if (!baseURL) {
  throw new Error('BETTER_AUTH_URL is not set. Copy .env.example to .env and fill it in.');
}

export const auth = betterAuth({
  baseURL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(db, { provider: 'postgresql' }),

  emailAndPassword: {
    enabled: true,
    disableSignUp: true, // admins create accounts
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },

  session: {
    expiresIn: 60 * 60 * 8, // 8 h idle timeout
    updateAge: 60 * 60, // sliding: refresh at most once an hour
  },

  user: {
    additionalFields: {
      role: { type: 'string', required: false, defaultValue: 'STUDENT', input: false },
      studentCode: { type: 'string', required: false, input: false },
      mustChangePassword: { type: 'boolean', required: false, defaultValue: true, input: false },
      isActive: { type: 'boolean', required: false, defaultValue: true, input: false },
    },
  },

  advanced: {
    database: { generateId: false }, // let Prisma's @default(cuid()) apply
    ipAddress: { disableIpTracking: true }, // Session.ipAddress stays null
  },

  trustedOrigins: [baseURL],

  // Built-in per-IP limiter (memory storage, single container). The per-email lockout is separate.
  rateLimit: { enabled: true },

  // TODO(A-01): hooks.before on /sign-in/email: LoginThrottle check, 429 RATE_LIMITED after 5 failures in 15 min.
  // TODO(A-01): hooks.after on /sign-in/email: increment LoginThrottle on failure, delete the row on success.
  // TODO(A-01): databaseHooks.session.create.before: refuse when user.isActive === false (generic error text).

  plugins: [nextCookies()], // must stay last
});
