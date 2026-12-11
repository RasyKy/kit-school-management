import type { components } from '@/lib/api/schema';

// Types of the Excel / CSV import library (docs/openapi.yaml v1.1, PRT-05 and SCH-12).
// Row results use the generated API types, never hand-written copies.

export type ImportRowResult = components['schemas']['ImportRowResult'];
export type ImportResult = components['schemas']['ImportResult'];

/** What a cell holds after Excel's wrappers (formulas, rich text, hyperlinks) are removed. */
export type CellValue = string | number | boolean | Date | null;

/** One expected column of an import file. */
export type ColumnSpec = {
  /** Key used in code and in `values`, for example "courseCode". */
  key: string;
  /** Header shown in the template, for example "courseCode". */
  header: string;
  required: boolean;
  /** Other spellings accepted in the file's header row, matched case-insensitively. */
  aliases?: string[];
  /** One line for the Instructions sheet and the header note in the template. */
  description: string;
  /** A realistic made-up value for the Instructions sheet. */
  example: string;
  /** If set, the template gives the column a dropdown with exactly these values. */
  options?: string[];
};

/** A data row as read from the file, keyed by `ColumnSpec.key`. Blank cells are `null`. */
export type RawRow = {
  /** 1-based data row, header excluded, blank rows counted (so it matches the sheet). */
  row: number;
  cells: Record<string, CellValue>;
};

export type TableRead = {
  format: 'xlsx' | 'csv';
  rows: RawRow[];
  /** Header cells of the file that match no expected column; they are ignored. */
  ignoredColumns: string[];
};

export type ReadOptions = {
  maxBytes?: number;
  maxRows?: number;
};

/** The uploaded file: its name (for the extension) and its bytes. */
export type ImportInput = {
  name: string;
  bytes: Uint8Array;
};

export type TemplateDefinition = {
  /** Name of the sheet users fill in, for example "Users". */
  sheetName: string;
  columns: ColumnSpec[];
  /** Plain sentences for the top of the Instructions sheet. */
  instructions: string[];
};

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 2000;
