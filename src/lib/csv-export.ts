// Writing a CSV file people will open in Excel. Two things matter:
// - quoting: a field with a comma, quote or line break is wrapped in quotes, quotes are doubled;
// - formula injection: Excel runs a cell that starts with = + - @ (or a tab or carriage return) as a
//   formula. Names and emails come from uploaded files, so such a cell gets a leading apostrophe,
//   which Excel shows as plain text.

const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: string | number | null | undefined): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Header row plus data rows, CRLF line endings, and a byte order mark so Excel reads UTF-8 names. */
export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(','));
  return `﻿${lines.join('\r\n')}\r\n`;
}
