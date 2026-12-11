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
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { api } from '@/lib/api/client';
import { apiErrorMessage, apiFieldErrors } from '@/lib/api/client-errors';
import type { components } from '@/lib/api/schema';
import { messages } from '@/modules/platform/messages';
import { createUserSchema, updateUserSchema } from '@/modules/platform/schemas';
import type { CohortOption } from '@/modules/platform/service';

type User = components['schemas']['User'];
type Role = components['schemas']['Role'];

const t = messages.users;
const NO_COHORT = 'none';
const ROLES: Role[] = ['STUDENT', 'TEACHER', 'ADMIN'];
const FIELDS = ['name', 'email', 'role', 'studentCode', 'cohortId'] as const;
type FieldName = (typeof FIELDS)[number];
type Errors = Partial<Record<FieldName, string>>;

type Props = {
  /** 'create' or the user being edited. null = closed. */
  target: 'create' | User | null;
  cohorts: CohortOption[];
  onClose: () => void;
  /** Called after a successful save. `temporaryPassword` is set only when a user was created. */
  onSaved: (result: { user: User; temporaryPassword?: string }) => void;
};

export function UserFormDialog({ target, cohorts, onClose, onSaved }: Props) {
  // Remount on each open so the fields start from the right values.
  const key = target === null ? 'closed' : target === 'create' ? 'create' : target.id;
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      {target !== null ? (
        <UserForm key={key} target={target} cohorts={cohorts} onClose={onClose} onSaved={onSaved} />
      ) : null}
    </Dialog>
  );
}

function UserForm({
  target,
  cohorts,
  onClose,
  onSaved,
}: Omit<Props, 'target'> & { target: 'create' | User }) {
  const editing = target === 'create' ? null : target;
  const [role, setRole] = useState<Role>(editing?.role ?? 'STUDENT');
  const [cohortId, setCohortId] = useState<string>(editing?.cohortId ?? NO_COHORT);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const isStudent = role === 'STUDENT';

  const cohortItems: Record<string, string> = {
    [NO_COHORT]: t.cohortNone,
    ...Object.fromEntries(cohorts.map((c) => [c.id, c.name])),
  };
  const roleItems = Object.fromEntries(ROLES.map((r) => [r, t.roles[r]]));

  function firstIssues(issues: { path: PropertyKey[]; message: string }[]): Errors {
    const found: Errors = {};
    for (const issue of issues) {
      const field = issue.path[0] as FieldName | undefined;
      if (field && FIELDS.includes(field) && !found[field]) found[field] = issue.message;
    }
    return found;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name') ?? '');
    const studentCode = String(form.get('studentCode') ?? '').trim();
    const chosenCohort = cohortId === NO_COHORT ? undefined : cohortId;

    setPending(true);
    try {
      if (!editing) {
        const parsed = createUserSchema.safeParse({
          name,
          email: String(form.get('email') ?? ''),
          role,
          ...(isStudent && studentCode ? { studentCode } : {}),
          ...(isStudent && chosenCohort ? { cohortId: chosenCohort } : {}),
        });
        if (!parsed.success) return setErrors(firstIssues(parsed.error.issues));
        setErrors({});
        const { data, error } = await api.POST('/users', { body: parsed.data });
        if (data) return onSaved(data.data);
        return showServerError(error);
      }

      // Edit: send only what changed.
      const changes: Record<string, unknown> = {};
      const trimmed = name.trim();
      if (trimmed !== editing.name) changes.name = trimmed;
      if (role !== editing.role) changes.role = role;
      if (isStudent) {
        const code = studentCode.toUpperCase();
        if (code !== (editing.studentCode ?? '')) changes.studentCode = code === '' ? null : code;
        if ((chosenCohort ?? null) !== editing.cohortId) changes.cohortId = chosenCohort ?? null;
      }
      if (Object.keys(changes).length === 0) return onClose();
      const parsed = updateUserSchema.safeParse(changes);
      if (!parsed.success) return setErrors(firstIssues(parsed.error.issues));
      setErrors({});
      const { data, error } = await api.PATCH('/users/{id}', {
        params: { path: { id: editing.id } },
        body: parsed.data,
      });
      if (data) return onSaved({ user: data.data });
      return showServerError(error);
    } catch {
      setFormError(t.genericError);
    } finally {
      setPending(false);
    }
  }

  function showServerError(error: unknown) {
    const fields = apiFieldErrors(error) as Errors;
    if (Object.keys(fields).length > 0) setErrors(fields);
    else setFormError(apiErrorMessage(error) ?? t.genericError);
  }

  const field = (name: FieldName) => ({
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `user-${name}-error` : undefined,
  });
  const fieldError = (name: FieldName) =>
    errors[name] ? <FieldError id={`user-${name}-error`}>{errors[name]}</FieldError> : null;

  return (
    <DialogContent className="sm:max-w-md" data-testid="user-form-dialog">
      <DialogHeader>
        <DialogTitle>{editing ? t.editTitle : t.createTitle}</DialogTitle>
        <DialogDescription>{editing ? t.editDescription : t.createDescription}</DialogDescription>
      </DialogHeader>
      <form onSubmit={onSubmit} noValidate data-testid="user-form">
        <FieldGroup>
          <Field data-invalid={errors.name ? true : undefined}>
            <FieldLabel htmlFor="user-name">{t.nameLabel}</FieldLabel>
            <Input
              id="user-name"
              name="name"
              autoComplete="off"
              defaultValue={editing?.name ?? ''}
              required
              {...field('name')}
              data-testid="user-form-name"
            />
            {fieldError('name')}
          </Field>

          <Field data-invalid={errors.email ? true : undefined}>
            <FieldLabel htmlFor="user-email">{t.emailLabel}</FieldLabel>
            <Input
              id="user-email"
              name="email"
              type="email"
              autoComplete="off"
              defaultValue={editing?.email ?? ''}
              readOnly={editing !== null}
              disabled={editing !== null}
              required
              {...field('email')}
              data-testid="user-form-email"
            />
            {editing ? <FieldDescription>{t.emailLockedHint}</FieldDescription> : null}
            {fieldError('email')}
          </Field>

          <Field data-invalid={errors.role ? true : undefined}>
            <FieldLabel htmlFor="user-role">{t.roleLabel}</FieldLabel>
            <Select
              value={role}
              items={roleItems}
              onValueChange={(value) => value && setRole(value as Role)}
            >
              <SelectTrigger id="user-role" className="w-full" data-testid="user-form-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {t.roles[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {fieldError('role')}
          </Field>

          {isStudent ? (
            <>
              <Field data-invalid={errors.studentCode ? true : undefined}>
                <FieldLabel htmlFor="user-student-code">{t.studentCodeLabel}</FieldLabel>
                <Input
                  id="user-student-code"
                  name="studentCode"
                  autoComplete="off"
                  defaultValue={editing?.studentCode ?? ''}
                  required
                  {...field('studentCode')}
                  data-testid="user-form-student-code"
                />
                {!errors.studentCode ? (
                  <FieldDescription>{t.studentCodeHint}</FieldDescription>
                ) : null}
                {fieldError('studentCode')}
              </Field>

              <Field data-invalid={errors.cohortId ? true : undefined}>
                <FieldLabel htmlFor="user-cohort">{t.cohortLabel}</FieldLabel>
                <Select
                  value={cohortId}
                  items={cohortItems}
                  onValueChange={(value) => value && setCohortId(value)}
                >
                  <SelectTrigger id="user-cohort" className="w-full" data-testid="user-form-cohort">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_COHORT}>{t.cohortNone}</SelectItem>
                    {cohorts.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {!errors.cohortId ? <FieldDescription>{t.cohortHint}</FieldDescription> : null}
                {fieldError('cohortId')}
              </Field>
            </>
          ) : null}

          {formError ? (
            <p role="alert" className="text-sm text-destructive" data-testid="user-form-error">
              {formError}
            </p>
          ) : null}
        </FieldGroup>
        <DialogFooter className="mt-4">
          <Button type="button" variant="outline" onClick={onClose} data-testid="user-form-cancel">
            {t.cancel}
          </Button>
          <Button type="submit" disabled={pending} data-testid="user-form-submit">
            {pending ? (editing ? t.saving : t.creating) : editing ? t.save : t.create}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
