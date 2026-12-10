import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { clearFailedLogins, isLoginBlocked, recordFailedLogin } from '@/lib/auth-throttle';
import { db } from '@/lib/db';

// Settings follow docs/auth.md section 1. Keep them in sync with that table.
const baseURL = process.env.BETTER_AUTH_URL;
if (!baseURL) {
  throw new Error('BETTER_AUTH_URL is not set. Copy .env.example to .env and fill it in.');
}

const SIGN_IN_PATH = '/sign-in/email';
const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';

function emailFrom(body: unknown): string | null {
  if (typeof body !== 'object' || body === null || !('email' in body)) return null;
  return typeof body.email === 'string' && body.email.length > 0 ? body.email : null;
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

  // Built-in per-IP limiter (memory storage, single container). NOTE: with disableIpTracking above
  // Better Auth has no IP to key on and skips it, so the per-email lockout below is the only
  // login rate limit in practice.
  rateLimit: { enabled: true },

  hooks: {
    // PRT-01: the 6th failed sign-in within 15 minutes is blocked, even with the right password.
    // Throwing here returns the error straight away; the after hook below does not run, so a
    // blocked attempt does not extend the window.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== SIGN_IN_PATH) return;
      const email = emailFrom(ctx.body);
      if (email && (await isLoginBlocked(email))) {
        throw new APIError('TOO_MANY_REQUESTS', {
          message: 'Too many attempts. Try again later.',
          code: 'RATE_LIMITED',
        });
      }
    }),

    // Count a failed sign-in (401: wrong password, unknown email or inactive user); a success
    // resets the counter. Validation errors (400) are not counted.
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== SIGN_IN_PATH) return;
      const email = emailFrom(ctx.body);
      if (!email) return;
      const returned = ctx.context.returned;
      if (returned instanceof APIError) {
        if (returned.statusCode === 401) await recordFailedLogin(email);
      } else {
        await clearFailedLogins(email);
      }
    }),
  },

  databaseHooks: {
    session: {
      create: {
        // docs/auth.md rule 3: an inactive user never gets a session, and the error text is the
        // same generic message as a wrong password.
        before: async (session) => {
          const user = await db.user.findUnique({
            where: { id: session.userId },
            select: { isActive: true },
          });
          if (!user || !user.isActive) {
            throw new APIError('UNAUTHORIZED', {
              message: INVALID_CREDENTIALS_MESSAGE,
              code: 'INVALID_EMAIL_OR_PASSWORD',
            });
          }
        },
      },
    },
  },

  plugins: [nextCookies()], // must stay last
});
