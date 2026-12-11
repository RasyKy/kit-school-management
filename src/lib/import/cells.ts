import type { CellValue } from './types';

// Reading what people really type into Excel. The same time can arrive as a time cell (a Date on
// 1899-12-30), a bare fraction of a day (0.3333), or text ("08:00", "8:00 AM"); the same day as
// "Mon", "monday" or 1. Each parser returns a result with a reason, never throws.

export type Parsed<T> = { ok: true; value: T } | { ok: false; reason: string };

const MS_PER_MINUTE = 60_000;
const MINUTES_PER_DAY = 1440;

export function isBlank(value: CellValue | undefined): boolean {
  return (
    value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
  );
}

/** The cell as trimmed text, or null when blank. Numbers print without a trailing ".0". */
export function cellText(value: CellValue | undefined): string | null {
  if (isBlank(value)) return null;
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return null;
}

export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function timeOfDayMinutes(date: Date): number {
  // exceljs returns wall-clock time as UTC, so the UTC fields are what the user saw in Excel.
  return (
    (date.getUTCHours() * 3_600_000 +
      date.getUTCMinutes() * MS_PER_MINUTE +
      date.getUTCSeconds() * 1000 +
      date.getUTCMilliseconds()) /
    MS_PER_MINUTE
  );
}

/** A value fit for `ImportRowResult.values`: text, number or null, never a Date or boolean. */
export function displayValue(value: CellValue | undefined): string | number | null {
  if (isBlank(value)) return null;
  if (typeof value === 'number') return value;
  if (value instanceof Date) {
    // Excel time cells are dates in 1899/1900; show those as a time, real dates as a date.
    return value.getUTCFullYear() <= 1900
      ? minutesToTime(Math.min(MINUTES_PER_DAY - 1, Math.round(timeOfDayMinutes(value))))
      : value.toISOString().slice(0, 10);
  }
  return cellText(value);
}

export type TimeOfDay = { minutes: number; text: string };

/**
 * A time of day from a cell. Accepts Excel time cells, fractions of a day (0.375 is 09:00),
 * "08:00", "8:00", "08:00:00" and "8:00 AM" / "1:30 PM". The result is whole minutes since midnight
 * and "HH:mm". Rounds to the nearest minute so Excel's float noise (07:59:59.9999) does not matter.
 * Returns null for a blank cell so the caller decides whether blank is allowed.
 */
export function parseTimeCell(value: CellValue | undefined): Parsed<TimeOfDay> | null {
  if (isBlank(value)) return null;

  let minutes: number;
  if (value instanceof Date) {
    minutes = Math.round(timeOfDayMinutes(value));
  } else if (typeof value === 'number') {
    if (value < 0 || value >= 1) {
      return { ok: false, reason: `"${value}" is not a time. Type it like 08:30.` };
    }
    minutes = Math.round(value * MINUTES_PER_DAY);
  } else if (typeof value === 'string') {
    const text = value.trim();
    const m = text.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?$/);
    if (!m) return { ok: false, reason: `"${text}" is not a time. Type it like 08:30.` };
    let hours = Number(m[1]);
    const mins = Number(m[2]);
    const secs = Number(m[3] ?? 0);
    const meridiem = m[4]?.toLowerCase();
    if (mins > 59 || secs > 59) return { ok: false, reason: `"${text}" is not a valid time.` };
    if (meridiem) {
      if (hours < 1 || hours > 12) return { ok: false, reason: `"${text}" is not a valid time.` };
      hours = (hours % 12) + (meridiem === 'pm' ? 12 : 0);
    }
    if (hours > 23) return { ok: false, reason: `"${text}" is not a valid time.` };
    minutes = hours * 60 + mins + (secs >= 30 ? 1 : 0);
  } else {
    return { ok: false, reason: 'Enter the time like 08:30.' };
  }

  if (minutes < 0 || minutes >= MINUTES_PER_DAY) {
    return { ok: false, reason: 'The time must be between 00:00 and 23:59.' };
  }
  return { ok: true, value: { minutes, text: minutesToTime(minutes) } };
}

const DAYS: Record<string, number> = {
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  weds: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

/** ISO weekday (1 = Monday ... 6 = Saturday) from "Mon", "monday", 1 or "1". Classes run Mon to Sat. */
export function parseDayCell(value: CellValue | undefined): Parsed<number> | null {
  if (isBlank(value)) return null;
  const text = (cellText(value) ?? '').toLowerCase();

  if (/^\d+$/.test(text)) {
    const n = Number(text);
    if (n >= 1 && n <= 6) return { ok: true, value: n };
    if (n === 7) return { ok: false, reason: 'Sunday is not a class day. Use Mon to Sat.' };
    return { ok: false, reason: `"${text}" is not a day. Use Mon to Sat or 1 to 6.` };
  }
  if (text === 'sun' || text === 'sunday') {
    return { ok: false, reason: 'Sunday is not a class day. Use Mon to Sat.' };
  }
  const day = DAYS[text.replace(/\.$/, '')];
  return day
    ? { ok: true, value: day }
    : { ok: false, reason: `"${text}" is not a day. Use Mon to Sat or 1 to 6.` };
}
