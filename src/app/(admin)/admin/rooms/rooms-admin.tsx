'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/patterns/empty-state';
import { ErrorState } from '@/components/patterns/error-state';
import { LoadingState } from '@/components/patterns/loading-state';
import { PageHeader } from '@/components/patterns/page-header';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { api } from '@/lib/api/client';
import { apiFieldErrors } from '@/lib/api/client-errors';
import type { components } from '@/lib/api/schema';
import { messages } from '@/modules/schedule/messages';
import { createRoomSchema, updateRoomSchema } from '@/modules/schedule/schemas';

type Room = components['schemas']['Room'];
type RoomType = components['schemas']['RoomType'];
type RoomFields = 'code' | 'building' | 'capacity' | 'type';
type FieldErrors = Partial<Record<RoomFields, string>>;
type FormTarget = 'create' | Room | null;
type StatusFilter = 'all' | 'true' | 'false';
type TypeFilter = 'all' | RoomType;
type RoomLoadResult =
  { key: string; status: 'success'; rooms: Room[] } | { key: string; status: 'error' };

const t = messages.rooms;
const ROOM_TYPES: RoomType[] = ['LECTURE', 'LAB', 'OTHER'];

function isRoomType(value: string): value is RoomType {
  return ROOM_TYPES.some((type) => type === value);
}

export function RoomsAdmin() {
  const [loadResult, setLoadResult] = useState<RoomLoadResult | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [target, setTarget] = useState<FormTarget>(null);
  const [confirm, setConfirm] = useState<Room | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [statusPending, setStatusPending] = useState(false);
  const [statusError, setStatusError] = useState(false);
  const requestKey = `${statusFilter}:${typeFilter}:${reloadCount}`;
  const currentResult = loadResult?.key === requestKey ? loadResult : null;
  const rooms = currentResult?.status === 'success' ? currentResult.rooms : null;
  const loadFailed = currentResult?.status === 'error';

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const query = {
          ...(statusFilter !== 'all' ? { isActive: statusFilter === 'true' } : {}),
          ...(typeFilter !== 'all' ? { type: typeFilter } : {}),
        };
        const { data } = await api.GET('/rooms', { params: { query } });
        if (cancelled) return;
        if (!data) {
          setLoadResult({ key: requestKey, status: 'error' });
          return;
        }
        setLoadResult({ key: requestKey, status: 'success', rooms: data.data });
      } catch {
        if (!cancelled) setLoadResult({ key: requestKey, status: 'error' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [requestKey, statusFilter, typeFilter]);

  async function changeRoomStatus() {
    if (!confirm) return;
    setStatusPending(true);
    setStatusError(false);
    try {
      const { data } = await api.PATCH('/rooms/{id}', {
        params: { path: { id: confirm.id } },
        body: { isActive: !confirm.isActive },
      });
      if (!data) {
        setStatusError(true);
        return;
      }
      toast.success(confirm.isActive ? t.toastDeactivated : t.toastReactivated);
      setConfirm(null);
      setReloadCount((count) => count + 1);
    } catch {
      setStatusError(true);
    } finally {
      setStatusPending(false);
    }
  }

  function saveRoom(_saved: Room, creating: boolean) {
    toast.success(creating ? t.toastCreated : t.toastSaved);
    setTarget(null);
    setReloadCount((count) => count + 1);
  }

  const retry = (
    <Button type="button" variant="outline" onClick={() => setReloadCount((count) => count + 1)}>
      {t.retry}
    </Button>
  );
  const statusItems: Record<StatusFilter, string> = {
    all: t.allStatuses,
    true: t.active,
    false: t.inactive,
  };
  const typeItems: Record<TypeFilter, string> = {
    all: t.allTypes,
    LECTURE: t.roomTypes.LECTURE,
    LAB: t.roomTypes.LAB,
    OTHER: t.roomTypes.OTHER,
  };

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title={t.title}
        description={t.description}
        action={
          <Button type="button" onClick={() => setTarget('create')} data-testid="rooms-new-button">
            {t.newRoom}
          </Button>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2" aria-label={t.title}>
        <Field>
          <FieldLabel htmlFor="rooms-status-filter">{t.statusFilterLabel}</FieldLabel>
          <Select
            value={statusFilter}
            items={statusItems}
            onValueChange={(value) => {
              if (value === 'all' || value === 'true' || value === 'false') {
                setStatusFilter(value);
              }
            }}
          >
            <SelectTrigger
              id="rooms-status-filter"
              className="w-full"
              data-testid="rooms-status-filter"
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
        <Field>
          <FieldLabel htmlFor="rooms-type-filter">{t.typeFilterLabel}</FieldLabel>
          <Select
            value={typeFilter}
            items={typeItems}
            onValueChange={(value) => {
              if (value === 'all' || (value && isRoomType(value))) setTypeFilter(value);
            }}
          >
            <SelectTrigger
              id="rooms-type-filter"
              className="w-full"
              data-testid="rooms-type-filter"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(typeItems).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </section>

      {rooms === null && !loadFailed ? <LoadingState label={t.loading} rows={3} /> : null}
      {loadFailed ? (
        <ErrorState title={t.loadErrorTitle} description={t.loadErrorDescription} action={retry} />
      ) : null}
      {rooms && rooms.length === 0 && !loadFailed ? (
        <EmptyState title={t.emptyTitle} description={t.emptyDescription} />
      ) : null}
      {rooms && rooms.length > 0 && !loadFailed ? (
        <section
          className="grid gap-4 md:grid-cols-2"
          aria-label={t.title}
          data-testid="rooms-list"
        >
          {rooms.map((room) => (
            <Card key={room.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div className="min-w-0 space-y-2">
                  <CardTitle className="break-words">{room.code}</CardTitle>
                  <div className="flex flex-wrap gap-2">
                    <Badge
                      variant="outline"
                      className={
                        room.isActive
                          ? 'border-transparent bg-success/10 text-success'
                          : 'border-transparent bg-muted text-muted-foreground'
                      }
                    >
                      {room.isActive ? t.active : t.inactive}
                    </Badge>
                    <Badge variant="secondary">{t.roomTypes[room.type]}</Badge>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setTarget(room)}
                  data-testid="room-edit-button"
                >
                  {t.editRoom}
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">{t.buildingLabel}</dt>
                    <dd>{room.building}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t.capacityLabel}</dt>
                    <dd>{room.capacity}</dd>
                  </div>
                </dl>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setStatusError(false);
                    setConfirm(room);
                  }}
                  data-testid="room-status-button"
                >
                  {room.isActive ? t.deactivate : t.reactivate}
                </Button>
              </CardContent>
            </Card>
          ))}
        </section>
      ) : null}

      <RoomFormDialog target={target} onClose={() => setTarget(null)} onSaved={saveRoom} />

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent data-testid="room-status-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.isActive ? t.deactivateTitle : t.reactivateTitle}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm
                ? confirm.isActive
                  ? t.deactivateDescription(confirm.code)
                  : t.reactivateDescription(confirm.code)
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {statusError ? (
            <p role="alert" className="text-sm text-destructive">
              {t.genericError}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={statusPending} data-testid="room-status-cancel">
              {t.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              variant={confirm?.isActive ? 'destructive' : 'default'}
              disabled={statusPending}
              onClick={() => void changeRoomStatus()}
              data-testid="room-status-confirm"
            >
              {confirm?.isActive ? t.deactivate : t.reactivate}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

function RoomFormDialog({
  target,
  onClose,
  onSaved,
}: {
  target: FormTarget;
  onClose: () => void;
  onSaved: (room: Room, creating: boolean) => void;
}) {
  const key = target === null ? 'closed' : target === 'create' ? 'create' : target.id;
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      {target !== null ? (
        <RoomForm key={key} target={target} onClose={onClose} onSaved={onSaved} />
      ) : null}
    </Dialog>
  );
}

function RoomForm({
  target,
  onClose,
  onSaved,
}: {
  target: 'create' | Room;
  onClose: () => void;
  onSaved: (room: Room, creating: boolean) => void;
}) {
  const editing = target === 'create' ? null : target;
  const [type, setType] = useState<RoomType>(editing?.type ?? 'LECTURE');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState(false);
  const [pending, setPending] = useState(false);
  const typeItems: Record<RoomType, string> = {
    LECTURE: t.roomTypes.LECTURE,
    LAB: t.roomTypes.LAB,
    OTHER: t.roomTypes.OTHER,
  };

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setFormError(false);
    const form = new FormData(event.currentTarget);
    const values = {
      code: String(form.get('code') ?? ''),
      building: String(form.get('building') ?? ''),
      capacity: Number(form.get('capacity')),
      type,
    };

    setPending(true);
    try {
      if (!editing) {
        const parsed = createRoomSchema.safeParse(values);
        if (!parsed.success) return setErrors(firstIssues(parsed.error.issues));
        const { data, error } = await api.POST('/rooms', { body: parsed.data });
        if (data) return onSaved(data.data, true);
        setErrors(apiFieldErrors(error) as FieldErrors);
        if (Object.keys(apiFieldErrors(error)).length === 0) setFormError(true);
        return;
      }

      const changes: Partial<Record<RoomFields, string | number>> = {};
      if (values.code.trim() !== editing.code) changes.code = values.code;
      if (values.building.trim() !== editing.building) changes.building = values.building;
      if (values.capacity !== editing.capacity) changes.capacity = values.capacity;
      if (type !== editing.type) changes.type = type;
      if (Object.keys(changes).length === 0) return onClose();

      const parsed = updateRoomSchema.safeParse(changes);
      if (!parsed.success) return setErrors(firstIssues(parsed.error.issues));
      const { data, error } = await api.PATCH('/rooms/{id}', {
        params: { path: { id: editing.id } },
        body: parsed.data,
      });
      if (data) return onSaved(data.data, false);
      setErrors(apiFieldErrors(error) as FieldErrors);
      if (Object.keys(apiFieldErrors(error)).length === 0) setFormError(true);
    } catch {
      setFormError(true);
    } finally {
      setPending(false);
    }
  }

  function firstIssues(issues: { path: PropertyKey[]; message: string }[]): FieldErrors {
    const found: FieldErrors = {};
    for (const issue of issues) {
      const field = issue.path[0];
      if (
        (field === 'code' || field === 'building' || field === 'capacity' || field === 'type') &&
        !found[field]
      ) {
        found[field] = issue.message;
      }
    }
    return found;
  }

  function field(name: RoomFields) {
    return {
      'aria-invalid': errors[name] ? true : undefined,
      'aria-describedby': errors[name] ? `room-${name}-error` : undefined,
    };
  }

  function fieldError(name: RoomFields) {
    return errors[name] ? <FieldError id={`room-${name}-error`}>{errors[name]}</FieldError> : null;
  }

  return (
    <DialogContent className="sm:max-w-md" data-testid="room-form-dialog">
      <DialogHeader>
        <DialogTitle>{editing ? t.editRoom : t.newRoom}</DialogTitle>
        <DialogDescription>{editing ? t.editDescription : t.createDescription}</DialogDescription>
      </DialogHeader>
      <form onSubmit={onSubmit} noValidate data-testid="room-form">
        <FieldGroup>
          <Field data-invalid={errors.code ? true : undefined}>
            <FieldLabel htmlFor="room-code">{t.codeLabel}</FieldLabel>
            <Input
              id="room-code"
              name="code"
              defaultValue={editing?.code ?? ''}
              maxLength={20}
              required
              {...field('code')}
              data-testid="room-code"
            />
            {fieldError('code')}
          </Field>
          <Field data-invalid={errors.building ? true : undefined}>
            <FieldLabel htmlFor="room-building">{t.buildingLabel}</FieldLabel>
            <Input
              id="room-building"
              name="building"
              defaultValue={editing?.building ?? ''}
              maxLength={60}
              required
              {...field('building')}
              data-testid="room-building"
            />
            {fieldError('building')}
          </Field>
          <Field data-invalid={errors.capacity ? true : undefined}>
            <FieldLabel htmlFor="room-capacity">{t.capacityLabel}</FieldLabel>
            <Input
              id="room-capacity"
              name="capacity"
              type="number"
              min={1}
              max={1000}
              step={1}
              defaultValue={editing?.capacity ?? 40}
              required
              {...field('capacity')}
              data-testid="room-capacity"
            />
            {fieldError('capacity')}
          </Field>
          <Field data-invalid={errors.type ? true : undefined}>
            <FieldLabel htmlFor="room-type">{t.typeLabel}</FieldLabel>
            <Select
              value={type}
              items={typeItems}
              onValueChange={(value) => {
                if (value && isRoomType(value)) setType(value);
              }}
            >
              <SelectTrigger id="room-type" className="w-full" data-testid="room-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROOM_TYPES.map((roomType) => (
                  <SelectItem key={roomType} value={roomType}>
                    {typeItems[roomType]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {fieldError('type')}
          </Field>
          {formError ? (
            <p role="alert" className="text-sm text-destructive">
              {t.genericError}
            </p>
          ) : null}
        </FieldGroup>
        <DialogFooter className="mt-6">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            {t.cancel}
          </Button>
          <Button type="submit" disabled={pending} data-testid="room-save-button">
            {pending ? (editing ? t.saving : t.creating) : editing ? t.save : t.create}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
