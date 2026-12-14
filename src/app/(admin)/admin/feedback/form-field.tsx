import type { ComponentProps } from 'react';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

export type Errors = Record<string, string>;

/** The first message per field, from a failed Zod parse. */
export function issueErrors(issues: { path: PropertyKey[]; message: string }[]): Errors {
  const found: Errors = {};
  for (const issue of issues) {
    const field = String(issue.path[0] ?? '');
    if (field && !found[field]) found[field] = issue.message;
  }
  return found;
}

type Props = ComponentProps<typeof Input> & {
  name: string;
  label: string;
  hint?: string;
  errors: Errors;
};

/** A labelled input with its hint or error, used by both feedback form dialogs. */
export function FormField({ name, label, hint, errors, ...input }: Props) {
  const id = `feedback-form-${name}`;
  const error = errors[name];
  const noteId = error || hint ? `${id}-note` : undefined;
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        name={name}
        autoComplete="off"
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={noteId}
        data-testid={id}
        {...input}
      />
      {error ? (
        <FieldError id={noteId}>{error}</FieldError>
      ) : hint ? (
        <FieldDescription id={noteId}>{hint}</FieldDescription>
      ) : null}
    </Field>
  );
}
