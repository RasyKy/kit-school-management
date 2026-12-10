// Pure rules of the per-email sign-in lockout (PRT-01). No database here, so unit tests can use it.
// The database side lives in auth-throttle.ts.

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
