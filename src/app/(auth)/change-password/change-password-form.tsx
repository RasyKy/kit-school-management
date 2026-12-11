'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api/client';
import { DEFAULT_AFTER_LOGIN_PATH } from '@/lib/safe-redirect';
import { messages } from '@/modules/platform/messages';
import { changePasswordFormSchema } from '@/modules/platform/schemas';

const FIELDS = ['currentPassword', 'newPassword', 'confirmPassword'] as const;
type FieldName = (typeof FIELDS)[number];
type FieldErrors = Partial<Record<FieldName, string>>;

const t = messages.changePassword;

export function ChangePasswordForm({ required }: { required: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const form = new FormData(event.currentTarget);
    const values = Object.fromEntries(FIELDS.map((f) => [f, String(form.get(f) ?? '')]));
    const parsed = changePasswordFormSchema.safeParse(values);
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as FieldName | undefined;
        if (field && FIELDS.includes(field) && !next[field]) next[field] = issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});

    setPending(true);
    try {
      const { response, error } = await api.POST('/me/password', {
        body: {
          currentPassword: parsed.data.currentPassword,
          newPassword: parsed.data.newPassword,
        },
      });
      if (response.ok) {
        router.replace(DEFAULT_AFTER_LOGIN_PATH);
        router.refresh();
        return;
      }
      const fieldErrors = (
        error as { error?: { details?: { fieldErrors?: Record<string, string[]> } } }
      )?.error?.details?.fieldErrors;
      const serverErrors: FieldErrors = {};
      for (const f of ['currentPassword', 'newPassword'] as const) {
        const first = fieldErrors?.[f]?.[0];
        if (first) serverErrors[f] = first;
      }
      if (Object.keys(serverErrors).length > 0) setErrors(serverErrors);
      else setFormError(t.genericError);
    } catch {
      setFormError(t.genericError);
    } finally {
      setPending(false);
    }
  }

  const field = (name: FieldName, label: string, autoComplete: string, hint?: string) => (
    <Field data-invalid={errors[name] ? true : undefined}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Input
        id={name}
        name={name}
        type="password"
        autoComplete={autoComplete}
        required
        aria-invalid={errors[name] ? true : undefined}
        aria-describedby={errors[name] ? `${name}-error` : undefined}
        data-testid={`change-password-${name}`}
      />
      {hint && !errors[name] ? <FieldDescription>{hint}</FieldDescription> : null}
      {errors[name] ? <FieldError id={`${name}-error`}>{errors[name]}</FieldError> : null}
    </Field>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.title}</CardTitle>
        <CardDescription data-testid="change-password-notice">
          {required ? t.requiredNotice : t.optionalNotice}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate data-testid="change-password-form">
          <FieldGroup>
            {field('currentPassword', t.currentLabel, 'current-password')}
            {field('newPassword', t.newLabel, 'new-password', t.newHint)}
            {field('confirmPassword', t.confirmLabel, 'new-password')}

            {formError ? (
              <p
                role="alert"
                className="text-sm text-destructive"
                data-testid="change-password-error"
              >
                {formError}
              </p>
            ) : null}

            <Button type="submit" disabled={pending} data-testid="change-password-submit">
              {pending ? t.submitting : t.submit}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
      <CardFooter>
        <Link href="/logout" className="text-sm underline underline-offset-4">
          {t.signOut}
        </Link>
      </CardFooter>
    </Card>
  );
}
