import ExcelJS from 'exceljs';

// Builds real .xlsx files in memory for the import tests, so the reader is tested against what
// Excel actually stores (time cells, formulas, hidden sheets), not against mocks.

export type TestCell =
  string | number | boolean | Date | null | { value: ExcelJS.CellValue; numFmt?: string };

export type TestSheet = { name: string; rows: TestCell[][]; hidden?: boolean };

export async function makeXlsx(sheets: TestSheet[] | TestCell[][]): Promise<Uint8Array> {
  const list: TestSheet[] =
    Array.isArray(sheets[0]) || sheets.length === 0
      ? [{ name: 'Sheet1', rows: sheets as TestCell[][] }]
      : (sheets as TestSheet[]);

  const workbook = new ExcelJS.Workbook();
  for (const sheet of list) {
    const ws = workbook.addWorksheet(sheet.name, { state: sheet.hidden ? 'hidden' : 'visible' });
    sheet.rows.forEach((cells, r) => {
      cells.forEach((cell, c) => {
        if (cell === null) return;
        const target = ws.getCell(r + 1, c + 1);
        if (typeof cell === 'object' && !(cell instanceof Date) && 'value' in cell) {
          target.value = cell.value;
          if (cell.numFmt) target.numFmt = cell.numFmt;
        } else {
          target.value = cell;
        }
      });
    });
  }
  return new Uint8Array((await workbook.xlsx.writeBuffer()) as ArrayBuffer);
}

/** A time-of-day cell the way Excel stores it: a date on 1899-12-30, formatted as hh:mm. */
export function timeCell(hours: number, minutes: number, seconds = 0, ms = 0): TestCell {
  return {
    value: new Date(Date.UTC(1899, 11, 30, hours, minutes, seconds, ms)),
    numFmt: 'hh:mm',
  };
}

export const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
