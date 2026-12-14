import { describe, expect, it } from 'vitest';
import { formatDateTime, fromInputValue, toInputValue } from './dates';

describe('feedback dates', () => {
  it('FBK-02 shows API times in Phnom Penh time, also across midnight', () => {
    expect(formatDateTime('2026-12-14T01:00:00.000Z')).toBe('Mon 14 Dec 2026, 08:00');
    expect(formatDateTime('2026-12-14T17:05:00.000Z')).toBe('Tue 15 Dec 2026, 00:05');
  });

  it('FBK-02 reads and writes form inputs as Phnom Penh time', () => {
    expect(toInputValue('2026-12-14T17:05:00.000Z')).toBe('2026-12-15T00:05');
    expect(new Date(fromInputValue('2026-12-15T00:05')).toISOString()).toBe(
      '2026-12-14T17:05:00.000Z',
    );
    expect(fromInputValue('')).toBe('');
  });
});
