import { APIError } from 'better-auth/api';
import { hashPassword } from 'better-auth/crypto';
import { Prisma } from '@/generated/prisma/client';
import type { Role } from '@/generated/prisma/enums';
import { ApiError } from '@/lib/api/errors';
import type { components } from '@/lib/api/schema';
import { audit } from '@/lib/audit';
import { auth } from '@/lib/auth';
import { throttleKey } from '@/lib/auth-throttle-rules';
import { db } from '@/lib/db';
import { generateTemporaryPassword } from '@/lib/passwords';
import type { AppSession } from '@/lib/rbac';
import { messages } from './messages';
import type {
  ChangePasswordInput,
  CreateUserInput,
  ListUsersQuery,
  UpdateUserInput,
} from './schemas';

// Business logic of the platform module (owner A). Takes plain inputs, returns plain data.
// Route handlers stay thin and call into here.

type Me = components['schemas']['Me'];
type UserDto = components['schemas']['User'];

const t = messages.users;

// ---------------------------------------------------------------------------------------------
// Current user (A-04)
// ---------------------------------------------------------------------------------------------

/** The current user's profile (GET /me, PRT-03). `permissions` lets the UI hide menus; the server still checks. */
export async function getMe(session: AppSession): Promise<Me> {
  const user = await db.user.findUniqueOrThrow({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      studentCode: true,
      mustChangePassword: true,
      cohortMembership: { select: { cohort: { select: { id: true, name: true } } } },
    },
  });
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    permissions: [...session.permissions],
    studentCode: user.studentCode,
    mustChangePassword: user.mustChangePassword,
    cohort: user.cohortMembership?.cohort ?? null,
  };
}

/**
 * POST /me/password (PRT-03): check the current password, set the new one, sign out every other
 * device and clear `mustChangePassword`. Better Auth issues a fresh session for this device, so
 * the Set-Cookie headers it returns must reach the browser; they are handed back to the route.
 */
export async function changeOwnPassword(
  headers: Headers,
  session: AppSession,
  input: ChangePasswordInput,
): Promise<Headers> {
  let cookies: Headers;
  try {
    const result = await auth.api.changePassword({
      headers,
      body: {
        currentPassword: input.currentPassword,
        newPassword: input.newPassword,
        revokeOtherSessions: true,
      },
      returnHeaders: true,
    });
    cookies = result.headers;
  } catch (err) {
    // Better Auth answers a wrong current password with INVALID_PASSWORD (400).
    if (err instanceof APIError && err.statusCode === 400) {
      const message = messages.changePassword.currentWrong;
      throw new ApiError('VALIDATION', message, {
        fieldErrors: { currentPassword: [message] },
        formErrors: [],
      });
    }
    throw err;
  }
  await db.user.update({ where: { id: session.userId }, data: { mustChangePassword: false } });
  return cookies;
}

// ---------------------------------------------------------------------------------------------
// User administration (A-08, PRT-05)
// ---------------------------------------------------------------------------------------------

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  studentCode: true,
  isActive: true,
  mustChangePassword: true,
  createdAt: true,
  cohortMembership: { select: { cohortId: true } },
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

function toUserDto(user: UserRow): UserDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    studentCode: user.studentCode,
    cohortId: user.cohortMembership?.cohortId ?? null,
    isActive: user.isActive,
    mustChangePassword: user.mustChangePassword,
    createdAt: user.createdAt.toISOString(),
  };
}

/** An error the form can show under one field: same `details` shape as a Zod validation error. */
function fieldFailure(code: 'VALIDATION' | 'CONFLICT', field: string, message: string): ApiError {
  return new ApiError(code, message, { fieldErrors: { [field]: [message] }, formErrors: [] });
}

const notFound = () => new ApiError('NOT_FOUND', t.notFound);

/** Two admins saving the same email at once: the database constraint wins, so say it politely. */
function translateUniqueViolation(err: unknown): unknown {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    return JSON.stringify(err.meta ?? {}).includes('studentCode')
      ? fieldFailure('CONFLICT', 'studentCode', t.studentCodeTaken)
      : fieldFailure('CONFLICT', 'email', t.emailTaken);
  }
  return err;
}

async function assertCohortExists(cohortId: string): Promise<void> {
  const cohort = await db.cohort.findUnique({ where: { id: cohortId }, select: { id: true } });
  if (!cohort) throw fieldFailure('VALIDATION', 'cohortId', t.cohortMissing);
}

async function assertStudentCodeFree(studentCode: string, exceptUserId?: string): Promise<void> {
  const taken = await db.user.findFirst({
    where: { studentCode, ...(exceptUserId ? { id: { not: exceptUserId } } : {}) },
    select: { id: true },
  });
  if (taken) throw fieldFailure('CONFLICT', 'studentCode', t.studentCodeTaken);
}

export type UserPage = { data: UserDto[]; page: number; pageSize: number; total: number };

/** GET /users: filter by role, cohort, active flag and a search over name, email and student code. */
export async function listUsers(query: ListUsersQuery): Promise<UserPage> {
  const where: Prisma.UserWhereInput = {
    ...(query.role ? { role: query.role } : {}),
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    ...(query.cohortId ? { cohortMembership: { is: { cohortId: query.cohortId } } } : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: 'insensitive' } },
            { email: { contains: query.q, mode: 'insensitive' } },
            { studentCode: { contains: query.q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
  const [total, rows] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      select: userSelect,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ]);
  return { data: rows.map(toUserDto), page: query.page, pageSize: query.pageSize, total };
}

export async function getUser(id: string): Promise<UserDto> {
  const user = await db.user.findUnique({ where: { id }, select: userSelect });
  if (!user) throw notFound();
  return toUserDto(user);
}

/**
 * POST /users. The account gets a random temporary password and must change it at first sign-in.
 * The password is returned once and only its hash is stored.
 */
export async function createUser(
  actor: AppSession,
  input: CreateUserInput,
): Promise<{ user: UserDto; temporaryPassword: string }> {
  if (await db.user.findUnique({ where: { email: input.email }, select: { id: true } })) {
    throw fieldFailure('CONFLICT', 'email', t.emailTaken);
  }
  if (input.studentCode) await assertStudentCodeFree(input.studentCode);
  if (input.cohortId) await assertCohortExists(input.cohortId);

  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);

  let created: UserRow;
  try {
    created = await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          role: input.role,
          studentCode: input.studentCode ?? null,
          mustChangePassword: true,
          isActive: true,
          emailVerified: true,
        },
        select: { id: true },
      });
      await tx.account.create({
        data: {
          userId: user.id,
          accountId: user.id,
          providerId: 'credential',
          password: passwordHash,
        },
      });
      if (input.cohortId) {
        await tx.cohortMember.create({ data: { userId: user.id, cohortId: input.cohortId } });
      }
      return tx.user.findUniqueOrThrow({ where: { id: user.id }, select: userSelect });
    });
  } catch (err) {
    throw translateUniqueViolation(err);
  }

  await audit(actor, 'user.create', {
    type: 'User',
    id: created.id,
    metadata: { role: input.role },
  });
  return { user: toUserDto(created), temporaryPassword };
}

/**
 * PATCH /users/{id}: rename, change role, student code or cohort, deactivate or reactivate.
 * Deactivating deletes the user's sessions, so they are signed out at once.
 */
export async function updateUser(
  actor: AppSession,
  id: string,
  input: UpdateUserInput,
): Promise<UserDto> {
  const current = await db.user.findUnique({ where: { id }, select: userSelect });
  if (!current) throw notFound();

  const nextRole: Role = input.role ?? current.role;
  const nextActive = input.isActive ?? current.isActive;
  const isStudent = nextRole === 'STUDENT';
  const currentCohortId = current.cohortMembership?.cohortId ?? null;

  // Student code and cohort exist for students only; leaving the student role clears them.
  if (!isStudent && input.studentCode) {
    throw fieldFailure('VALIDATION', 'studentCode', t.studentCodeNotForRole);
  }
  if (!isStudent && input.cohortId) {
    throw fieldFailure('VALIDATION', 'cohortId', t.cohortNotForRole);
  }
  const nextStudentCode = isStudent
    ? input.studentCode !== undefined
      ? input.studentCode
      : current.studentCode
    : null;
  const nextCohortId = isStudent
    ? input.cohortId !== undefined
      ? input.cohortId
      : currentCohortId
    : null;
  if (isStudent && !nextStudentCode) {
    throw fieldFailure('VALIDATION', 'studentCode', t.studentCodeRequired);
  }
  if (nextStudentCode && nextStudentCode !== current.studentCode) {
    await assertStudentCodeFree(nextStudentCode, id);
  }
  if (nextCohortId && nextCohortId !== currentCohortId) await assertCohortExists(nextCohortId);

  // Safety rules, so the system cannot lock itself out. Only an active admin can call this, so
  // forbidding self-deactivation and self-demotion also guarantees one active admin always remains.
  if (actor.userId === id && (!nextActive || nextRole !== current.role)) {
    throw new ApiError('CONFLICT', t.cannotChangeOwnAccess);
  }
  if (current.role === 'TEACHER' && nextRole !== 'TEACHER') {
    const sections = await db.section.count({ where: { teacherId: id } });
    if (sections > 0) throw new ApiError('CONFLICT', t.teacherHasSections(sections));
  }

  const updated = await db
    .$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          role: nextRole,
          studentCode: nextStudentCode,
          isActive: nextActive,
        },
      });
      if (nextCohortId !== currentCohortId) {
        await tx.cohortMember.deleteMany({ where: { userId: id } });
        if (nextCohortId)
          await tx.cohortMember.create({ data: { userId: id, cohortId: nextCohortId } });
      }
      if (current.isActive && !nextActive) await tx.session.deleteMany({ where: { userId: id } });
      return tx.user.findUniqueOrThrow({ where: { id }, select: userSelect });
    })
    .catch((err: unknown) => {
      throw translateUniqueViolation(err);
    });

  const action =
    current.isActive && !nextActive
      ? 'user.deactivate'
      : !current.isActive && nextActive
        ? 'user.reactivate'
        : 'user.update';
  // Field names only, never values (docs/seed-plan.md and the AuditLog schema comment).
  await audit(actor, action, {
    type: 'User',
    id,
    metadata: {
      fields: Object.keys(input).filter((k) => input[k as keyof UpdateUserInput] !== undefined),
    },
  });
  return toUserDto(updated);
}

/**
 * POST /users/{id}/reset-password: a new temporary password, `mustChangePassword` set, every
 * session deleted and any sign-in lockout cleared. Returned once.
 */
export async function resetUserPassword(
  actor: AppSession,
  id: string,
): Promise<{ temporaryPassword: string }> {
  if (actor.userId === id) throw new ApiError('CONFLICT', t.cannotResetOwnPassword);
  const user = await db.user.findUnique({ where: { id }, select: { id: true, email: true } });
  if (!user) throw notFound();

  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);
  await db.$transaction(async (tx) => {
    const updated = await tx.account.updateMany({
      where: { userId: id, providerId: 'credential' },
      data: { password: passwordHash },
    });
    if (updated.count === 0) {
      await tx.account.create({
        data: { userId: id, accountId: id, providerId: 'credential', password: passwordHash },
      });
    }
    await tx.user.update({ where: { id }, data: { mustChangePassword: true } });
    await tx.session.deleteMany({ where: { userId: id } });
    await tx.loginThrottle.deleteMany({ where: { key: throttleKey(user.email) } });
  });

  await audit(actor, 'user.reset_password', { type: 'User', id });
  return { temporaryPassword };
}

export type UserCounts = Record<Role, number> & { total: number };

/** Active users by role, for the admin dashboard and setup checklist (`platform.countUsers`). */
export async function countUsers(): Promise<UserCounts> {
  const groups = await db.user.groupBy({
    by: ['role'],
    where: { isActive: true },
    _count: { _all: true },
  });
  const counts: UserCounts = { STUDENT: 0, TEACHER: 0, ADMIN: 0, total: 0 };
  for (const group of groups) {
    counts[group.role] = group._count._all;
    counts.total += group._count._all;
  }
  return counts;
}

export type TermOption = { id: string; name: string; isCurrent: boolean };

/** Terms for the timetable import's term dropdown, newest first. Read-only: terms belong to the schedule module. */
export async function listTermOptions(): Promise<TermOption[]> {
  return db.term.findMany({
    select: { id: true, name: true, isCurrent: true },
    orderBy: { startDate: 'desc' },
  });
}

export type CohortOption = { id: string; name: string };

/** Cohorts for the student cohort dropdown. Read-only: cohorts are managed by the schedule module. */
export async function listCohortOptions(): Promise<CohortOption[]> {
  return db.cohort.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } });
}
