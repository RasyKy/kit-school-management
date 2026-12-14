import type { components } from '@/lib/api/schema';

// Pure layout rules of the weekly timetable grid (D-02, SCH-07 to SCH-09). No React, no dates from
// the clock, so every rule is unit-tested. Times are "HH:mm" on the 15-minute grid, days are ISO
// weekdays (1 = Monday), exactly as in docs/openapi.yaml `TimetableEntry`.

export type TimetableEntry = components['schemas']['TimetableEntry'];

export const GRID_START_MINUTES = 7 * 60;
export const GRID_END_MINUTES = 21 * 60;
export const SLOT_MINUTES = 15;
export const SLOT_COUNT = (GRID_END_MINUTES - GRID_START_MINUTES) / SLOT_MINUTES; // 56
export const SLOTS_PER_HOUR = 60 / SLOT_MINUTES;
export const DAYS = [1, 2, 3, 4, 5, 6] as const; // Monday to Saturday
export type Day = (typeof DAYS)[number];

export function toMinutes(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function isGridDay(day: number): day is Day {
  return (DAYS as readonly number[]).includes(day);
}

/** The hour labels down the left side: 07:00, 08:00, ... 20:00, each with the row it starts on. */
export function hourLabels(): { label: string; row: number }[] {
  const labels: { label: string; row: number }[] = [];
  for (let minutes = GRID_START_MINUTES; minutes < GRID_END_MINUTES; minutes += 60) {
    labels.push({
      label: `${String(minutes / 60).padStart(2, '0')}:00`,
      row: (minutes - GRID_START_MINUTES) / SLOT_MINUTES + 1,
    });
  }
  return labels;
}

export type PlacedEntry = {
  entry: TimetableEntry;
  /** First grid row (1-based). */
  row: number;
  /** How many 15-minute rows it covers. */
  span: number;
  /** Side-by-side column (0-based) when classes overlap in time. */
  lane: number;
};

export type DayLayout = { placed: PlacedEntry[]; lanes: number };

/** Can this entry be drawn inside Mon to Sat, 07:00 to 21:00? */
export function fitsGrid(entry: TimetableEntry): boolean {
  const start = toMinutes(entry.start);
  const end = toMinutes(entry.end);
  return (
    isGridDay(entry.day) && start >= GRID_START_MINUTES && end <= GRID_END_MINUTES && end > start
  );
}

/**
 * Places the entries of ONE day. Entries that overlap in time (a clash, or two groups sharing a
 * student) sit side by side in separate lanes instead of hiding each other.
 */
export function layoutDay(entries: readonly TimetableEntry[]): DayLayout {
  const sorted = [...entries].sort(
    (a, b) =>
      toMinutes(a.start) - toMinutes(b.start) ||
      toMinutes(a.end) - toMinutes(b.end) ||
      a.sessionId.localeCompare(b.sessionId),
  );
  const laneEnds: number[] = []; // when each lane becomes free
  const placed: PlacedEntry[] = sorted.map((entry) => {
    const start = toMinutes(entry.start);
    const end = toMinutes(entry.end);
    let lane = laneEnds.findIndex((freeAt) => freeAt <= start);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = end;
    return {
      entry,
      row: (start - GRID_START_MINUTES) / SLOT_MINUTES + 1,
      span: (end - start) / SLOT_MINUTES,
      lane,
    };
  });
  return { placed, lanes: Math.max(1, laneEnds.length) };
}

export type WeekLayout = {
  days: Record<Day, DayLayout>;
  /** Entries that cannot be drawn: Sunday, or outside 07:00 to 21:00. Shown as a note, never dropped silently. */
  outside: number;
};

export function layoutWeek(entries: readonly TimetableEntry[]): WeekLayout {
  const byDay = new Map<Day, TimetableEntry[]>(DAYS.map((day) => [day, []]));
  let outside = 0;
  for (const entry of entries) {
    if (fitsGrid(entry)) byDay.get(entry.day as Day)!.push(entry);
    else outside += 1;
  }
  const days = Object.fromEntries(DAYS.map((day) => [day, layoutDay(byDay.get(day)!)])) as Record<
    Day,
    DayLayout
  >;
  return { days, outside };
}

/** Which of the five colours a course gets: the same course code always has the same colour. */
export function colourIndex(courseCode: string, colours = 5): number {
  let sum = 0;
  for (const char of courseCode) sum += char.charCodeAt(0);
  return sum % colours;
}
