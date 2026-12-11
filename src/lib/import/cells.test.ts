import { describe, expect, it } from 'vitest';
import {
  cellText,
  displayValue,
  isBlank,
  minutesToTime,
  parseDayCell,
  parseTimeCell,
} from './cells';

const time = (value: Parameters<typeof parseTimeCell>[0]) => {
  const parsed = parseTimeCell(value);
  return parsed && parsed.ok ? parsed.value.text : parsed;
};
const day = (value: Parameters<typeof parseDayCell>[0]) => {
  const parsed = parseDayCell(value);
  return parsed && parsed.ok ? parsed.value : parsed;
};

describe('parseTimeCell: Excel time cells (SCH-12)', () => {
  it('SCH-12 reads a time cell (a Date on 1899-12-30) as HH:mm', () => {
    expect(time(new Date(Date.UTC(1899, 11, 30, 8, 0)))).toBe('08:00');
    expect(time(new Date(Date.UTC(1899, 11, 30, 21, 0)))).toBe('21:00');
    expect(time(new Date(Date.UTC(1899, 11, 30, 0, 0)))).toBe('00:00');
  });

  it('SCH-12 reads the time of day of a cell that also holds a real date', () => {
    expect(time(new Date(Date.UTC(2026, 11, 14, 9, 15)))).toBe('09:15');
  });

  it("SCH-12 rounds Excel's float noise (07:59:59.999 is 08:00)", () => {
    expect(time(new Date(Date.UTC(1899, 11, 30, 7, 59, 59, 999)))).toBe('08:00');
    expect(time(new Date(Date.UTC(1899, 11, 30, 8, 0, 0, 4)))).toBe('08:00');
  });

  it('SCH-12 reads a bare fraction of a day (a General-format cell)', () => {
    expect(time(1 / 3)).toBe('08:00');
    expect(time(0.375)).toBe('09:00');
    expect(time(0.34375)).toBe('08:15');
    expect(time(0)).toBe('00:00');
    expect(time(0.5)).toBe('12:00');
  });

  it('SCH-12 rejects numbers that cannot be a time of day', () => {
    expect(time(1)).toMatchObject({ ok: false });
    expect(time(8)).toMatchObject({ ok: false });
    expect(time(-0.1)).toMatchObject({ ok: false });
  });

  it('SCH-12 reads text like 08:00, 8:00 and 08:00:00', () => {
    expect(time('08:00')).toBe('08:00');
    expect(time('8:00')).toBe('08:00');
    expect(time(' 8:05 ')).toBe('08:05');
    expect(time('08:00:00')).toBe('08:00');
    expect(time('21:00')).toBe('21:00');
  });

  it('SCH-12 reads AM and PM', () => {
    expect(time('8:00 AM')).toBe('08:00');
    expect(time('8:00am')).toBe('08:00');
    expect(time('1:30 PM')).toBe('13:30');
    expect(time('12:00 AM')).toBe('00:00');
    expect(time('12:30 PM')).toBe('12:30');
  });

  it('SCH-12 rejects text that is not a time, with a reason to show the user', () => {
    for (const text of [
      '8.30',
      '25:00',
      '08:60',
      'abc',
      '0830',
      '13:00 PM',
      '0:00 AM',
      '8:00:75',
    ]) {
      const parsed = parseTimeCell(text);
      expect(parsed, text).toMatchObject({ ok: false });
      expect((parsed as { reason: string }).reason.length).toBeGreaterThan(5);
    }
  });

  it('SCH-12 returns null for a blank cell so the caller decides if blank is allowed', () => {
    expect(parseTimeCell(null)).toBeNull();
    expect(parseTimeCell('')).toBeNull();
    expect(parseTimeCell('   ')).toBeNull();
    expect(parseTimeCell(undefined)).toBeNull();
  });

  it('SCH-12 returns minutes since midnight too', () => {
    expect(parseTimeCell('09:30')).toEqual({ ok: true, value: { minutes: 570, text: '09:30' } });
  });

  it('SCH-12 minutesToTime pads and never overflows an hour', () => {
    expect(minutesToTime(0)).toBe('00:00');
    expect(minutesToTime(425)).toBe('07:05');
    expect(minutesToTime(1260)).toBe('21:00');
  });
});

describe('parseDayCell (SCH-12)', () => {
  it('SCH-12 reads short and long day names in any case, with or without a dot', () => {
    expect(day('Mon')).toBe(1);
    expect(day('monday')).toBe(1);
    expect(day('TUE')).toBe(2);
    expect(day('Tues.')).toBe(2);
    expect(day('Wed')).toBe(3);
    expect(day('Thurs')).toBe(4);
    expect(day(' fri ')).toBe(5);
    expect(day('Saturday')).toBe(6);
  });

  it('SCH-12 reads 1 to 6 as number or text', () => {
    expect(day(1)).toBe(1);
    expect(day('3')).toBe(3);
    expect(day(6)).toBe(6);
  });

  it('SCH-12 refuses Sunday, 0, 8 and nonsense with a message that says what to use', () => {
    for (const value of ['Sun', 'sunday', 7, '7']) {
      const parsed = parseDayCell(value);
      expect(parsed, String(value)).toMatchObject({ ok: false });
      expect((parsed as { reason: string }).reason).toContain('Sunday');
    }
    for (const value of [0, 8, 'xyz', 'Mo']) {
      const parsed = parseDayCell(value);
      expect(parsed, String(value)).toMatchObject({ ok: false });
      expect((parsed as { reason: string }).reason).toContain('Mon to Sat');
    }
  });

  it('SCH-12 returns null for a blank cell', () => {
    expect(parseDayCell(null)).toBeNull();
    expect(parseDayCell('  ')).toBeNull();
  });
});

describe('cell text helpers (PRT-05)', () => {
  it('PRT-05 isBlank is true for null, undefined and whitespace only', () => {
    expect(isBlank(null)).toBe(true);
    expect(isBlank(undefined)).toBe(true);
    expect(isBlank('  ')).toBe(true);
    expect(isBlank(0)).toBe(false);
    expect(isBlank('a')).toBe(false);
  });

  it('PRT-05 cellText trims, prints numbers plainly and returns null when blank', () => {
    expect(cellText('  KIT26001 ')).toBe('KIT26001');
    expect(cellText(26001)).toBe('26001');
    expect(cellText('   ')).toBeNull();
    expect(cellText(null)).toBeNull();
    expect(cellText(new Date(Date.UTC(2026, 11, 14)))).toBe('2026-12-14');
  });

  it('PRT-05 displayValue keeps results JSON friendly: text, number or null', () => {
    expect(displayValue('  hi ')).toBe('hi');
    expect(displayValue(5)).toBe(5);
    expect(displayValue(null)).toBeNull();
    expect(displayValue('')).toBeNull();
    expect(displayValue(true)).toBe('TRUE');
    expect(displayValue(new Date(Date.UTC(1899, 11, 30, 8, 0)))).toBe('08:00');
    expect(displayValue(new Date(Date.UTC(2026, 11, 14)))).toBe('2026-12-14');
  });
});
