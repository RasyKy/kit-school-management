'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api/client';
import { apiErrorMessage, apiFieldErrors } from '@/lib/api/client-errors';
import { messages } from '@/modules/portal/messages';
import {
  createAnnouncementSchema,
  updateAnnouncementSchema,
  type CreateAnnouncementInput,
  type UpdateAnnouncementInput,
} from '@/modules/portal/schemas';
import { fromDateTimeInput, toDateTimeInput } from '@/modules/portal/format';
import type { AnnouncementDto, PostingOptions } from '@/modules/portal/service';

const t = messages.announcements;
const BODY_MAX = 5000;
const FIELDS = ['title', 'body', 'audience', 'cohortId', 'sectionId', 'expiresAt'] as const;
type FieldName = (typeof FIELDS)[number];
type Errors = Partial<Record<FieldName, string>>;
type Audience = PostingOptions['audiences'][number];

/** Create (no `existing`) or edit (PATCH only what changed) an announcement. */
export function AnnouncementForm({
  options,
  existing,
}: {
  options: PostingOptions;
  existing?: AnnouncementDto;
}) {
  const router = useRouter();
  const [audience, setAudience] = useState<Audience>(
    existing?.audience ?? options.audiences[0] ?? 'SECTION',
  );
  const [cohortId, setCohortId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [pinned, setPinned] = useState(false);
  const [bodyLength, setBodyLength] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const audienceItems = Object.fromEntries(options.audiences.map((a) => [a, t.audienceLabels[a]]));
  const cohortItems = Object.fromEntries(options.cohorts.map((c) => [c.id, c.name]));
  const sectionItems = Object.fromEntries(options.sections.map((s) => [s.id, s.name]));

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const form = new FormData(event.currentTarget);
    const expires = String(form.get('expiresAt') ?? '');
    const expiresAt = expires ? fromDateTimeInput(expires) : null;
    if (expires && !expiresAt) return setErrors({ expiresAt: t.expiresInvalid });
    const title = String(form.get('title') ?? '');
    const body = String(form.get('body') ?? '');
    const target = {
      ...(audience === 'COHORT' ? { cohortId: cohortId || undefined } : {}),
      ...(audience === 'SECTION' ? { sectionId: sectionId || undefined } : {}),
    };

    let request: Record<string, unknown>;
    if (!existing) {
      request = { title, body, audience, ...target, pinned, ...(expiresAt ? { expiresAt } : {}) };
    } else {
      // Edit: send only what changed, so a teacher fixing a typo is not re-checked against the class.
      const sameTarget =
        audience === existing.audience &&
        (audience !== 'COHORT' || cohortId === existing.cohortId) &&
        (audience !== 'SECTION' || sectionId === existing.sectionId);
      request = {
        ...(title.trim() !== existing.title ? { title } : {}),
        ...(body.trim() !== existing.body ? { body } : {}),
        ...(pinned !== existing.pinned ? { pinned } : {}),
        ...(expiresAt !== (existing.expiresAt ?? null) ? { expiresAt } : {}),
        ...(sameTarget ? {} : { audience, ...target }),
      };
      if (Object.keys(request).length === 0) return router.push(`/announcements/${existing.id}`);
    }

    const parsed = existing
      ? updateAnnouncementSchema.safeParse(request)
      : createAnnouncementSchema.safeParse(request);
    if (!parsed.success) {
      const found: Errors = {};
      for (const issue of parsed.error.issues) {
        const name = issue.path[0] as FieldName | undefined;
        if (name && FIELDS.includes(name) && !found[name]) found[name] = issue.message;
      }
      return setErrors(found);
    }
    setErrors({});

    setPending(true);
    try {
      // The schema parsed above is the one for this mode, so the body has the matching shape.
      const { data, error } = existing
        ? await api.PATCH('/announcements/{id}', {
            params: { path: { id: existing.id } },
            body: parsed.data as UpdateAnnouncementInput,
          })
        : await api.POST('/announcements', { body: parsed.data as CreateAnnouncementInput });
      if (data) {
        router.push(`/announcements/${data.data.id}`);
        router.refresh();
        return;
      }
      const fields = apiFieldErrors(error) as Errors;
      if (Object.keys(fields).length > 0) setErrors(fields);
      else setFormError(apiErrorMessage(error) ?? t.genericError);
    } catch {
      setFormError(t.genericError);
    } finally {
      setPending(false);
    }
  }

  const aria = (name: FieldName) => ({
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `announcement-${name}-error` : undefined,
  });
  const fieldError = (name: FieldName) =>
    errors[name] ? <FieldError id={`announcement-${name}-error`}>{errors[name]}</FieldError> : null;

  return (
    <form onSubmit={onSubmit} noValidate data-testid="announcement-form">
      <FieldGroup>
        <Field data-invalid={errors.title ? true : undefined}>
          <FieldLabel htmlFor="announcement-title">{t.titleLabel}</FieldLabel>
          <Input
            id="announcement-title"
            name="title"
            defaultValue={existing?.title}
            autoComplete="off"
            maxLength={120}
            required
            {...aria('title')}
            data-testid="announcement-title"
          />
          {fieldError('title')}
        </Field>

        <Field data-invalid={errors.body ? true : undefined}>
          <FieldLabel htmlFor="announcement-body">{t.bodyLabel}</FieldLabel>
          <Textarea
            id="announcement-body"
            name="body"
            defaultValue={existing?.body}
            rows={8}
            required
            onChange={(event) => setBodyLength(event.target.value.length)}
            {...aria('body')}
            data-testid="announcement-body"
          />
          <FieldDescription>
            {t.bodyHint} {t.counter(bodyLength, BODY_MAX)}
          </FieldDescription>
          {fieldError('body')}
        </Field>

        <Field data-invalid={errors.audience ? true : undefined}>
          <FieldLabel htmlFor="announcement-audience">{t.audienceLabel}</FieldLabel>
          <Select
            value={audience}
            items={audienceItems}
            onValueChange={(value) => value && setAudience(value as Audience)}
          >
            <SelectTrigger
              id="announcement-audience"
              className="w-full"
              data-testid="announcement-audience"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.audiences.map((a) => (
                <SelectItem key={a} value={a}>
                  {t.audienceLabels[a]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {fieldError('audience')}
        </Field>

        {audience === 'COHORT' ? (
          <Field data-invalid={errors.cohortId ? true : undefined}>
            <FieldLabel htmlFor="announcement-cohort">{t.cohortLabel}</FieldLabel>
            <Select
              value={cohortId}
              items={cohortItems}
              onValueChange={(value) => setCohortId(value ?? '')}
            >
              <SelectTrigger
                id="announcement-cohort"
                className="w-full"
                data-testid="announcement-cohort"
              >
                <SelectValue placeholder={t.choose} />
              </SelectTrigger>
              <SelectContent>
                {options.cohorts.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {fieldError('cohortId')}
          </Field>
        ) : null}

        {audience === 'SECTION' ? (
          <Field data-invalid={errors.sectionId ? true : undefined}>
            <FieldLabel htmlFor="announcement-section">{t.sectionLabel}</FieldLabel>
            <Select
              value={sectionId}
              items={sectionItems}
              onValueChange={(value) => setSectionId(value ?? '')}
            >
              <SelectTrigger
                id="announcement-section"
                className="w-full"
                data-testid="announcement-section"
              >
                <SelectValue placeholder={t.choose} />
              </SelectTrigger>
              <SelectContent>
                {options.sections.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {fieldError('sectionId')}
          </Field>
        ) : null}

        <Field orientation="horizontal">
          <Checkbox
            id="announcement-pinned"
            checked={pinned}
            onCheckedChange={(value) => setPinned(value === true)}
            data-testid="announcement-pinned"
          />
          <div className="space-y-1">
            <FieldLabel htmlFor="announcement-pinned">{t.pinnedLabel}</FieldLabel>
            <FieldDescription>{t.pinnedHint}</FieldDescription>
          </div>
        </Field>

        <Field data-invalid={errors.expiresAt ? true : undefined}>
          <FieldLabel htmlFor="announcement-expires">{t.expiresLabel}</FieldLabel>
          <Input
            id="announcement-expires"
            name="expiresAt"
            type="datetime-local"
            defaultValue={existing?.expiresAt ? toDateTimeInput(existing.expiresAt) : undefined}
            {...aria('expiresAt')}
            data-testid="announcement-expires"
          />
          {fieldError('expiresAt')}
        </Field>

        {formError ? (
          <p role="alert" className="text-sm text-destructive" data-testid="announcement-error">
            {formError}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Link
            href={existing ? `/announcements/${existing.id}` : '/announcements'}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t.cancel}
          </Link>
          <Button type="submit" disabled={pending} data-testid="announcement-submit">
            {pending ? (existing ? t.saving : t.publishing) : existing ? t.save : t.publish}
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
