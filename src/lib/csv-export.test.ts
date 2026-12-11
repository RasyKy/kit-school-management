import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from '@/lib/csv-export';

describe('csvCell (PRT-05)', () => {
  it('PRT-05 leaves plain text and numbers alone and writes null as empty', () => {
    expect(csvCell('Sok Dara')).toBe('Sok Dara');
    expect(csvCell(42)).toBe('42');
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
  });

  it('PRT-05 quotes fields with commas, quotes and line breaks, doubling the quotes', () => {
    expect(csvCell('Smith, Ann')).toBe('"Smith, Ann"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
  });

  it('PRT-05 defuses spreadsheet formulas with a leading apostrophe', () => {
    for (const evil of ['=1+1', '+SUM(A1)', '-2+3', '@cmd', '=HYPERLINK("http://x","y")']) {
      expect(csvCell(evil).replace(/^"/, '')).toMatch(/^'/);
    }
    expect(csvCell('=1+1')).toBe("'=1+1");
  });

  it('PRT-05 does not touch a dash or equals sign in the middle of text', () => {
    expect(csvCell('a-b')).toBe('a-b');
    expect(csvCell('x=y')).toBe('x=y');
  });
});

describe('toCsv (PRT-05)', () => {
  it('PRT-05 writes a header, rows, CRLF line ends and a byte order mark', () => {
    const csv = toCsv(
      ['name', 'email'],
      [
        ['Ann', 'ann@kit.example'],
        ['Bo, B', null],
      ],
    );
    expect(csv).toBe('﻿name,email\r\nAnn,ann@kit.example\r\n"Bo, B",\r\n');
  });

  it('PRT-05 a file with no rows is just the header', () => {
    expect(toCsv(['a'], [])).toBe('﻿a\r\n');
  });
});
