import { displayValue } from './cells';
import type { CellValue, ImportResult, ImportRowResult } from './types';

// Builders for the per-row results of docs/openapi.yaml (ImportRowResult, ImportResult), so every
// import answers in the same shape and the preview can show OK or an error for every row.

function toValues(values: Record<string, CellValue>): ImportRowResult['values'] {
  const out: ImportRowResult['values'] = {};
  for (const [key, value] of Object.entries(values)) out[key] = displayValue(value);
  return out;
}

/** A row that can be saved. `warnings` are things to know that do not stop it (for example a room over capacity). */
export function okRow(
  row: number,
  values: Record<string, CellValue>,
  warnings: string[] = [],
): ImportRowResult {
  return {
    row,
    status: 'ok',
    errors: [],
    ...(warnings.length > 0 ? { warnings } : {}),
    values: toValues(values),
  };
}

/** A row that will be skipped, with every reason found (not just the first). */
export function errorRow(
  row: number,
  values: Record<string, CellValue>,
  errors: string[],
): ImportRowResult {
  return { row, status: 'error', errors, values: toValues(values) };
}

/**
 * The answer of an import call. `created` is how many rows were saved: always 0 on a dry run.
 * `skipped` counts rows with an error; `errors` lists the same errors one per message (the v1.0 shape).
 */
export function buildImportResult(
  rows: ImportRowResult[],
  options: { dryRun: boolean; created: number },
): ImportResult {
  return {
    dryRun: options.dryRun,
    total: rows.length,
    created: options.dryRun ? 0 : options.created,
    skipped: rows.filter((r) => r.status === 'error').length,
    errors: rows.flatMap((r) => r.errors.map((message) => ({ row: r.row, message }))),
    rows,
  };
}
