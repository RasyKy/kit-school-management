// Excel and CSV import library (owner A). The only way the app reads an uploaded spreadsheet:
// the user import (A-09) and the timetable import (A-10) both go through here.
//
//   const table = await readTable({ name, bytes }, columns);   // throws ImportFileError for a bad file
//   ... validate each table.rows[i].cells, then build okRow() / errorRow() ...
//   return buildImportResult(rows, { dryRun, created });       // matches openapi ImportResult
//   const xlsx = await buildTemplate({ sheetName, columns, instructions });
export { buildTemplate } from './template';
export {
  cellText,
  displayValue,
  isBlank,
  minutesToTime,
  parseDayCell,
  parseTimeCell,
} from './cells';
export type { Parsed, TimeOfDay } from './cells';
export { ImportFileError } from './errors';
export { normalizeHeader, readTable } from './read';
export { buildImportResult, errorRow, okRow } from './result';
export { MAX_IMPORT_BYTES, MAX_IMPORT_ROWS } from './types';
export type {
  CellValue,
  ColumnSpec,
  ImportInput,
  ImportResult,
  ImportRowResult,
  RawRow,
  ReadOptions,
  TableRead,
  TemplateDefinition,
} from './types';
