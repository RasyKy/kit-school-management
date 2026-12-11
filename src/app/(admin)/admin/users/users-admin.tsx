'use client';

import { useEffect, useState } from 'react';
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
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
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
import { apiErrorMessage } from '@/lib/api/client-errors';
import type { components } from '@/lib/api/schema';
import { messages } from '@/modules/platform/messages';
import type { CohortOption } from '@/modules/platform/service';
import { ImportDialog } from './import-dialog';
import { TemporaryPasswordDialog } from './temporary-password-dialog';
import { UserFormDialog } from './user-form-dialog';

type User = components['schemas']['User'];
type Role = components['schemas']['Role'];

const t = messages.users;
const PAGE_SIZE = 20;
const ALL = 'all';
const SEARCH_DELAY_MS = 300;

type Confirm = { kind: 'deactivate' | 'reactivate' | 'reset'; user: User } | null;

export function UsersAdmin({
  cohorts,
  currentUserId,
}: {
  cohorts: CohortOption[];
  currentUserId: string;
}) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState(''); // the search text after the typing pause
  const [role, setRole] = useState<string>(ALL);
  const [status, setStatus] = useState<string>(ALL);
  const [page, setPage] = useState(1);

  const [reloadCount, setReloadCount] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    users: User[] | null;
    total: number;
    failed: boolean;
  }>({ key: '', users: null, total: 0, failed: false });
  // "Loading" means the newest request has not been answered yet; no state is set before the await.
  const key = [page, query, role, status, reloadCount].join('|');
  const loading = result.key !== key;
  const users = result.users;
  const total = result.total;
  const failed = result.failed && !loading;
  const reload = () => setReloadCount((n) => n + 1);

  const [importOpen, setImportOpen] = useState(false);
  const [importRun, setImportRun] = useState(0);
  const [formTarget, setFormTarget] = useState<'create' | User | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [confirming, setConfirming] = useState(false);
  const [shownPassword, setShownPassword] = useState<{ name: string; password: string } | null>(
    null,
  );

  const cohortName = new Map(cohorts.map((c) => [c.id, c.name]));
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.GET('/users', {
          params: {
            query: {
              page,
              pageSize: PAGE_SIZE,
              ...(query ? { q: query } : {}),
              ...(role !== ALL ? { role: role as Role } : {}),
              ...(status !== ALL ? { isActive: status === 'active' } : {}),
            },
          },
        });
        if (cancelled) return;
        setResult((prev) =>
          data
            ? { key, users: data.data, total: data.total, failed: false }
            : { ...prev, key, failed: true },
        );
      } catch {
        if (!cancelled) setResult((prev) => ({ ...prev, key, failed: true }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key, page, query, role, status]);

  // Search waits for a pause in typing instead of asking the server for every letter.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search]);

  async function runConfirmed() {
    if (!confirm) return;
    setConfirming(true);
    const { user, kind } = confirm;
    try {
      if (kind === 'reset') {
        const { data, error } = await api.POST('/users/{id}/reset-password', {
          params: { path: { id: user.id } },
        });
        if (!data) return toast.error(apiErrorMessage(error) ?? t.genericError);
        setShownPassword({ name: user.name, password: data.data.temporaryPassword });
        toast.success(t.toastReset);
      } else {
        const { error } = await api.PATCH('/users/{id}', {
          params: { path: { id: user.id } },
          body: { isActive: kind === 'reactivate' },
        });
        if (error) return toast.error(apiErrorMessage(error) ?? t.genericError);
        toast.success(kind === 'deactivate' ? t.toastDeactivated : t.toastReactivated);
      }
      setConfirm(null);
      reload();
    } catch {
      toast.error(t.genericError);
    } finally {
      setConfirming(false);
    }
  }

  const roleFilterItems: Record<string, string> = {
    [ALL]: t.filterAll,
    STUDENT: t.roles.STUDENT,
    TEACHER: t.roles.TEACHER,
    ADMIN: t.roles.ADMIN,
  };
  const statusFilterItems: Record<string, string> = {
    [ALL]: t.filterAll,
    active: t.statusActive,
    inactive: t.statusInactive,
  };

  const actions = (user: User) => {
    const isSelf = user.id === currentUserId;
    return (
      <div className="flex flex-wrap gap-1" role="group" aria-label={t.rowActions(user.name)}>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setFormTarget(user)}
          data-testid="user-edit"
        >
          {t.edit}
        </Button>
        {!isSelf ? (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setConfirm({ kind: 'reset', user })}
              data-testid="user-reset-password"
            >
              {t.resetPassword}
            </Button>
            {user.isActive ? (
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={() => setConfirm({ kind: 'deactivate', user })}
                data-testid="user-deactivate"
              >
                {t.deactivate}
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setConfirm({ kind: 'reactivate', user })}
                data-testid="user-reactivate"
              >
                {t.reactivate}
              </Button>
            )}
          </>
        ) : null}
      </div>
    );
  };

  const statusBadge = (user: User) => (
    <div className="flex flex-wrap items-center gap-1">
      {user.isActive ? (
        <Badge variant="outline" className="border-transparent bg-success/10 text-success">
          {t.statusActive}
        </Badge>
      ) : (
        <Badge variant="destructive">{t.statusInactive}</Badge>
      )}
      {user.mustChangePassword ? (
        <Badge variant="outline" className="border-transparent bg-warning/10 text-warning">
          {t.mustChangeBadge}
        </Badge>
      ) : null}
    </div>
  );

  const cohortLabel = (user: User) =>
    user.cohortId
      ? (cohortName.get(user.cohortId) ?? '')
      : user.role === 'STUDENT'
        ? t.noCohort
        : '';

  const confirmCopy =
    confirm &&
    {
      deactivate: {
        title: t.deactivateTitle(confirm.user.name),
        body: t.deactivateBody,
        action: t.deactivateConfirm,
      },
      reactivate: {
        title: t.reactivateTitle(confirm.user.name),
        body: t.reactivateBody,
        action: t.reactivateConfirm,
      },
      reset: { title: t.resetTitle(confirm.user.name), body: t.resetBody, action: t.resetConfirm },
    }[confirm.kind];

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title={t.title}
        description={t.description}
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setImportRun((n) => n + 1); // a new key: every opening starts from step 1
                setImportOpen(true);
              }}
              data-testid="users-import-button"
            >
              {t.importButton}
            </Button>
            <Button
              type="button"
              onClick={() => setFormTarget('create')}
              data-testid="users-new-button"
            >
              {t.newUser}
            </Button>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-4">
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="users-search">{t.searchLabel}</FieldLabel>
          <Input
            id="users-search"
            type="search"
            value={search}
            placeholder={t.searchPlaceholder}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="users-search"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="users-role-filter">{t.roleFilterLabel}</FieldLabel>
          <Select
            value={role}
            items={roleFilterItems}
            onValueChange={(value) => {
              setRole(value ?? ALL);
              setPage(1);
            }}
          >
            <SelectTrigger
              id="users-role-filter"
              className="w-full"
              data-testid="users-role-filter"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(roleFilterItems).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="users-status-filter">{t.statusFilterLabel}</FieldLabel>
          <Select
            value={status}
            items={statusFilterItems}
            onValueChange={(value) => {
              setStatus(value ?? ALL);
              setPage(1);
            }}
          >
            <SelectTrigger
              id="users-status-filter"
              className="w-full"
              data-testid="users-status-filter"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(statusFilterItems).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      {failed && !users ? (
        <ErrorState
          title={t.loadErrorTitle}
          description={t.loadErrorDescription}
          action={
            <Button type="button" variant="outline" onClick={reload}>
              {t.retry}
            </Button>
          }
        />
      ) : loading && !users ? (
        <LoadingState label={t.loading} rows={6} />
      ) : users && users.length === 0 ? (
        <EmptyState title={t.emptyTitle} description={t.emptyDescription} />
      ) : users ? (
        <div className={loading ? 'space-y-4 opacity-60' : 'space-y-4'} aria-busy={loading}>
          {failed ? (
            <p role="alert" className="text-sm text-destructive">
              {t.loadErrorTitle}
            </p>
          ) : null}

          {/* From md up: a table. On a phone: one card per user, no sideways scrolling. */}
          <div className="hidden md:block" data-testid="users-table">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.columns.name}</TableHead>
                  <TableHead>{t.columns.role}</TableHead>
                  <TableHead>{t.columns.studentCode}</TableHead>
                  <TableHead>{t.columns.cohort}</TableHead>
                  <TableHead>{t.columns.status}</TableHead>
                  <TableHead>{t.columns.actions}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id} data-testid="user-row" data-email={user.email}>
                    <TableCell>
                      <div className="font-medium">
                        {user.name}
                        {user.id === currentUserId ? (
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            ({t.you})
                          </span>
                        ) : null}
                      </div>
                      <div className="text-xs text-muted-foreground">{user.email}</div>
                    </TableCell>
                    <TableCell>{t.roles[user.role]}</TableCell>
                    <TableCell>{user.studentCode ?? ''}</TableCell>
                    <TableCell>{cohortLabel(user)}</TableCell>
                    <TableCell>{statusBadge(user)}</TableCell>
                    <TableCell>{actions(user)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ul className="space-y-3 md:hidden" data-testid="users-cards">
            {users.map((user) => (
              <li
                key={user.id}
                className="space-y-3 rounded-lg border bg-card p-4 text-card-foreground"
                data-testid="user-card"
                data-email={user.email}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {user.name}
                      {user.id === currentUserId ? (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          ({t.you})
                        </span>
                      ) : null}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                  </div>
                  <span className="shrink-0 text-sm">{t.roles[user.role]}</span>
                </div>
                {user.studentCode || cohortLabel(user) ? (
                  <p className="text-sm text-muted-foreground">
                    {[user.studentCode, cohortLabel(user)].filter(Boolean).join(' · ')}
                  </p>
                ) : null}
                {statusBadge(user)}
                {actions(user)}
              </li>
            ))}
          </ul>

          <nav className="flex items-center justify-between gap-2" aria-label={t.title}>
            <p className="text-sm text-muted-foreground" data-testid="users-total">
              {t.total(total)}
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                data-testid="users-prev"
              >
                {t.previous}
              </Button>
              <span className="text-sm" data-testid="users-page">
                {t.pageOf(page, pages)}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= pages || loading}
                onClick={() => setPage((p) => Math.min(pages, p + 1))}
                data-testid="users-next"
              >
                {t.next}
              </Button>
            </div>
          </nav>
        </div>
      ) : null}

      <UserFormDialog
        target={formTarget}
        cohorts={cohorts}
        onClose={() => setFormTarget(null)}
        onSaved={({ user, temporaryPassword }) => {
          const created = temporaryPassword !== undefined;
          setFormTarget(null);
          toast.success(created ? t.toastCreated : t.toastSaved);
          if (created) setShownPassword({ name: user.name, password: temporaryPassword });
          reload();
        }}
      />

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent data-testid="user-confirm-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmCopy?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirmCopy?.body}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="user-confirm-cancel">{t.cancel}</AlertDialogCancel>
            <AlertDialogAction
              variant={confirm?.kind === 'reactivate' ? 'default' : 'destructive'}
              disabled={confirming}
              onClick={() => void runConfirmed()}
              data-testid="user-confirm-action"
            >
              {confirmCopy?.action}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <TemporaryPasswordDialog shown={shownPassword} onClose={() => setShownPassword(null)} />

      <ImportDialog
        key={importRun}
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(created) => {
          if (created > 0) toast.success(t.toastImported);
          reload();
        }}
      />
    </main>
  );
}
