import { db } from '@/lib/db';

// Per-email sign-in lockout (PRT-01, docs/auth.md section 1): the 6th failed attempt within
// 15 minutes is blocked. The counter lives in the LoginThrottle table, keyed by lower-cased email.
// It counts unknown emails too, so the response never reveals whether an account exists.

export const MAX_FAILURES = 5;
export const WINDOW_MS = 15 * 60 * 1000;

export type ThrottleRow = { failedCount: number; windowStart: Date };

export function throttleKey(email: string): string {
  return email.trim().toLowerCase();
}

/** Blocked once there are 5 failures and the first of them is less than 15 minutes old. */
export function isBlocked(row: ThrottleRow | null, now: Date = new Date()): boolean {
  if (!row) return false;
  const windowExpired = now.getTime() - row.windowStart.getTime() >= WINDOW_MS;
  return !windowExpired && row.failedCount >= MAX_FAILURES;
}

export async function isLoginBlocked(email: string, now: Date = new Date()): Promise<boolean> {
  const row = await db.loginThrottle.findUnique({ where: { key: throttleKey(email) } });
  return isBlocked(row, now);
}

/**
 * Count one failed attempt. A single atomic upsert: if the window has expired the counter starts
 * again at 1, otherwise it is incremented. No read-then-write, so parallel attempts cannot slip past.
 */
export async function recordFailedLogin(email: string, now: Date = new Date()): Promise<void> {
  const key = throttleKey(email);
  const cutoff = new Date(now.getTime() - WINDOW_MS);
  await db.$executeRaw`
    INSERT INTO "LoginThrottle" ("key", "failedCount", "windowStart")
    VALUES (${key}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "failedCount" = CASE WHEN "LoginThrottle"."windowStart" <= ${cutoff}
                           THEN 1 ELSE "LoginThrottle"."failedCount" + 1 END,
      "windowStart" = CASE WHEN "LoginThrottle"."windowStart" <= ${cutoff}
                           THEN ${now} ELSE "LoginThrottle"."windowStart" END`;
}

export async function clearFailedLogins(email: string): Promise<void> {
  await db.loginThrottle.deleteMany({ where: { key: throttleKey(email) } });
}
