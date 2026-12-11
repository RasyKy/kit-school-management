import ExcelJS from 'exceljs';
import { isBlank } from './cells';
import { decodeCsv, parseCsv } from './csv';
import { ImportFileError } from './errors';
import {
  MAX_IMPORT_BYTES,
  MAX_IMPORT_ROWS,
  type CellValue,
  type ColumnSpec,
  type ImportInput,
  type RawRow,
  type ReadOptions,
  type TableRead,
} from './types';

// Reads an uploaded .xlsx or .csv into rows keyed by column. File-level problems throw
// ImportFileError; problems inside a row are left for the caller to report per row.

type Grid = CellValue[][];

const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04]; // every .xlsx is a zip file

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
}

function detectFormat(input: ImportInput): 'xlsx' | 'csv' {
  const ext = extensionOf(input.name);
  const isZip = ZIP_MAGIC.every((byte, i) => input.bytes[i] === byte);
  if (ext === 'xls') {
    throw new ImportFileError(
      'Old .xls files are not supported. Save the file as .xlsx and try again.',
    );
  }
  if (isZip) return 'xlsx';
  if (ext === 'xlsx') throw new ImportFileError('This is not a valid Excel (.xlsx) file.');
  if (ext === 'csv') return 'csv';
  throw new ImportFileError('Upload an .xlsx (Excel) or .csv file.');
}

/** Excel wraps some values: formulas ({ result }), rich text, hyperlinks, errors. Unwrap to a plain value. */
function unwrap(value: unknown): CellValue {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
    return value;
  if (value instanceof Date) return value;
  if (typeof value === 'object') {
    const v = value as Record<string, unknown>;
    if ('result' in v) return unwrap(v.result);
    if (Array.isArray(v.richText)) {
      return v.richText.map((part) => String((part as { text?: unknown }).text ?? '')).join('');
    }
    if ('error' in v) return String(v.error);
    if ('text' in v) return unwrap(v.text);
  }
  return null;
}

function rowIsBlank(cells: CellValue[]): boolean {
  return cells.every(isBlank);
}

async function readXlsxGrid(bytes: Uint8Array, maxRows: number): Promise<Grid> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(
      Buffer.from(bytes) as unknown as Parameters<typeof workbook.xlsx.load>[0],
    );
  } catch {
    throw new ImportFileError('This is not a valid Excel (.xlsx) file.');
  }
  const sheet = workbook.worksheets.find((s) => s.state === 'visible') ?? workbook.worksheets[0];
  if (!sheet) throw new ImportFileError('The Excel file has no sheets.');

  const columnCount = Math.min(sheet.columnCount, 200);
  const grid: Grid = [];
  let filled = 0;
  for (let n = 1; n <= sheet.rowCount; n++) {
    const row = sheet.getRow(n);
    const cells: CellValue[] = [];
    for (let c = 1; c <= columnCount; c++) cells.push(unwrap(row.getCell(c).value));
    grid.push(cells);
    // Stop early: a sheet formatted down to row 1,048,576 would otherwise be read in full.
    if (!rowIsBlank(cells) && ++filled > maxRows + 1) {
      throw new ImportFileError(
        `The file has more than ${maxRows} rows. Split it into smaller files.`,
      );
    }
  }
  return grid;
}

function readCsvGrid(bytes: Uint8Array, maxRows: number): Grid {
  const grid: Grid = parseCsv(decodeCsv(bytes)).map((record) =>
    record.map((field) => (field.trim() === '' ? null : field.trim())),
  );
  if (grid.filter((cells) => !rowIsBlank(cells)).length > maxRows + 1) {
    throw new ImportFileError(
      `The file has more than ${maxRows} rows. Split it into smaller files.`,
    );
  }
  return grid;
}

/** "Course Code", "course_code" and "COURSECODE" all become "coursecode". */
export function normalizeHeader(text: string): string {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function tableFromGrid(
  grid: Grid,
  format: 'xlsx' | 'csv',
  columns: ColumnSpec[],
  maxRows: number,
): TableRead {
  const headerAt = grid.findIndex((cells) => !rowIsBlank(cells));
  if (headerAt < 0) throw new ImportFileError('The file is empty: there is no header row.');
  const header = grid[headerAt]!;

  // Which sheet column holds which expected column.
  const indexByKey = new Map<string, number>();
  const used = new Set<number>();
  const duplicates: string[] = [];
  for (const spec of columns) {
    const names = new Set([spec.header, spec.key, ...(spec.aliases ?? [])].map(normalizeHeader));
    const matches = header
      .map((cell, i) => ({ cell, i }))
      .filter(({ cell }) => !isBlank(cell) && names.has(normalizeHeader(String(cell))));
    if (matches.length > 1) duplicates.push(spec.header);
    if (matches.length >= 1) {
      indexByKey.set(spec.key, matches[0]!.i);
      for (const m of matches) used.add(m.i);
    }
  }

  const expected = columns.map((c) => c.header);
  if (indexByKey.size === 0) {
    throw new ImportFileError(
      `None of the expected columns were found in the first row. It must contain: ${expected.join(', ')}. Download the template and use its header row.`,
    );
  }
  if (duplicates.length > 0) {
    throw new ImportFileError(
      `The column ${duplicates.map((d) => `"${d}"`).join(', ')} appears more than once in the header row.`,
    );
  }
  const missing = columns.filter((c) => c.required && !indexByKey.has(c.key)).map((c) => c.header);
  if (missing.length > 0) {
    throw new ImportFileError(
      `Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. The first row must contain: ${expected.join(', ')}.`,
    );
  }

  const ignoredColumns = header
    .map((cell, i) => ({ cell, i }))
    .filter(({ cell, i }) => !isBlank(cell) && !used.has(i))
    .map(({ cell }) => String(cell).trim());

  const rows: RawRow[] = [];
  for (let r = headerAt + 1; r < grid.length; r++) {
    const source = grid[r]!;
    const cells: Record<string, CellValue> = {};
    for (const spec of columns) {
      const index = indexByKey.get(spec.key);
      const raw = index === undefined ? null : (source[index] ?? null);
      cells[spec.key] = typeof raw === 'string' ? (raw.trim() === '' ? null : raw.trim()) : raw;
    }
    if (Object.values(cells).every(isBlank)) continue; // blank row: skipped, but still counted below
    rows.push({ row: r - headerAt, cells });
  }

  if (rows.length > maxRows) {
    throw new ImportFileError(
      `The file has ${rows.length} rows; the limit is ${maxRows}. Split it into smaller files.`,
    );
  }
  return { format, rows, ignoredColumns };
}

/**
 * Reads the upload. `columns` says which headers to look for; extra columns are ignored and
 * reported. Row numbers match the sheet: row 1 is the first line under the header, and blank
 * lines in between still count.
 */
export async function readTable(
  input: ImportInput,
  columns: ColumnSpec[],
  options: ReadOptions = {},
): Promise<TableRead> {
  const maxBytes = options.maxBytes ?? MAX_IMPORT_BYTES;
  const maxRows = options.maxRows ?? MAX_IMPORT_ROWS;

  if (input.bytes.length === 0) throw new ImportFileError('The file is empty.');
  if (input.bytes.length > maxBytes) {
    throw new ImportFileError(
      `The file is larger than ${Math.round(maxBytes / (1024 * 1024))} MB.`,
    );
  }

  const format = detectFormat(input);
  const grid =
    format === 'xlsx'
      ? await readXlsxGrid(input.bytes, maxRows)
      : readCsvGrid(input.bytes, maxRows);
  return tableFromGrid(grid, format, columns, maxRows);
}
