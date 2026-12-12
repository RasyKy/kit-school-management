// Business logic and row-level checks for the schedule module (owner B).
// Takes plain inputs, returns plain data. Route handlers stay thin and call into here.
import { Prisma } from '@/generated/prisma/client';
import type {
  Cohort as PrismaCohort,
  Room as PrismaRoom,
  Term as PrismaTerm,
} from '@/generated/prisma/client';
import { ApiError } from '@/lib/api/errors';
import type { components } from '@/lib/api/schema';
import { audit } from '@/lib/audit';
import { db } from '@/lib/db';
import type { AppSession } from '@/lib/rbac';
import { messages } from './messages';
import type {
  CreateCohortInput,
  CreateRoomInput,
  CreateTermInput,
  ListRoomsQuery,
  UpdateCohortInput,
  UpdateRoomInput,
  UpdateTermInput,
} from './schemas';

type TermDto = components['schemas']['Term'];
type CohortDto = components['schemas']['Cohort'];
type RoomDto = components['schemas']['Room'];
type CohortWithCount = PrismaCohort & { _count: { members: number } };

const t = messages.terms;
const c = messages.cohorts;
const r = messages.rooms;

function toUtcDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function toDateString(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function toTermDto(term: PrismaTerm): TermDto {
  return {
    id: term.id,
    name: term.name,
    startDate: toDateString(term.startDate),
    endDate: toDateString(term.endDate),
    isCurrent: term.isCurrent,
  };
}

function toCohortDto(cohort: CohortWithCount): CohortDto {
  return {
    id: cohort.id,
    name: cohort.name,
    programme: cohort.programme,
    year: cohort.year,
    memberCount: cohort._count.members,
  };
}

function toRoomDto(room: PrismaRoom): RoomDto {
  return {
    id: room.id,
    code: room.code,
    building: room.building,
    capacity: room.capacity,
    type: room.type,
    isActive: room.isActive,
  };
}

function fieldFailure(code: 'VALIDATION' | 'CONFLICT', field: string, message: string): ApiError {
  return new ApiError(code, message, { fieldErrors: { [field]: [message] }, formErrors: [] });
}

function translateTermError(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      const target = String(error.meta?.target ?? '');
      if (target.includes('name')) return fieldFailure('CONFLICT', 'name', t.nameTaken);
      return new ApiError('CONFLICT', t.currentConflict);
    }
    if (error.code === 'P2025') return new ApiError('NOT_FOUND', 'Term not found.');
  }
  return error;
}

function checkStoredDateRange(startDate: Date, endDate: Date): void {
  if (endDate <= startDate) {
    throw fieldFailure('VALIDATION', 'endDate', t.dateOrder);
  }
}

function translateCohortError(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      return fieldFailure('CONFLICT', 'name', c.nameTaken);
    }
    if (error.code === 'P2025') return new ApiError('NOT_FOUND', 'Cohort not found.');
  }
  return error;
}

function translateRoomError(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      return fieldFailure('CONFLICT', 'code', r.codeTaken);
    }
    if (error.code === 'P2025') return new ApiError('NOT_FOUND', 'Room not found.');
  }
  return error;
}

/** GET /terms: newest academic terms first. */
export async function listTerms(): Promise<TermDto[]> {
  const terms = await db.term.findMany({
    orderBy: [{ startDate: 'desc' }, { name: 'asc' }],
  });
  return terms.map(toTermDto);
}

/** Return the persisted current term for the schedule module's public API. */
export async function getCurrentTerm(): Promise<TermDto | null> {
  const term = await db.term.findFirst({ where: { isCurrent: true } });
  return term ? toTermDto(term) : null;
}

/** Create a term and, when selected as current, switch the current flag in the same transaction. */
export async function createTerm(
  actor: Pick<AppSession, 'userId'>,
  input: CreateTermInput,
): Promise<TermDto> {
  let term: PrismaTerm;
  try {
    term = await db.$transaction(async (tx) => {
      if (input.isCurrent) {
        await tx.term.updateMany({ where: { isCurrent: true }, data: { isCurrent: false } });
      }
      return tx.term.create({
        data: {
          name: input.name,
          startDate: toUtcDate(input.startDate),
          endDate: toUtcDate(input.endDate),
          isCurrent: input.isCurrent,
        },
      });
    });
  } catch (error) {
    throw translateTermError(error);
  }

  await audit(actor, 'term.create', {
    type: 'Term',
    id: term.id,
    metadata: { changedFields: ['name', 'startDate', 'endDate', 'isCurrent'] },
  });
  return toTermDto(term);
}

/** GET /cohorts: list cohorts with their current student membership counts. */
export async function listCohorts(): Promise<CohortDto[]> {
  const cohorts = await db.cohort.findMany({
    include: { _count: { select: { members: true } } },
    orderBy: [{ name: 'asc' }],
  });
  return cohorts.map(toCohortDto);
}

/** POST /cohorts: create a cohort. */
export async function createCohort(
  actor: Pick<AppSession, 'userId'>,
  input: CreateCohortInput,
): Promise<CohortDto> {
  let cohort: CohortWithCount;
  try {
    cohort = await db.cohort.create({
      data: input,
      include: { _count: { select: { members: true } } },
    });
  } catch (error) {
    throw translateCohortError(error);
  }

  await audit(actor, 'cohort.create', {
    type: 'Cohort',
    id: cohort.id,
    metadata: { changedFields: ['name', 'programme', 'year'] },
  });
  return toCohortDto(cohort);
}

/** PATCH /cohorts/{id}: update a cohort without changing its memberships. */
export async function updateCohort(
  actor: Pick<AppSession, 'userId'>,
  id: string,
  input: UpdateCohortInput,
): Promise<CohortDto> {
  let cohort: CohortWithCount;
  try {
    cohort = await db.cohort.update({
      where: { id },
      data: input,
      include: { _count: { select: { members: true } } },
    });
  } catch (error) {
    throw translateCohortError(error);
  }

  await audit(actor, 'cohort.update', {
    type: 'Cohort',
    id: cohort.id,
    metadata: { changedFields: Object.keys(input) },
  });
  return toCohortDto(cohort);
}

/** GET /rooms: list rooms with optional active-state and type filters. */
export async function listRooms(filters: ListRoomsQuery): Promise<RoomDto[]> {
  const rooms = await db.room.findMany({
    where: {
      ...(filters.isActive !== undefined ? { isActive: filters.isActive } : {}),
      ...(filters.type !== undefined ? { type: filters.type } : {}),
    },
    orderBy: [{ code: 'asc' }],
  });
  return rooms.map(toRoomDto);
}

/** POST /rooms: create a room. */
export async function createRoom(
  actor: Pick<AppSession, 'userId'>,
  input: CreateRoomInput,
): Promise<RoomDto> {
  let room: PrismaRoom;
  try {
    room = await db.room.create({
      data: {
        code: input.code,
        building: input.building,
        capacity: input.capacity,
        ...(input.type !== undefined ? { type: input.type } : {}),
      },
    });
  } catch (error) {
    throw translateRoomError(error);
  }

  await audit(actor, 'room.create', {
    type: 'Room',
    id: room.id,
    metadata: { changedFields: ['code', 'building', 'capacity', 'type'] },
  });
  return toRoomDto(room);
}

/** PATCH /rooms/{id}: update a room or deactivate it without deleting its sessions. */
export async function updateRoom(
  actor: Pick<AppSession, 'userId'>,
  id: string,
  input: UpdateRoomInput,
): Promise<RoomDto> {
  let room: PrismaRoom;
  try {
    room = await db.room.update({
      where: { id },
      data: input,
    });
  } catch (error) {
    throw translateRoomError(error);
  }

  await audit(actor, 'room.update', {
    type: 'Room',
    id: room.id,
    metadata: { changedFields: Object.keys(input) },
  });
  return toRoomDto(room);
}

/** Edit a term; switching it to current clears any other current flag atomically. */
export async function updateTerm(
  actor: Pick<AppSession, 'userId'>,
  id: string,
  input: UpdateTermInput,
): Promise<TermDto> {
  let term: PrismaTerm;
  try {
    term = await db.$transaction(async (tx) => {
      const existing = await tx.term.findUnique({ where: { id } });
      if (!existing) throw new ApiError('NOT_FOUND', 'Term not found.');

      const startDate = input.startDate ? toUtcDate(input.startDate) : existing.startDate;
      const endDate = input.endDate ? toUtcDate(input.endDate) : existing.endDate;
      checkStoredDateRange(startDate, endDate);

      if (input.isCurrent === true) {
        await tx.term.updateMany({
          where: { isCurrent: true, id: { not: id } },
          data: { isCurrent: false },
        });
      }

      return tx.term.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.startDate !== undefined ? { startDate } : {}),
          ...(input.endDate !== undefined ? { endDate } : {}),
          ...(input.isCurrent !== undefined ? { isCurrent: input.isCurrent } : {}),
        },
      });
    });
  } catch (error) {
    throw translateTermError(error);
  }

  await audit(actor, 'term.update', {
    type: 'Term',
    id: term.id,
    metadata: { changedFields: Object.keys(input) },
  });
  return toTermDto(term);
}
