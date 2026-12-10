import { describe, expect, it } from 'vitest';
import { MAX_FAILURES, WINDOW_MS, isBlocked, throttleKey } from '@/lib/auth-throttle-rules';

const now = new Date('2026-12-14T08:00:00.000Z');
const ago = (ms: number) => new Date(now.getTime() - ms);

describe('throttleKey', () => {
  it('PRT-01 lower-cases and trims so the lockout is per email, not per spelling', () => {
    expect(throttleKey('  Admin@KIT.example ')).toBe('admin@kit.example');
  });
});

describe('isBlocked', () => {
  it('PRT-01 does not block when there is no record', () => {
    expect(isBlocked(null, now)).toBe(false);
  });

  it('PRT-01 allows the first 5 attempts (4 recorded failures) and blocks the 6th', () => {
    for (let failed = 0; failed < MAX_FAILURES; failed++) {
      expect(isBlocked({ failedCount: failed, windowStart: ago(1000) }, now)).toBe(false);
    }
    expect(isBlocked({ failedCount: MAX_FAILURES, windowStart: ago(1000) }, now)).toBe(true);
  });

  it('PRT-01 stays blocked just inside the 15 minute window', () => {
    expect(isBlocked({ failedCount: 5, windowStart: ago(WINDOW_MS - 1) }, now)).toBe(true);
  });

  it('PRT-01 is unblocked once the window is 15 minutes old', () => {
    expect(isBlocked({ failedCount: 5, windowStart: ago(WINDOW_MS) }, now)).toBe(false);
    expect(isBlocked({ failedCount: 9, windowStart: ago(WINDOW_MS + 60_000) }, now)).toBe(false);
  });
});
