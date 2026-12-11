import { Badge } from '@/components/ui/badge';
import type { components } from '@/lib/api/schema';

type ImportRow = components['schemas']['ImportRowResult'];

type Props = {
  rows: ImportRow[];
  /** What to show for a row: a title, a line under it, and an optional muted detail line. */
  describe: (row: ImportRow) => { title: string; subtitle?: string; detail?: string };
  /** Words for the labels (from the page's messages.ts). */
  labels: { row: (n: number) => string; ok: string; error: string; warning: string };
  /** Show the one-time temporary password of rows that have one. */
  passwordLabel?: string;
  className?: string;
};

// The row-by-row preview of an Excel import: one block per row with OK or Error, every reason, and
// any warning. A list of blocks (not a table) so it reads well on a phone. Used by the user import
// and the timetable import. `data-status` and `data-row` are what the tests select on.
export function ImportRowList({ rows, describe, labels, passwordLabel, className }: Props) {
  return (
    <ul
      className={className ?? 'max-h-96 space-y-2 overflow-y-auto pr-1'}
      data-testid="import-rows"
    >
      {rows.map((row) => {
        const { title, subtitle, detail } = describe(row);
        return (
          <li
            key={row.row}
            className="space-y-1 rounded-lg border p-3 text-sm"
            data-testid="import-row"
            data-status={row.status}
            data-row={row.row}
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-medium">{labels.row(row.row)}</span>
              {row.status === 'ok' ? (
                <Badge variant="outline" className="border-transparent bg-success/10 text-success">
                  {labels.ok}
                </Badge>
              ) : (
                <Badge variant="destructive">{labels.error}</Badge>
              )}
              <span>{title}</span>
              {subtitle ? <span className="text-muted-foreground">{subtitle}</span> : null}
            </div>
            {detail ? <p className="text-xs text-muted-foreground">{detail}</p> : null}
            {row.errors.length > 0 ? (
              <ul
                className="list-disc space-y-0.5 pl-5 text-destructive"
                data-testid="import-row-errors"
              >
                {row.errors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            ) : null}
            {row.warnings && row.warnings.length > 0 ? (
              <ul
                className="list-disc space-y-0.5 pl-5 text-warning"
                data-testid="import-row-warnings"
              >
                {row.warnings.map((message) => (
                  <li key={message}>
                    <span className="sr-only">{labels.warning}: </span>
                    {message}
                  </li>
                ))}
              </ul>
            ) : null}
            {passwordLabel && row.temporaryPassword ? (
              <p>
                <span className="text-muted-foreground">{passwordLabel}: </span>
                <code
                  className="rounded bg-muted px-2 py-0.5 font-mono select-all"
                  data-testid="import-password"
                >
                  {row.temporaryPassword}
                </code>
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
