// Business logic and row-level checks for the schedule module (owner B).
// Takes plain inputs, returns plain data. Route handlers stay thin and call into here.
import { Prisma } from '@/generated/prisma/client';
import type {
  Cohort as PrismaCohort,
  ClassSession as PrismaClassSession,
  Course as PrismaCourse,
  Room as PrismaRoom,
  Section as PrismaSection,
  Term as PrismaTerm,
  User as PrismaUser,
} from '@/generated/prisma/client';
import { ApiError } from '@/lib/api/errors';
import type { components, operations } from '@/lib/api/schema';
import { audit } from '@/lib/audit';
import { db } from '@/lib/db';
import { can, type AppSession } from '@/lib/rbac';
import { messages } from './messages';
import type {
  CreateCourseInput,
  CreateCohortInput,
  CreateRoomInput,
  CreateSectionInput,
  CreateTermInput,
  EnrollStudentsInput,
  ListCoursesQuery,
  ListRoomsQuery,
  ListSectionsQuery,
  UpdateCourseInput,
  UpdateCohortInput,
  UpdateRoomInput,
  UpdateSectionInput,
  UpdateTermInput,
} from './schemas';

type TermDto = components['schemas']['Term'];
type CohortDto = components['schemas']['Cohort'];
type RoomDto = components['schemas']['Room'];
type CourseDto = components['schemas']['Course'];
type SectionDto = components['schemas']['Section'];
type SectionDetailDto = components['schemas']['SectionDetail'];
type ClassSessionDto = components['schemas']['ClassSession'];
type CapacityWarning = components['schemas']['CapacityWarning'];
type EnrollmentResult =
  operations['enrollStudents']['responses'][200]['content']['application/json']['data'];
type CohortWithCount = PrismaCohort & { _count: { members: number } };
type SectionWithRelations = PrismaSection & {
  course: PrismaCourse;
  teacher: Pick<PrismaUser, 'id' | 'name'>;
  cohort: Pick<PrismaCohort, 'id' | 'name'> | null;
  _count: { enrollments: number };
};
type SectionDetailWithRelations = SectionWithRelations & {
  sessions: PrismaClassSession[];
  enrollments: { student: Pick<PrismaUser, 'id' | 'name' | 'studentCode'> }[];
};

const t = messages.terms;
const c = messages.cohorts;
const r = messages.rooms;
const co = messages.courses;
const s = messages.sections;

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

function toCourseDto(course: PrismaCourse): CourseDto {
  return {
    id: course.id,
    code: course.code,
    title: course.title,
    credits: course.credits,
  };
}

function toSectionDto(section: SectionWithRelations): SectionDto {
  return {
    id: section.id,
    code: `${section.course.code}-${section.label}`,
    label: section.label,
    capacity: section.capacity,
    enrolledCount: section._count.enrollments,
    course: toCourseDto(section.course),
    termId: section.termId,
    teacher: { id: section.teacher.id, name: section.teacher.name },
    cohort: section.cohort ? { id: section.cohort.id, name: section.cohort.name } : null,
  };
}

function toClassSessionDto(session: PrismaClassSession): ClassSessionDto {
  if (session.dayOfWeek < 1 || session.dayOfWeek > 6) {
    throw new ApiError('INTERNAL', 'A stored class session has an invalid day.');
  }
  return {
    id: session.id,
    sectionId: session.sectionId,
    roomId: session.roomId,
    dayOfWeek: session.dayOfWeek as ClassSessionDto['dayOfWeek'],
    startTime: `${String(Math.floor(session.startMin / 60)).padStart(2, '0')}:${String(session.startMin % 60).padStart(2, '0')}`,
    endTime: `${String(Math.floor(session.endMin / 60)).padStart(2, '0')}:${String(session.endMin % 60).padStart(2, '0')}`,
    validFrom: toDateString(session.validFrom),
    validTo: toDateString(session.validTo),
  };
}

function toSectionDetailDto(section: SectionDetailWithRelations): SectionDetailDto {
  return {
    ...toSectionDto(section),
    sessions: section.sessions.map(toClassSessionDto),
    students: section.enrollments
      .map(({ student }) => ({
        id: student.id,
        name: student.name,
        studentCode: student.studentCode,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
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

function translateCourseError(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      return fieldFailure('CONFLICT', 'code', co.codeTaken);
    }
    if (error.code === 'P2025') return new ApiError('NOT_FOUND', 'Course not found.');
  }
  return error;
}

function translateSectionError(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      return fieldFailure('CONFLICT', 'label', s.sectionTaken);
    }
    if (error.code === 'P2025') return new ApiError('NOT_FOUND', 'Section not found.');
    if (error.code === 'P2003') {
      return fieldFailure('VALIDATION', 'teacherId', s.teacherInvalid);
    }
  }
  return error;
}

async function validateSectionReferences(input: {
  courseId?: string;
  termId?: string;
  teacherId?: string;
  cohortId?: string | null;
}): Promise<void> {
  const [course, term, teacher, cohort] = await Promise.all([
    input.courseId
      ? db.course.findUnique({ where: { id: input.courseId }, select: { id: true } })
      : null,
    input.termId ? db.term.findUnique({ where: { id: input.termId }, select: { id: true } }) : null,
    input.teacherId
      ? db.user.findFirst({
          where: { id: input.teacherId, role: 'TEACHER' },
          select: { id: true },
        })
      : null,
    input.cohortId
      ? db.cohort.findUnique({ where: { id: input.cohortId }, select: { id: true } })
      : null,
  ]);
  if (input.courseId && !course) {
    throw fieldFailure('VALIDATION', 'courseId', s.courseInvalid);
  }
  if (input.termId && !term) {
    throw fieldFailure('VALIDATION', 'termId', s.termInvalid);
  }
  if (input.teacherId && !teacher) {
    throw fieldFailure('VALIDATION', 'teacherId', s.teacherInvalid);
  }
  if (input.cohortId && !cohort) {
    throw fieldFailure('VALIDATION', 'cohortId', s.cohortInvalid);
  }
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

/** GET /courses: list the course catalogue, optionally matching code or title. */
export async function listCourses(filters: ListCoursesQuery): Promise<CourseDto[]> {
  const query = filters.q?.trim();
  const courses = await db.course.findMany({
    where: query
      ? {
          OR: [
            { code: { contains: query, mode: 'insensitive' } },
            { title: { contains: query, mode: 'insensitive' } },
          ],
        }
      : undefined,
    orderBy: [{ code: 'asc' }],
  });
  return courses.map(toCourseDto);
}

/** POST /courses: add a course to the catalogue. */
export async function createCourse(
  actor: Pick<AppSession, 'userId'>,
  input: CreateCourseInput,
): Promise<CourseDto> {
  let course: PrismaCourse;
  try {
    course = await db.course.create({ data: input });
  } catch (error) {
    throw translateCourseError(error);
  }

  await audit(actor, 'course.create', {
    type: 'Course',
    id: course.id,
    metadata: { changedFields: ['code', 'title', 'credits'] },
  });
  return toCourseDto(course);
}

/** PATCH /courses/{id}: edit a course without deleting its sections. */
export async function updateCourse(
  actor: Pick<AppSession, 'userId'>,
  id: string,
  input: UpdateCourseInput,
): Promise<CourseDto> {
  let course: PrismaCourse;
  try {
    course = await db.course.update({ where: { id }, data: input });
  } catch (error) {
    throw translateCourseError(error);
  }

  await audit(actor, 'course.update', {
    type: 'Course',
    id: course.id,
    metadata: { changedFields: Object.keys(input) },
  });
  return toCourseDto(course);
}

/** GET /sections: page sections, limiting users without timetable.view_all to their own. */
export async function listSections(
  actor: AppSession,
  filters: ListSectionsQuery,
): Promise<{ sections: SectionDto[]; total: number }> {
  const currentTerm = filters.termId
    ? null
    : await db.term.findFirst({ where: { isCurrent: true }, select: { id: true } });
  const termId = filters.termId ?? currentTerm?.id;
  if (!termId) return { sections: [], total: 0 };

  const canViewAll = can(actor.role, 'timetable.view_all');
  if (!canViewAll && filters.teacherId && filters.teacherId !== actor.userId) {
    return { sections: [], total: 0 };
  }

  const where: Prisma.SectionWhereInput = {
    termId,
    ...(!canViewAll ? { teacherId: actor.userId } : {}),
    ...(canViewAll && filters.teacherId ? { teacherId: filters.teacherId } : {}),
    ...(filters.courseId ? { courseId: filters.courseId } : {}),
    ...(filters.cohortId ? { cohortId: filters.cohortId } : {}),
  };
  const [total, sections] = await Promise.all([
    db.section.count({ where }),
    db.section.findMany({
      where,
      include: {
        course: true,
        teacher: { select: { id: true, name: true } },
        cohort: { select: { id: true, name: true } },
        _count: { select: { enrollments: true } },
      },
      orderBy: [{ course: { code: 'asc' } }, { label: 'asc' }],
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
  ]);
  return { sections: sections.map(toSectionDto), total };
}

/** POST /sections: create a section after checking its related records. */
export async function createSection(
  actor: Pick<AppSession, 'userId'>,
  input: CreateSectionInput,
): Promise<SectionDto> {
  await validateSectionReferences(input);
  let section: SectionWithRelations;
  try {
    section = await db.section.create({
      data: {
        courseId: input.courseId,
        termId: input.termId,
        teacherId: input.teacherId,
        ...(input.cohortId ? { cohortId: input.cohortId } : {}),
        label: input.label,
        capacity: input.capacity,
      },
      include: {
        course: true,
        teacher: { select: { id: true, name: true } },
        cohort: { select: { id: true, name: true } },
        _count: { select: { enrollments: true } },
      },
    });
  } catch (error) {
    throw translateSectionError(error);
  }

  await audit(actor, 'section.create', {
    type: 'Section',
    id: section.id,
    metadata: {
      changedFields: ['courseId', 'termId', 'teacherId', 'cohortId', 'label', 'capacity'],
    },
  });
  return toSectionDto(section);
}

/** GET /sections/{id}: return sessions and roster only to the teacher or a timetable administrator. */
export async function getSection(actor: AppSession, id: string): Promise<SectionDetailDto> {
  const section = await db.section.findUnique({
    where: { id },
    include: {
      course: true,
      teacher: { select: { id: true, name: true } },
      cohort: { select: { id: true, name: true } },
      _count: { select: { enrollments: true } },
      sessions: { orderBy: [{ dayOfWeek: 'asc' }, { startMin: 'asc' }] },
      enrollments: { select: { student: { select: { id: true, name: true, studentCode: true } } } },
    },
  });
  if (!section || (!can(actor.role, 'timetable.view_all') && section.teacherId !== actor.userId)) {
    throw new ApiError('NOT_FOUND', 'Section not found.');
  }
  return toSectionDetailDto(section);
}

/** PATCH /sections/{id}: update its teacher, cohort, label, or capacity. */
export async function updateSection(
  actor: Pick<AppSession, 'userId'>,
  id: string,
  input: UpdateSectionInput,
): Promise<SectionDto> {
  await validateSectionReferences(input);
  let section: SectionWithRelations;
  try {
    section = await db.section.update({
      where: { id },
      data: input,
      include: {
        course: true,
        teacher: { select: { id: true, name: true } },
        cohort: { select: { id: true, name: true } },
        _count: { select: { enrollments: true } },
      },
    });
  } catch (error) {
    throw translateSectionError(error);
  }

  await audit(actor, 'section.update', {
    type: 'Section',
    id: section.id,
    metadata: { changedFields: Object.keys(input) },
  });
  return toSectionDto(section);
}

/** POST /sections/{id}/enrollments: enroll selected students or every student in a cohort. */
export async function enrollStudents(
  actor: Pick<AppSession, 'userId'>,
  sectionId: string,
  input: EnrollStudentsInput,
): Promise<EnrollmentResult> {
  const section = await db.section.findUnique({
    where: { id: sectionId },
    select: { id: true, label: true, course: { select: { code: true } } },
  });
  if (!section) throw new ApiError('NOT_FOUND', 'Section not found.');

  let requestedIds: string[];
  if ('cohortId' in input) {
    const cohort = await db.cohort.findUnique({
      where: { id: input.cohortId },
      select: { id: true },
    });
    if (!cohort) throw new ApiError('NOT_FOUND', 'Cohort not found.');
    const members = await db.cohortMember.findMany({
      where: { cohortId: cohort.id },
      select: { userId: true },
    });
    const memberIds = members.map(({ userId }) => userId);
    const students = await db.user.findMany({
      where: { id: { in: memberIds }, role: 'STUDENT' },
      select: { id: true },
    });
    if (students.length !== memberIds.length) {
      throw new ApiError('INTERNAL', 'A cohort contains an invalid member.');
    }
    requestedIds = students.map(({ id }) => id);
  } else {
    requestedIds = input.studentIds;
    const uniqueIds = [...new Set(requestedIds)];
    const students = await db.user.findMany({
      where: { id: { in: uniqueIds }, role: 'STUDENT' },
      select: { id: true },
    });
    if (students.length !== uniqueIds.length) {
      throw fieldFailure('VALIDATION', 'studentIds', s.studentInvalid);
    }
  }

  const uniqueIds = [...new Set(requestedIds)];
  const result = await db.$transaction(async (tx) => {
    const inserted = uniqueIds.length
      ? await tx.enrollment.createMany({
          data: uniqueIds.map((studentId) => ({ sectionId, studentId })),
          skipDuplicates: true,
        })
      : { count: 0 };
    const enrolledCount = await tx.enrollment.count({ where: { sectionId } });
    return { added: inserted.count, enrolledCount };
  });
  const sessions = await db.classSession.findMany({
    where: { sectionId },
    include: { room: { select: { code: true, capacity: true } } },
  });
  const warnings: CapacityWarning[] = sessions.flatMap((session) =>
    result.enrolledCount > session.room.capacity
      ? [
          {
            sessionId: session.id,
            section: `${section.course.code}-${section.label}`,
            room: session.room.code,
            roomCapacity: session.room.capacity,
            enrolledCount: result.enrolledCount,
          },
        ]
      : [],
  );

  if (result.added > 0) {
    await audit(actor, 'section.enroll', {
      type: 'Section',
      id: sectionId,
      metadata: { changedFields: ['enrollments'] },
    });
  }
  return {
    added: result.added,
    skipped: requestedIds.length - result.added,
    warnings,
  };
}

/** DELETE /sections/{id}/enrollments/{studentId}: remove a student from a section. */
export async function unenrollStudent(
  actor: Pick<AppSession, 'userId'>,
  sectionId: string,
  studentId: string,
): Promise<void> {
  try {
    await db.enrollment.delete({
      where: { sectionId_studentId: { sectionId, studentId } },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      throw new ApiError('NOT_FOUND', 'Enrollment not found.');
    }
    throw error;
  }

  await audit(actor, 'section.unenroll', {
    type: 'Section',
    id: sectionId,
    metadata: { changedFields: ['enrollments'] },
  });
}
