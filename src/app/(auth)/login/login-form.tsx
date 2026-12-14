'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { authClient } from '@/lib/auth-client';
import { messages } from '@/modules/platform/messages';
import { loginSchema } from '@/modules/platform/schemas';

type FieldErrors = { email?: string; password?: string };

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const form = new FormData(event.currentTarget);
    const parsed = loginSchema.safeParse({
      email: String(form.get('email') ?? '').trim(),
      password: String(form.get('password') ?? ''),
    });
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if ((field === 'email' || field === 'password') && !errors[field]) {
          errors[field] = issue.message;
        }
      }
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});

    setPending(true);
    try {
      const { error } = await authClient.signIn.email(parsed.data);
      if (!error) {
        router.replace(next);
        router.refresh();
        return;
      }
      setFormError(
        error.status === 429
          ? messages.auth.tooManyAttempts
          : error.status === 401
            ? messages.auth.invalidCredentials
            : messages.auth.genericError,
      );
    } catch {
      setFormError(messages.auth.genericError);
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading text-2xl font-semibold">
          {messages.auth.loginTitle}
        </CardTitle>
        <CardDescription>{messages.auth.loginDescription}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate data-testid="login-form">
          <FieldGroup>
            <Field data-invalid={fieldErrors.email ? true : undefined}>
              <FieldLabel htmlFor="email">{messages.auth.emailLabel}</FieldLabel>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                inputMode="email"
                required
                aria-invalid={fieldErrors.email ? true : undefined}
                aria-describedby={fieldErrors.email ? 'email-error' : undefined}
                data-testid="login-email"
              />
              {fieldErrors.email ? (
                <FieldError id="email-error">{fieldErrors.email}</FieldError>
              ) : null}
            </Field>

            <Field data-invalid={fieldErrors.password ? true : undefined}>
              <FieldLabel htmlFor="password">{messages.auth.passwordLabel}</FieldLabel>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                aria-invalid={fieldErrors.password ? true : undefined}
                aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                data-testid="login-password"
              />
              {fieldErrors.password ? (
                <FieldError id="password-error">{fieldErrors.password}</FieldError>
              ) : null}
            </Field>

            {formError ? (
              <p role="alert" className="text-sm text-destructive" data-testid="login-error">
                {formError}
              </p>
            ) : null}

            <Button type="submit" disabled={pending} data-testid="login-submit">
              {pending ? messages.auth.submitting : messages.auth.submit}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
