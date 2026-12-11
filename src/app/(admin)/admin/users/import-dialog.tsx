'use client';

import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { apiErrorMessage, apiFieldErrors } from '@/lib/api/client-errors';
import type { components } from '@/lib/api/schema';
import { toCsv } from '@/lib/csv-export';
import { cn } from '@/lib/utils';
import { messages } from '@/modules/platform/messages';

type ImportResult = components['schemas']['ImportResult'];
type ImportRow = components['schemas']['ImportRowResult'];
type Step = 'choose' | 'preview' | 'done';

const t = messages.users;

type Props = {
  open: boolean;
  onClose: () => void;
  /** Called after users were created, so the list can refresh. */
  onImported: (created: number) => void;
};

// Import users from a file in three steps: choose, check every row, confirm. The same file is
// sent twice: with dryRun=true to preview (nothing is saved), then with dryRun=false to save the
// OK rows. The parent gives each opening a new `key`, so every opening starts clean.
export function ImportDialog({ open, onClose, onImported }: Props) {
  const [step, setStep] = useState<Step>('choose');
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, setPending] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  async function send(dryRun: boolean) {
    if (!file) return setFileError(t.importFileRequired);
    setFileError(null);
    setPending(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('dryRun', String(dryRun));
      const res = await fetch('/api/v1/users/import', { method: 'POST', body: form });
      const json: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        setFileError(apiFieldErrors(json).file ?? apiErrorMessage(json) ?? t.importGenericError);
        return;
      }
      const data = (json as { data: ImportResult }).data;
      setResult(data);
      if (dryRun) setStep('preview');
      else {
        setStep('done');
        onImported(data.created);
      }
    } catch {
      setFileError(t.importGenericError);
    } finally {
      setPending(false);
    }
  }

  function downloadPasswords(created: ImportRow[]) {
    const csv = toCsv(
      [...t.importCsvHeader],
      created.map((r) => [
        r.values.name ?? '',
        r.values.email ?? '',
        String(r.values.role ?? '').toUpperCase(),
        r.temporaryPassword ?? '',
      ]),
    );
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = t.importCsvFile;
    link.click();
    URL.revokeObjectURL(url);
  }

  const ok = result?.rows.filter((r) => r.status === 'ok') ?? [];
  const bad = result?.rows.filter((r) => r.status === 'error') ?? [];
  const created = result?.rows.filter((r) => r.temporaryPassword) ?? [];

  return (
    <Dialog
      open={open}
      // After the import the temporary passwords are shown once: only "Close" may close the dialog.
      onOpenChange={(next) => !next && step !== 'done' && onClose()}
    >
      <DialogContent
        className="sm:max-w-3xl"
        showCloseButton={step !== 'done'}
        data-testid="import-dialog"
      >
        <DialogHeader>
          <DialogTitle>{step === 'done' ? t.importDoneTitle : t.importTitle}</DialogTitle>
          <DialogDescription>
            {step === 'done' && result
              ? t.importDoneSummary(result.created, result.skipped)
              : step === 'preview' && result
                ? t.importPreviewSummary(ok.length, bad.length)
                : t.importDescription}
          </DialogDescription>
        </DialogHeader>

        {step === 'choose' ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-sm">{t.importStepTemplate}</p>
              <a
                href="/api/v1/users/import/template"
                download
                className={cn(buttonVariants({ variant: 'outline' }))}
                data-testid="import-template-link"
              >
                {t.importDownloadTemplate}
              </a>
            </div>
            <Field data-invalid={fileError ? true : undefined}>
              <FieldLabel htmlFor="import-file">{t.importStepFile}</FieldLabel>
              <Input
                id="import-file"
                type="file"
                accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                aria-invalid={fileError ? true : undefined}
                aria-describedby={fileError ? 'import-file-error' : undefined}
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setFileError(null);
                }}
                data-testid="import-file"
              />
              {fileError ? <FieldError id="import-file-error">{fileError}</FieldError> : null}
            </Field>
          </div>
        ) : null}

        {step === 'preview' && result ? (
          <div className="space-y-3">
            {ok.length === 0 ? (
              <p
                role="alert"
                className="text-sm text-destructive"
                data-testid="import-nothing-valid"
              >
                {t.importNothingValid}
              </p>
            ) : null}
            <RowList rows={result.rows} />
            {fileError ? (
              <p role="alert" className="text-sm text-destructive">
                {fileError}
              </p>
            ) : null}
          </div>
        ) : null}

        {step === 'done' && result ? (
          <div className="space-y-3">
            {created.length > 0 ? (
              <p className="text-sm" data-testid="import-passwords-note">
                {t.importPasswordsNote}
              </p>
            ) : null}
            <RowList rows={[...created, ...bad]} showPassword />
          </div>
        ) : null}

        <DialogFooter>
          {step === 'choose' ? (
            <>
              <Button type="button" variant="outline" onClick={onClose} data-testid="import-cancel">
                {t.cancel}
              </Button>
              <Button
                type="button"
                disabled={pending}
                onClick={() => void send(true)}
                data-testid="import-check"
              >
                {pending ? t.importChecking : t.importCheck}
              </Button>
            </>
          ) : null}
          {step === 'preview' ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setStep('choose');
                  setResult(null);
                  setFile(null);
                }}
                data-testid="import-back"
              >
                {t.importChooseAnother}
              </Button>
              <Button
                type="button"
                disabled={pending || ok.length === 0}
                onClick={() => void send(false)}
                data-testid="import-confirm"
              >
                {pending ? t.importing : t.importNow(ok.length)}
              </Button>
            </>
          ) : null}
          {step === 'done' ? (
            <>
              {created.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => downloadPasswords(created)}
                  data-testid="import-download-passwords"
                >
                  {t.importDownloadPasswords}
                </Button>
              ) : null}
              <Button type="button" onClick={onClose} data-testid="import-close">
                {t.importClose}
              </Button>
            </>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** One block per row, readable on a phone: no sideways scrolling table. */
function RowList({ rows, showPassword = false }: { rows: ImportRow[]; showPassword?: boolean }) {
  return (
    <ul className="max-h-96 space-y-2 overflow-y-auto pr-1" data-testid="import-rows">
      {rows.map((row) => {
        const name = row.values.name ? String(row.values.name) : t.importUnnamed;
        const detail = [row.values.role, row.values.studentCode, row.values.cohort]
          .filter((v) => v !== null && v !== undefined && v !== '')
          .join(' · ');
        return (
          <li
            key={row.row}
            className="space-y-1 rounded-lg border p-3 text-sm"
            data-testid="import-row"
            data-status={row.status}
            data-row={row.row}
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-medium">{t.importRowLabel(row.row)}</span>
              {row.status === 'ok' ? (
                <Badge variant="outline" className="border-transparent bg-success/10 text-success">
                  {t.importRowOk}
                </Badge>
              ) : (
                <Badge variant="destructive">{t.importRowError}</Badge>
              )}
              <span>{name}</span>
              {row.values.email ? (
                <span className="text-muted-foreground">{String(row.values.email)}</span>
              ) : null}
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
            {showPassword && row.temporaryPassword ? (
              <p>
                <span className="text-muted-foreground">{t.importPasswordColumn}: </span>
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
