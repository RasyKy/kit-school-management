import { describe, expect, it } from 'vitest';
import { bytes, makeXlsx, timeCell } from '../../../tests/xlsx-helpers';
import { parseTimeCell } from './cells';
import { ImportFileError } from './errors';
import { readTable } from './read';
import type { ColumnSpec } from './types';

const col = (key: string, required: boolean, aliases?: string[]): ColumnSpec => ({
  key,
  header: key,
  required,
  aliases,
  description: `The ${key}.`,
  example: 'x',
});
const columns: ColumnSpec[] = [
  col('courseCode', true),
  col('day', true, ['weekday']),
  col('start', true),
  col('end', true),
  col('cohort', false),
];
const header = ['courseCode', 'day', 'start', 'end', 'cohort'];

const read = async (name: string, data: Uint8Array, options?: Parameters<typeof readTable>[2]) =>
  readTable({ name, bytes: data }, columns, options);

async function fileError(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (err) {
    expect(err).toBeInstanceOf(ImportFileError);
    return (err as ImportFileError).message;
  }
  throw new Error('expected an ImportFileError');
}

describe('readTable: Excel files (SCH-12)', () => {
  it('SCH-12 reads rows keyed by column, with Excel time cells and 08:00 text side by side', async () => {
    const file = await makeXlsx([
      header,
      ['SE301', 'Mon', timeCell(8, 0), timeCell(9, 30), 'SE Year 4'],
      ['IT205', 'Tue', '09:00', '10:30', null],
    ]);
    const table = await read('timetable.xlsx', file);

    expect(table.format).toBe('xlsx');
    expect(table.rows).toHaveLength(2);
    expect(table.rows[0]).toMatchObject({
      row: 1,
      cells: { courseCode: 'SE301', day: 'Mon', cohort: 'SE Year 4' },
    });
    // The time cell arrives as a Date; the text cell as a string. Both parse to the same kind of answer.
    expect(table.rows[0]!.cells.start).toBeInstanceOf(Date);
    expect(parseTimeCell(table.rows[0]!.cells.start)).toEqual({
      ok: true,
      value: { minutes: 480, text: '08:00' },
    });
    expect(parseTimeCell(table.rows[0]!.cells.end)).toEqual({
      ok: true,
      value: { minutes: 570, text: '09:30' },
    });
    expect(table.rows[1]!.cells.start).toBe('09:00');
    expect(parseTimeCell(table.rows[1]!.cells.start)).toEqual({
      ok: true,
      value: { minutes: 540, text: '09:00' },
    });
    expect(table.rows[1]!.cells.cohort).toBeNull();
  });

  it('SCH-12 reads a time stored as a plain fraction of a day (General format)', async () => {
    const file = await makeXlsx([header, ['SE301', 'Mon', 1 / 3, 0.375, null]]);
    const { rows } = await read('t.xlsx', file);
    expect(parseTimeCell(rows[0]!.cells.start)).toEqual({
      ok: true,
      value: { minutes: 480, text: '08:00' },
    });
    expect(parseTimeCell(rows[0]!.cells.end)).toEqual({
      ok: true,
      value: { minutes: 540, text: '09:00' },
    });
  });

  it("SCH-12 survives Excel's float noise in a time cell (07:59:59.999)", async () => {
    const file = await makeXlsx([
      header,
      ['SE301', 'Mon', timeCell(7, 59, 59, 999), timeCell(9, 0), null],
    ]);
    const { rows } = await read('t.xlsx', file);
    expect(parseTimeCell(rows[0]!.cells.start)).toMatchObject({
      ok: true,
      value: { text: '08:00' },
    });
  });

  it('SCH-12 unwraps formulas and rich text to plain values', async () => {
    const file = await makeXlsx([
      header,
      [
        { value: { formula: '"SE"&"301"', result: 'SE301' } },
        { value: { richText: [{ text: 'Mo' }, { text: 'n' }] } },
        '08:00',
        '09:00',
        null,
      ],
    ]);
    const { rows } = await read('t.xlsx', file);
    expect(rows[0]!.cells).toMatchObject({ courseCode: 'SE301', day: 'Mon' });
  });

  it('SCH-12 reads the first visible sheet', async () => {
    const file = await makeXlsx([
      { name: 'Hidden', hidden: true, rows: [['nonsense']] },
      { name: 'Timetable', rows: [header, ['SE301', 'Mon', '08:00', '09:00', null]] },
    ]);
    const { rows } = await read('t.xlsx', file);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.cells.courseCode).toBe('SE301');
  });

  it('SCH-12 is not fooled by the file name: a zip with a .csv name is read as Excel', async () => {
    const file = await makeXlsx([header, ['SE301', 'Mon', '08:00', '09:00', null]]);
    const table = await read('renamed.csv', file);
    expect(table.format).toBe('xlsx');
    expect(table.rows).toHaveLength(1);
  });
});

describe('readTable: headers (PRT-05, SCH-12)', () => {
  it('SCH-12 matches headers ignoring case, spaces, punctuation and aliases', async () => {
    const file = await makeXlsx([
      [' Course Code ', 'WEEKDAY', 'START', 'End_', 'Cohort'],
      ['SE301', 'Mon', '08:00', '09:00', 'SE Year 4'],
    ]);
    const { rows, ignoredColumns } = await read('t.xlsx', file);
    expect(rows[0]!.cells).toMatchObject({
      courseCode: 'SE301',
      day: 'Mon',
      start: '08:00',
      end: '09:00',
    });
    expect(ignoredColumns).toEqual([]);
  });

  it('SCH-12 ignores extra columns and reports them', async () => {
    const file = await makeXlsx([
      [...header, 'Notes', 'Internal ID'],
      ['SE301', 'Mon', '08:00', '09:00', null, 'hello', 7],
    ]);
    const { rows, ignoredColumns } = await read('t.xlsx', file);
    expect(rows).toHaveLength(1);
    expect(ignoredColumns).toEqual(['Notes', 'Internal ID']);
  });

  it('SCH-12 an optional column may be missing from the file entirely', async () => {
    const file = await makeXlsx([
      ['courseCode', 'day', 'start', 'end'],
      ['SE301', 'Mon', '08:00', '09:00'],
    ]);
    const { rows } = await read('t.xlsx', file);
    expect(rows[0]!.cells.cohort).toBeNull();
  });

  it('SCH-12 wrong headers: names the missing required columns and lists the expected ones', async () => {
    const file = await makeXlsx([
      ['courseCode', 'day', 'start'],
      ['SE301', 'Mon', '08:00'],
    ]);
    const message = await fileError(read('t.xlsx', file));
    expect(message).toContain('Missing column: end');
    expect(message).toContain('courseCode, day, start, end, cohort');
  });

  it('SCH-12 wrong headers: several missing columns are all named', async () => {
    const file = await makeXlsx([
      ['courseCode', 'day'],
      ['SE301', 'Mon'],
    ]);
    const message = await fileError(read('t.xlsx', file));
    expect(message).toContain('Missing columns: start, end');
  });

  it('PRT-05 wrong headers: a file with none of the expected columns points at the template', async () => {
    const file = await makeXlsx([
      ['Name', 'Phone'],
      ['Ann', '012'],
    ]);
    const message = await fileError(read('t.xlsx', file));
    expect(message).toContain('None of the expected columns');
    expect(message).toContain('Download the template');
  });

  it('SCH-12 a column that appears twice is refused instead of silently using one', async () => {
    const file = await makeXlsx([
      ['courseCode', 'day', 'start', 'end', 'Day'],
      ['SE301', 'Mon', '08:00', '09:00', 'Tue'],
    ]);
    const message = await fileError(read('t.xlsx', file));
    expect(message).toContain('"day" appears more than once');
  });

  it('SCH-12 the header may sit below blank lines, and row numbers count from it', async () => {
    const file = await makeXlsx([[], [], header, ['SE301', 'Mon', '08:00', '09:00', null]]);
    const { rows } = await read('t.xlsx', file);
    expect(rows[0]!.row).toBe(1);
  });

  it('SCH-12 a file with no cells at all has no header row', async () => {
    const message = await fileError(read('t.xlsx', await makeXlsx([[]])));
    expect(message).toContain('no header row');
  });
});

describe('readTable: blank rows (PRT-05, SCH-12)', () => {
  it('SCH-12 skips blank and whitespace-only rows but keeps row numbers matching the sheet', async () => {
    const file = await makeXlsx([
      header,
      ['SE301', 'Mon', '08:00', '09:00', null],
      [],
      ['   ', '', null, ' ', null],
      ['IT205', 'Tue', '09:00', '10:00', null],
      [],
    ]);
    const { rows } = await read('t.xlsx', file);
    expect(rows.map((r) => r.row)).toEqual([1, 4]);
    expect(rows.map((r) => r.cells.courseCode)).toEqual(['SE301', 'IT205']);
  });

  it('PRT-05 whitespace-only cells become null and other text is trimmed', async () => {
    const file = await makeXlsx([header, ['  SE301 ', 'Mon', '08:00', '09:00', '   ']]);
    const { rows } = await read('t.xlsx', file);
    expect(rows[0]!.cells.courseCode).toBe('SE301');
    expect(rows[0]!.cells.cohort).toBeNull();
  });

  it('PRT-05 a header-only file has no rows (not an error)', async () => {
    const { rows } = await read('t.xlsx', await makeXlsx([header]));
    expect(rows).toEqual([]);
  });

  it('PRT-05 a row with data only in ignored columns counts as blank', async () => {
    const file = await makeXlsx([
      [...header, 'Notes'],
      [null, null, null, null, null, 'just a note'],
    ]);
    const { rows } = await read('t.xlsx', file);
    expect(rows).toEqual([]);
  });
});

describe('readTable: CSV files (PRT-05)', () => {
  const csv = (text: string) => bytes(text);

  it('PRT-05 reads a comma CSV, keeping 08:00 as text', async () => {
    const table = await read(
      't.csv',
      csv('courseCode,day,start,end,cohort\nSE301,Mon,08:00,09:30,SE Year 4\n'),
    );
    expect(table.format).toBe('csv');
    expect(table.rows[0]!.cells).toMatchObject({
      courseCode: 'SE301',
      start: '08:00',
      end: '09:30',
    });
    expect(parseTimeCell(table.rows[0]!.cells.start)).toMatchObject({
      ok: true,
      value: { text: '08:00' },
    });
  });

  it('PRT-05 reads a semicolon CSV with a byte order mark and Windows line endings', async () => {
    const text = '﻿courseCode;day;start;end\r\nSE301;Mon;08:00;09:00\r\n';
    const table = await read('t.csv', csv(text));
    expect(table.rows[0]!.cells).toMatchObject({ courseCode: 'SE301', day: 'Mon' });
  });

  it('PRT-05 reads quoted fields and keeps blank lines out of the rows but in the numbering', async () => {
    const text =
      'courseCode,day,start,end,cohort\n"SE301",Mon,08:00,09:00,"SE, Year 4"\n\n\nIT205,Tue,09:00,10:00,\n';
    const { rows } = await read('t.csv', csv(text));
    expect(rows.map((r) => r.row)).toEqual([1, 4]);
    expect(rows[0]!.cells.cohort).toBe('SE, Year 4');
  });

  it('PRT-05 an empty CSV is refused', async () => {
    expect(await fileError(read('t.csv', csv('')))).toContain('empty');
  });

  it('PRT-05 wrong CSV headers are refused with the same message as Excel', async () => {
    const message = await fileError(read('t.csv', csv('a,b,c\n1,2,3\n')));
    expect(message).toContain('None of the expected columns');
  });
});

describe('readTable: whole-file checks (PRT-05, SCH-12)', () => {
  it('PRT-05 refuses an empty upload', async () => {
    expect(await fileError(read('t.xlsx', new Uint8Array()))).toContain('empty');
  });

  it('PRT-05 refuses a file over the size limit', async () => {
    const file = await makeXlsx([header, ['SE301', 'Mon', '08:00', '09:00', null]]);
    expect(await fileError(read('t.xlsx', file, { maxBytes: 100 }))).toContain('larger than');
  });

  it('PRT-05 refuses old .xls files and tells the user what to do', async () => {
    const message = await fileError(read('old.xls', bytes('anything')));
    expect(message).toContain('.xls');
    expect(message).toContain('Save the file as .xlsx');
  });

  it('PRT-05 refuses other file types', async () => {
    for (const name of ['notes.txt', 'plan.pdf', 'noextension']) {
      expect(await fileError(read(name, bytes('a,b')))).toContain('.xlsx (Excel) or .csv');
    }
  });

  it('PRT-05 refuses a .xlsx that is not a zip, and a zip that is not a workbook', async () => {
    expect(await fileError(read('t.xlsx', bytes('plain text')))).toContain('not a valid Excel');
    const fakeZip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5, 6]);
    expect(await fileError(read('t.xlsx', fakeZip))).toContain('not a valid Excel');
  });

  it('SCH-12 refuses more rows than the limit, for Excel and CSV', async () => {
    const rows = [1, 2, 3].map((n) => ['SE301', 'Mon', `0${n}:00`, `0${n}:30`, null]);
    const xlsx = await makeXlsx([header, ...rows]);
    expect(await fileError(read('t.xlsx', xlsx, { maxRows: 2 }))).toContain('more than 2 rows');
    const csv = bytes(`${header.join(',')}\n${rows.map((r) => r.join(',')).join('\n')}\n`);
    expect(await fileError(read('t.csv', csv, { maxRows: 2 }))).toContain('more than 2 rows');
  });

  it('SCH-12 accepts exactly the row limit', async () => {
    const rows = [1, 2].map((n) => ['SE301', 'Mon', `0${n}:00`, `0${n}:30`, null]);
    const { rows: read2 } = await read('t.xlsx', await makeXlsx([header, ...rows]), { maxRows: 2 });
    expect(read2).toHaveLength(2);
  });
});
