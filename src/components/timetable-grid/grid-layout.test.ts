import { describe, expect, it } from 'vitest';
import {
  colourIndex,
  fitsGrid,
  hourLabels,
  layoutDay,
  layoutWeek,
  SLOT_COUNT,
  toMinutes,
  type TimetableEntry,
} from './grid-layout';

function entry(over: Partial<TimetableEntry> & { sessionId: string }): TimetableEntry {
  return {
    day: 1,
    start: '09:00',
    end: '10:30',
    course: { code: 'SE301', title: 'Software Architecture' },
    section: { id: 's1', code: 'SE301-A', courseTitle: 'Software Architecture' },
    room: { id: 'r1', code: 'B201' },
    teacher: { id: 't1', name: 'Dara Sok' },
    ...over,
  };
}

describe('grid constants (SCH-07)', () => {
  it('SCH-07 covers 07:00 to 21:00 in 15-minute rows: 56 rows', () => {
    expect(SLOT_COUNT).toBe(56);
    expect(toMinutes('07:00')).toBe(420);
    expect(toMinutes('21:00')).toBe(1260);
  });

  it('SCH-07 has an hour label every four rows from 07:00 to 20:00', () => {
    const labels = hourLabels();
    expect(labels).toHaveLength(14);
    expect(labels[0]).toEqual({ label: '07:00', row: 1 });
    expect(labels[1]).toEqual({ label: '08:00', row: 5 });
    expect(labels.at(-1)).toEqual({ label: '20:00', row: 53 });
  });
});

describe('layoutDay (SCH-07 to SCH-09)', () => {
  it('SCH-07 puts a 09:00 to 10:30 class on row 9 and makes it six rows tall', () => {
    const { placed, lanes } = layoutDay([entry({ sessionId: 'a' })]);
    expect(lanes).toBe(1);
    expect(placed[0]).toMatchObject({ row: 9, span: 6, lane: 0 });
  });

  it('SCH-07 a class at the very start and the very end of the day fits', () => {
    const { placed } = layoutDay([
      entry({ sessionId: 'a', start: '07:00', end: '07:15' }),
      entry({ sessionId: 'b', start: '20:45', end: '21:00' }),
    ]);
    expect(placed.map((p) => [p.row, p.span])).toEqual([
      [1, 1],
      [56, 1],
    ]);
  });

  it('SCH-09 classes one after the other share a single lane', () => {
    const { placed, lanes } = layoutDay([
      entry({ sessionId: 'a', start: '09:00', end: '10:00' }),
      entry({ sessionId: 'b', start: '10:00', end: '11:00' }),
    ]);
    expect(lanes).toBe(1);
    expect(placed.map((p) => p.lane)).toEqual([0, 0]);
  });

  it('SCH-09 overlapping classes sit side by side, none hides another', () => {
    const { placed, lanes } = layoutDay([
      entry({ sessionId: 'a', start: '09:00', end: '10:30' }),
      entry({ sessionId: 'b', start: '10:00', end: '11:00' }),
      entry({ sessionId: 'c', start: '10:15', end: '10:45' }),
    ]);
    expect(lanes).toBe(3);
    expect(new Set(placed.map((p) => p.lane)).size).toBe(3);
  });

  it('SCH-07 gives the same order whatever order the API sends', () => {
    const list = [
      entry({ sessionId: 'b', start: '10:00', end: '11:00' }),
      entry({ sessionId: 'a', start: '09:00', end: '10:00' }),
    ];
    expect(layoutDay(list).placed.map((p) => p.entry.sessionId)).toEqual(['a', 'b']);
    expect(layoutDay([...list].reverse()).placed.map((p) => p.entry.sessionId)).toEqual(['a', 'b']);
  });

  it('SCH-07 an empty day has one lane and nothing placed', () => {
    expect(layoutDay([])).toEqual({ placed: [], lanes: 1 });
  });
});

describe('layoutWeek and fitsGrid (SCH-08)', () => {
  it('SCH-08 splits entries by day, Monday to Saturday', () => {
    const week = layoutWeek([
      entry({ sessionId: 'a', day: 1 }),
      entry({ sessionId: 'b', day: 6 }),
      entry({ sessionId: 'c', day: 6, start: '13:00', end: '14:00' }),
    ]);
    expect(week.days[1].placed).toHaveLength(1);
    expect(week.days[6].placed).toHaveLength(2);
    expect(week.days[3].placed).toHaveLength(0);
    expect(week.outside).toBe(0);
  });

  it('SCH-08 counts, and does not draw, a Sunday class or one outside 07:00 to 21:00', () => {
    const week = layoutWeek([
      entry({ sessionId: 'sun', day: 7 }),
      entry({ sessionId: 'early', start: '06:45', end: '08:00' }),
      entry({ sessionId: 'late', start: '20:00', end: '21:15' }),
      entry({ sessionId: 'ok' }),
    ]);
    expect(week.outside).toBe(3);
    expect(week.days[1].placed.map((p) => p.entry.sessionId)).toEqual(['ok']);
  });

  it('SCH-08 a class that ends before it starts is not drawn', () => {
    expect(fitsGrid(entry({ sessionId: 'x', start: '10:00', end: '09:00' }))).toBe(false);
    expect(fitsGrid(entry({ sessionId: 'y', start: '10:00', end: '10:00' }))).toBe(false);
  });
});

describe('colourIndex (NFR-10)', () => {
  it('NFR-10 the same course always gets the same colour, within the five colours', () => {
    expect(colourIndex('SE301')).toBe(colourIndex('SE301'));
    for (const code of ['SE301', 'TM101', 'MATH2', 'A', '']) {
      const index = colourIndex(code);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(5);
    }
  });
});
