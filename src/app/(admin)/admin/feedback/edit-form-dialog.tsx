'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FieldGroup } from '@/components/ui/field';
import { api } from '@/lib/api/client';
import { apiErrorMessage, apiFieldErrors } from '@/lib/api/client-errors';
import type { components } from '@/lib/api/schema';
import { fromInputValue, toInputValue } from '@/modules/feedback/dates';
import { messages } from '@/modules/feedback/messages';
import { updateFormSchema } from '@/modules/feedback/schemas';
import { FormField, issueErrors, type Errors } from './form-field';

type FormSummary = components['schemas']['FeedbackFormSummary'];

const t = messages.forms;

type Props = {
  /** The form being edited. null = closed. */
  target: FormSummary | null;
  onClose: () => void;
  onSaved: () => void;
};

export function EditFormDialog({ target, onClose, onSaved }: Props) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      {target ? (
        <EditForm key={target.id} target={target} onClose={onClose} onSaved={onSaved} />
      ) : null}
    </Dialog>
  );
}

function EditForm({ target, onClose, onSaved }: Props & { target: FormSummary }) {
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const saved = {
    title: target.title,
    opensAt: toInputValue(target.opensAt),
    closesAt: toInputValue(target.closesAt),
  };

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '');
    setFormError(null);

    // Send only what changed.
    const changes: Record<string, string> = {};
    if (text('title').trim() !== saved.title) changes.title = text('title');
    for (const name of ['opensAt', 'closesAt'] as const) {
      if (text(name) !== saved[name]) changes[name] = fromInputValue(text(name));
    }
    if (Object.keys(changes).length === 0) return onClose();

    const parsed = updateFormSchema.safeParse(changes);
    if (!parsed.success) return setErrors(issueErrors(parsed.error.issues));
    setErrors({});

    setPending(true);
    try {
      const { data, error } = await api.PATCH('/feedback/forms/{id}', {
        params: { path: { id: target.id } },
        body: parsed.data,
      });
      if (data) return onSaved();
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
      data-testid="feedback-edit-dialog"
    >
      <DialogHeader>
        <DialogTitle>{t.editTitle(target.section.code)}</DialogTitle>
        <DialogDescription>{t.editDescription}</DialogDescription>
      </DialogHeader>
      <form onSubmit={onSubmit} noValidate>
        <FieldGroup>
          <FormField name="title" label={t.titleLabel} defaultValue={saved.title} errors={errors} />
          <FormField
            name="opensAt"
            type="datetime-local"
            label={t.opensLabel}
            hint={target.responseCount ? t.opensHasResponses : undefined}
            defaultValue={saved.opensAt}
            errors={errors}
          />
          <FormField
            name="closesAt"
            type="datetime-local"
            label={t.closesLabel}
            defaultValue={saved.closesAt}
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
          <Button type="submit" disabled={pending} data-testid="feedback-edit-submit">
            {pending ? t.saving : t.save}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
