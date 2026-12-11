'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/patterns/empty-state';
import { ImportRowList } from '@/components/patterns/import-row-list';
import { PageHeader } from '@/components/patterns/page-header';
import { Button, buttonVariants } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { apiErrorMessage, apiFieldErrors } from '@/lib/api/client-errors';
import type { components } from '@/lib/api/schema';
import { cn } from '@/lib/utils';
import { messages } from '@/modules/platform/messages';
import type { TermOption } from '@/modules/platform/service';

type ImportResult = components['schemas']['ImportResult'];
type ImportRow = components['schemas']['ImportRowResult'];
type Step = 'choose' | 'preview' | 'done';

const t = messages.timetable;

const rowLabels = {
  row: messages.users.importRowLabel,
  ok: messages.users.importRowOk,
  error: messages.users.importRowError,
  warning: messages.users.importWarning,
};

const DAYS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function describeRow(row: ImportRow) {
  const v = row.values;
  const day = typeof v.day === 'number' ? (DAYS[v.day] ?? String(v.day)) : v.day;
  const when = [day, v.start && v.end ? `${v.start}-${v.end}` : (v.start ?? v.end)]
    .filter(Boolean)
    .join(' ');
  return {
    title: v.courseCode ? `${v.courseCode}-${v.sectionLabel ?? ''}`.replace(/-$/, '') : t.unnamed,
    subtitle: when || undefined,
    detail:
      [v.roomCode, v.teacherEmail, v.cohort]
        .filter((x) => x !== null && x !== undefined && x !== '')
        .join(' · ') || undefined,
  };
}

// Import the timetable from a file in three steps: choose, check every row, confirm. The same file
// is sent twice: with dryRun=true to preview (nothing is saved), then with dryRun=false to save the
// OK rows. Clashes are found by the schedule module while checking, so the preview shows them.
export function TimetableImport({ terms }: { terms: TermOption[] }) {
  const current = terms.find((term) => term.isCurrent) ?? terms[0];
  const [termId, setTermId] = useState(current?.id ?? '');
  const [step, setStep] = useState<Step>('choose');
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0); // a new key empties the file input
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const termItems = Object.fromEntries(
    terms.map((term) => [term.id, term.isCurrent ? t.termCurrent(term.name) : term.name]),
  );

  async function send(dryRun: boolean) {
    if (!file) return setError(t.fileRequired);
    setError(null);
    setPending(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('dryRun', String(dryRun));
      if (termId) form.append('termId', termId);
      const res = await fetch('/api/v1/sessions/import', { method: 'POST', body: form });
      const json: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        setError(apiFieldErrors(json).file ?? apiErrorMessage(json) ?? t.genericError);
        return;
      }
      setResult((json as { data: ImportResult }).data);
      if (dryRun) setStep('preview');
      else {
        setStep('done');
        toast.success(t.toastImported);
      }
    } catch {
      setError(t.genericError);
    } finally {
      setPending(false);
    }
  }

  function startOver() {
    setStep('choose');
    setResult(null);
    setFile(null);
    setError(null);
    setFileKey((k) => k + 1);
  }

  const ok = result?.rows.filter((r) => r.status === 'ok') ?? [];
  const bad = result?.rows.filter((r) => r.status === 'error') ?? [];

  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 p-4 sm:p-6">
      <PageHeader title={t.title} description={t.description} />

      {terms.length === 0 ? (
        <EmptyState title={t.noTerms} />
      ) : (
        <section className="space-y-4 rounded-lg border bg-card p-4 text-card-foreground">
          {step === 'choose' ? (
            <div className="space-y-4">
              <Field className="max-w-sm">
                <FieldLabel htmlFor="timetable-term">{t.termLabel}</FieldLabel>
                <Select
                  value={termId}
                  items={termItems}
                  onValueChange={(value) => value && setTermId(value)}
                >
                  <SelectTrigger
                    id="timetable-term"
                    className="w-full"
                    data-testid="timetable-term"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {terms.map((term) => (
                      <SelectItem key={term.id} value={term.id}>
                        {termItems[term.id]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <div className="space-y-2">
                <p className="text-sm">{t.stepTemplate}</p>
                <a
                  href="/api/v1/sessions/import/template"
                  download
                  className={cn(buttonVariants({ variant: 'outline' }))}
                  data-testid="timetable-template-link"
                >
                  {t.downloadTemplate}
                </a>
              </div>

              <Field data-invalid={error ? true : undefined}>
                <FieldLabel htmlFor="timetable-file">{t.stepFile}</FieldLabel>
                <Input
                  key={fileKey}
                  id="timetable-file"
                  type="file"
                  accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? 'timetable-file-error' : undefined}
                  onChange={(e) => {
                    setFile(e.target.files?.[0] ?? null);
                    setError(null);
                  }}
                  data-testid="timetable-file"
                />
                {error ? <FieldError id="timetable-file-error">{error}</FieldError> : null}
              </Field>

              <Button
                type="button"
                disabled={pending}
                onClick={() => void send(true)}
                data-testid="timetable-check"
              >
                {pending ? t.checking : t.check}
              </Button>
            </div>
          ) : null}

          {step === 'preview' && result ? (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">{t.previewTitle}</h2>
              <p className="text-sm" data-testid="timetable-summary">
                {t.previewSummary(ok.length, bad.length)}
              </p>
              {ok.length === 0 ? (
                <p
                  role="alert"
                  className="text-sm text-destructive"
                  data-testid="timetable-nothing-valid"
                >
                  {t.nothingValid}
                </p>
              ) : null}
              <ImportRowList
                rows={result.rows}
                describe={describeRow}
                labels={rowLabels}
                className="max-h-96 space-y-2 overflow-y-auto pr-1"
              />
              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={pending || ok.length === 0}
                  onClick={() => void send(false)}
                  data-testid="timetable-confirm"
                >
                  {pending ? t.importing : t.importNow(ok.length)}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={startOver}
                  data-testid="timetable-back"
                >
                  {t.chooseAnother}
                </Button>
              </div>
            </div>
          ) : null}

          {step === 'done' && result ? (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">{t.doneTitle}</h2>
              <p className="text-sm" data-testid="timetable-done-summary">
                {t.doneSummary(result.created, result.skipped)}
              </p>
              <ImportRowList
                rows={result.rows}
                describe={describeRow}
                labels={rowLabels}
                className="max-h-96 space-y-2 overflow-y-auto pr-1"
              />
              <Button type="button" onClick={startOver} data-testid="timetable-another">
                {t.startOver}
              </Button>
            </div>
          ) : null}
        </section>
      )}
    </main>
  );
}
