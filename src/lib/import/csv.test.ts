import { describe, expect, it } from 'vitest';
import { decodeCsv, parseCsv, sniffDelimiter } from './csv';

describe('sniffDelimiter (PRT-05)', () => {
  it('PRT-05 picks the delimiter used in the header line', () => {
    expect(sniffDelimiter('a,b,c\n1,2,3')).toBe(',');
    expect(sniffDelimiter('a;b;c\n1;2;3')).toBe(';');
    expect(sniffDelimiter('a\tb\tc\n1\t2\t3')).toBe('\t');
  });

  it('PRT-05 defaults to a comma and ignores delimiters inside quotes', () => {
    expect(sniffDelimiter('name\nBob')).toBe(',');
    expect(sniffDelimiter('"a;b;c";d,e,f\n1;2;3')).toBe(',');
  });
});

describe('parseCsv (PRT-05)', () => {
  it('PRT-05 reads records and fields', () => {
    expect(parseCsv('a,b\n1,2\n3,4\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
      ['3', '4'],
    ]);
  });

  it('PRT-05 reads Windows line endings and a missing final newline', () => {
    expect(parseCsv('a,b\r\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('PRT-05 reads quoted fields with commas, doubled quotes and line breaks', () => {
    expect(parseCsv('name,note\n"Smith, Ann","said ""hi"""\n"two\nlines",x')).toEqual([
      ['name', 'note'],
      ['Smith, Ann', 'said "hi"'],
      ['two\nlines', 'x'],
    ]);
  });

  it('PRT-05 keeps blank lines as blank records so row numbers stay right', () => {
    expect(parseCsv('a,b\n\n1,2')).toEqual([['a', 'b'], [''], ['1', '2']]);
  });

  it('PRT-05 keeps empty fields', () => {
    expect(parseCsv('a,b,c\n1,,3')).toEqual([
      ['a', 'b', 'c'],
      ['1', '', '3'],
    ]);
  });

  it('PRT-05 reads semicolon and tab files without being told', () => {
    expect(parseCsv('a;b\n1;2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('PRT-05 an empty file has no records', () => {
    expect(parseCsv('')).toEqual([]);
  });
});

describe('decodeCsv (PRT-05)', () => {
  it('PRT-05 strips the byte order mark Excel adds to "CSV UTF-8"', () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('name,email')]);
    expect(decodeCsv(bytes)).toBe('name,email');
  });

  it('PRT-05 reads UTF-8 names with accents', () => {
    expect(decodeCsv(new TextEncoder().encode('Zoë,Müller'))).toBe('Zoë,Müller');
  });

  it('PRT-05 falls back to Windows-1252 for older Excel exports', () => {
    // "é" is the single byte 0xE9 in Windows-1252 and is not valid UTF-8 on its own.
    expect(decodeCsv(new Uint8Array([0x4a, 0x6f, 0x73, 0xe9]))).toBe('José');
  });
});
