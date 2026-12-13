'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { api } from '@/lib/api/client';
import { apiErrorMessage, apiFieldErrors } from '@/lib/api/client-errors';
import { fromInputValue, toInputValue } from '@/modules/feedback/dates';
import { messages } from '@/modules/feedback/messages';
import { openFormsSchema } from '@/modules/feedback/schemas';
import type { FormOptions } from '@/modules/feedback/service';
import { FormField, issueErrors, type Errors } from './form-field';

const t = messages.forms;
const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;

type Props = {
  open: boolean;
  options: FormOptions;
  /** The term chosen on the page; the dialog starts with it. */
  termId: string;
  onClose: () => void;
  onOpened: (result: { termId: string; created: number; skipped: number }) => void;
};

export function OpenFormsDialog({ open, ...props }: Props) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && props.onClose()}>
      {open ? <OpenFormsForm {...props} /> : null}
    </Dialog>
  );
}

function OpenFormsForm({ options, termId: startTermId, onClose, onOpened }: Omit<Props, 'open'>) {
  const [termId, setTermId] = useState(startTermId);
  const [all, setAll] = useState(true);
  const [chosen, setChosen] = useState<string[]>([]);
  const [defaults] = useState(() => {
    const now = Date.now();
    return {
      opensAt: toInputValue(new Date(now).toISOString()),
      closesAt: toInputValue(new Date(now + TWO_WEEKS_MS).toISOString()),
    };
  });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const termItems = Object.fromEntries(options.terms.map((term) => [term.id, term.name]));
  const sections = options.sections.filter((s) => s.termId === termId);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '');
    setFormError(null);

    const parsed = openFormsSchema.safeParse({
      termId,
      sectionIds: all ? 'ALL' : chosen,
      title: text('title'),
      opensAt: fromInputValue(text('opensAt')),
      closesAt: fromInputValue(text('closesAt')),
      minResponsesToShow: Number(text('minResponsesToShow')),
    });
    if (!parsed.success) return setErrors(issueErrors(parsed.error.issues));
    setErrors({});

    setPending(true);
    try {
      const { data, error } = await api.POST('/feedback/forms', { body: parsed.data });
      if (data) return onOpened({ termId, ...data.data });
      const fields = apiFieldErrors(error);
      if (Object.keys(fields).length > 0) setErrors(fields);
      else setFormError(apiErrorMessage(error) ?? t.genericError);
    } catch {
      setFormError(t.genericError);
    } finally {
      setPending(false);
    }
  }

  return (
    <DialogContent
      className="max-h-dvh overflow-y-auto sm:max-w-md"
      data-testid="feedback-open-dialog"
    >
      <DialogHeader>
        <DialogTitle>{t.openTitle}</DialogTitle>
        <DialogDescription>{t.openDescription}</DialogDescription>
      </DialogHeader>
      <form onSubmit={onSubmit} noValidate>
        <FieldGroup>
          <Field data-invalid={errors.termId ? true : undefined}>
            <FieldLabel htmlFor="feedback-form-termId">{t.termLabel}</FieldLabel>
            <Select
              value={termId}
              items={termItems}
              onValueChange={(value) => {
                if (!value) return;
                setTermId(value);
                setChosen([]); // sections belong to one term
              }}
            >
              <SelectTrigger
                id="feedback-form-termId"
                className="w-full"
                data-testid="feedback-form-termId"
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
            {errors.termId ? <FieldError>{errors.termId}</FieldError> : null}
          </Field>

          <div className="space-y-3" role="group" aria-label={t.sectionsLabel}>
            <label className="flex items-center gap-2 font-medium">
              <Checkbox
                checked={all}
                onCheckedChange={(checked) => setAll(checked)}
                data-testid="feedback-form-all-sections"
              />
              {t.allSections}
            </label>
            {all ? null : sections.length === 0 ? (
              <p className="text-muted-foreground">{t.noSections}</p>
            ) : (
              <ul
                className="max-h-48 space-y-3 overflow-y-auto rounded-lg border p-3"
                data-testid="feedback-form-sections"
              >
                {sections.map((section) => (
                  <li key={section.id}>
                    <label className="flex items-center gap-2">
                      <Checkbox
                        checked={chosen.includes(section.id)}
                        onCheckedChange={(checked) =>
                          setChosen((ids) =>
                            checked
                              ? [...ids, section.id]
                              : ids.filter((sectionId) => sectionId !== section.id),
                          )
                        }
                      />
                      <span className="min-w-0">
                        <span className="font-medium">{section.code}</span>{' '}
                        <span className="text-muted-foreground">{section.courseTitle}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {errors.sectionIds ? <FieldError>{errors.sectionIds}</FieldError> : null}
          </div>

          <FormField
            name="title"
            label={t.titleLabel}
            defaultValue={t.defaultTitle}
            errors={errors}
          />
          <FormField
            name="opensAt"
            type="datetime-local"
            label={t.opensLabel}
            defaultValue={defaults.opensAt}
            errors={errors}
          />
          <FormField
            name="closesAt"
            type="datetime-local"
            label={t.closesLabel}
            defaultValue={defaults.closesAt}
            errors={errors}
          />
          <FormField
            name="minResponsesToShow"
            type="number"
            min={3}
            label={t.thresholdLabel}
            hint={t.thresholdHint}
            defaultValue={5}
            errors={errors}
          />

          {formError ? (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          ) : null}
        </FieldGroup>
        <DialogFooter className="mt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button type="submit" disabled={pending} data-testid="feedback-open-submit">
            {pending ? t.opening : t.submitOpen}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
