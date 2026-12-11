import { describe, expect, it } from 'vitest';
import { buildImportResult, errorRow, okRow } from './result';

describe('okRow and errorRow (PRT-05, SCH-12)', () => {
  it('PRT-05 an ok row has status ok, no errors and JSON friendly values', () => {
    const row = okRow(3, {
      name: '  Sok Dara ',
      start: new Date(Date.UTC(1899, 11, 30, 8, 0)),
      capacity: 40,
      cohort: null,
    });
    expect(row).toEqual({
      row: 3,
      status: 'ok',
      errors: [],
      values: { name: 'Sok Dara', start: '08:00', capacity: 40, cohort: null },
    });
  });

  it('SCH-12 an ok row can carry warnings (a room over capacity) and omits the field when there are none', () => {
    expect(okRow(1, {}, ['B201 holds 30 but 35 students are enrolled.']).warnings).toEqual([
      'B201 holds 30 but 35 students are enrolled.',
    ]);
    expect('warnings' in okRow(1, {})).toBe(false);
  });

  it('PRT-05 an error row keeps every reason, not just the first', () => {
    const row = errorRow(2, { email: 'nope' }, [
      'The email is not valid.',
      'The cohort does not exist.',
    ]);
    expect(row).toMatchObject({
      row: 2,
      status: 'error',
      errors: ['The email is not valid.', 'The cohort does not exist.'],
      values: { email: 'nope' },
    });
  });
});

describe('buildImportResult (PRT-05, SCH-12)', () => {
  const rows = [
    okRow(1, { a: 'x' }),
    errorRow(2, { a: 'y' }, ['bad one', 'bad two']),
    okRow(4, { a: 'z' }),
  ];

  it('PRT-05 a dry run saves nothing: created is 0 even if a caller passes a number', () => {
    const result = buildImportResult(rows, { dryRun: true, created: 2 });
    expect(result).toMatchObject({ dryRun: true, total: 3, created: 0, skipped: 1 });
  });

  it('PRT-05 a real run reports how many rows were saved', () => {
    const result = buildImportResult(rows, { dryRun: false, created: 2 });
    expect(result).toMatchObject({ dryRun: false, total: 3, created: 2, skipped: 1 });
  });

  it('PRT-05 keeps the v1.0 report shape: errors lists one entry per message with the row number', () => {
    const result = buildImportResult(rows, { dryRun: true, created: 0 });
    expect(result.errors).toEqual([
      { row: 2, message: 'bad one' },
      { row: 2, message: 'bad two' },
    ]);
    expect(result.rows).toBe(rows);
  });

  it('PRT-05 an empty file gives an empty result', () => {
    expect(buildImportResult([], { dryRun: false, created: 0 })).toEqual({
      dryRun: false,
      total: 0,
      created: 0,
      skipped: 0,
      errors: [],
      rows: [],
    });
  });
});
