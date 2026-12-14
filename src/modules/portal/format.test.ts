import { describe, expect, it } from 'vitest';
import { formatDateTime, fromDateTimeInput, toDateTimeInput } from './format';

describe('portal dates (PRT-06)', () => {
  it('PRT-06 shows Cambodian time (UTC+7)', () => {
    expect(formatDateTime('2026-12-14T17:30:00.000Z')).toContain('00:30');
  });

  it('PRT-06 turns an ISO time into the form field value and back', () => {
    expect(toDateTimeInput('2026-12-14T17:30:00.000Z')).toBe('2026-12-15T00:30');
    expect(fromDateTimeInput('2026-12-15T00:30')).toBe('2026-12-14T17:30:00.000Z');
  });

  it('PRT-06 rejects text that is not a date', () => {
    expect(fromDateTimeInput('soon')).toBeNull();
  });
});
