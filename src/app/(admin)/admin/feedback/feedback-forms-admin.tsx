'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/patterns/empty-state';
import { ErrorState } from '@/components/patterns/error-state';
import { LoadingState } from '@/components/patterns/loading-state';
import { PageHeader } from '@/components/patterns/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { formatDateTime } from '@/modules/feedback/dates';
import { messages } from '@/modules/feedback/messages';
import type { FormOptions } from '@/modules/feedback/service';
import { EditFormDialog } from './edit-form-dialog';
import { OpenFormsDialog } from './open-forms-dialog';

type FormSummary = components['schemas']['FeedbackFormSummary'];
type Status = FormSummary['status'];

const t = messages.forms;
const ALL = 'all';

function StatusBadge({ status }: { status: Status }) {
  if (status === 'closed') return <Badge variant="secondary">{t.status.closed}</Badge>;
  return (
    <Badge
      variant="outline"
      className={
        status === 'open'
          ? 'border-transparent bg-success/10 text-success'
          : 'border-transparent bg-info/10 text-info'
      }
    >
      {t.status[status]}
    </Badge>
  );
}

const responses = (form: FormSummary) =>
  t.responses(form.responseCount ?? 0, form.enrolledCount ?? 0);

export function FeedbackFormsAdmin({ options }: { options: FormOptions }) {
  const [termId, setTermId] = useState(
    (options.terms.find((term) => term.isCurrent) ?? options.terms[0])?.id ?? '',
  );
  const [status, setStatus] = useState<string>(ALL);
  const [reloadCount, setReloadCount] = useState(0);
  const [result, setResult] = useState<{ key: string; forms: FormSummary[] | null }>({
    key: '',
    forms: null,
  });
  const [opening, setOpening] = useState(false);
  const [editing, setEditing] = useState<FormSummary | null>(null);

  // "Loading" means the newest request has not been answered yet; `forms: null` after that is a failure.
  const key = [termId, status, reloadCount].join('|');
  const loading = result.key !== key;
  const forms = result.forms;
  const reload = () => setReloadCount((n) => n + 1);

  useEffect(() => {
    if (!termId) return;
    let cancelled = false;
    (async () => {
      let loaded: FormSummary[] | null = null;
      try {
        const { data } = await api.GET('/feedback/forms', {
          params: {
            query: { termId, ...(status !== ALL ? { status: status as Status } : {}) },
          },
        });
        loaded = data?.data ?? null;
      } catch {
        // Network failure: shown as the error state below.
      }
      if (!cancelled) setResult({ key, forms: loaded });
    })();
    return () => {
      cancelled = true;
    };
  }, [key, termId, status]);

  const termItems = Object.fromEntries(options.terms.map((term) => [term.id, term.name]));
  const statusItems: Record<string, string> = { [ALL]: t.filterAll, ...t.status };

  const editButton = (form: FormSummary) => (
    <Button
      type="button"
      size="sm"
      variant="outline"
      aria-label={t.editLabel(form.section.code, form.title)}
      onClick={() => setEditing(form)}
      data-testid="feedback-form-edit"
    >
      {t.edit}
    </Button>
  );

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title={t.title}
        description={t.description}
        action={
          termId ? (
            <Button
              type="button"
              onClick={() => setOpening(true)}
              data-testid="feedback-open-button"
            >
              {t.openButton}
            </Button>
          ) : null
        }
      />

      {!termId ? (
        <EmptyState title={t.noTermsTitle} description={t.noTermsDescription} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="feedback-term-filter">{t.termLabel}</FieldLabel>
              <Select
                value={termId}
                items={termItems}
                onValueChange={(value) => value && setTermId(value)}
              >
                <SelectTrigger
                  id="feedback-term-filter"
                  className="w-full"
                  data-testid="feedback-term-filter"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {options.terms.map((term) => (
                    <SelectItem key={term.id} value={term.id}>
                      {term.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="feedback-status-filter">{t.statusLabel}</FieldLabel>
              <Select
                value={status}
                items={statusItems}
                onValueChange={(value) => setStatus(value ?? ALL)}
              >
                <SelectTrigger
                  id="feedback-status-filter"
                  className="w-full"
                  data-testid="feedback-status-filter"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(statusItems).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          {loading && !forms ? (
            <LoadingState label={t.loading} rows={6} />
          ) : !forms ? (
            <ErrorState
              title={t.loadErrorTitle}
              description={t.loadErrorDescription}
              action={
                <Button type="button" variant="outline" onClick={reload}>
                  {t.retry}
                </Button>
              }
            />
          ) : forms.length === 0 ? (
            <EmptyState title={t.emptyTitle} description={t.emptyDescription} />
          ) : (
            <div className={loading ? 'opacity-60' : undefined} aria-busy={loading}>
              {/* From md up: a table. On a phone: one card per form, no sideways scrolling. */}
              <div className="hidden md:block" data-testid="feedback-forms-table">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.columns.section}</TableHead>
                      <TableHead>{t.columns.title}</TableHead>
                      <TableHead>{t.columns.opens}</TableHead>
                      <TableHead>{t.columns.closes}</TableHead>
                      <TableHead>{t.columns.status}</TableHead>
                      <TableHead className="text-right">{t.columns.responses}</TableHead>
                      <TableHead>{t.columns.actions}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {forms.map((form) => (
                      <TableRow key={form.id} data-testid="feedback-form-row">
                        <TableCell className="whitespace-normal">
                          <div className="font-medium">{form.section.code}</div>
                          <div className="text-xs text-muted-foreground">
                            {form.section.courseTitle}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-normal">{form.title}</TableCell>
                        <TableCell className="whitespace-normal">
                          {formatDateTime(form.opensAt)}
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          {formatDateTime(form.closesAt)}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={form.status} />
                        </TableCell>
                        <TableCell className="text-right">{responses(form)}</TableCell>
                        <TableCell>{editButton(form)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <ul className="space-y-3 md:hidden" data-testid="feedback-forms-cards">
                {forms.map((form) => (
                  <li
                    key={form.id}
                    className="space-y-3 rounded-lg border bg-card p-4 text-card-foreground"
                    data-testid="feedback-form-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium">{form.section.code}</p>
                        <p className="text-xs text-muted-foreground">{form.section.courseTitle}</p>
                      </div>
                      <StatusBadge status={form.status} />
                    </div>
                    <p className="text-sm break-words">{form.title}</p>
                    <dl className="space-y-1 text-sm">
                      {[
                        [t.columns.opens, formatDateTime(form.opensAt)],
                        [t.columns.closes, formatDateTime(form.closesAt)],
                        [t.columns.responses, responses(form)],
                      ].map(([label, value]) => (
                        <div key={label} className="flex justify-between gap-2">
                          <dt className="text-muted-foreground">{label}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                    {editButton(form)}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      <OpenFormsDialog
        open={opening}
        options={options}
        termId={termId}
        onClose={() => setOpening(false)}
        onOpened={({ termId: openedTermId, created, skipped }) => {
          setOpening(false);
          if (created > 0) toast.success(t.toastOpened(created, skipped));
          else toast.info(skipped > 0 ? t.toastNoneOpened : t.noSections);
          setTermId(openedTermId);
          setStatus(ALL);
          reload();
        }}
      />
      <EditFormDialog
        target={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          toast.success(t.toastSaved);
          reload();
        }}
      />
    </main>
  );
}
