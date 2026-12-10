import { faker } from '@faker-js/faker';
import type {
  Cohort,
  Course,
  Enrollment,
  FeedbackForm,
  Room,
  Section,
  Term,
  User,
} from '@/generated/prisma/client';
import type { QuestionType, Role, RoomType } from '@/generated/prisma/enums';
import { db } from '@/lib/db';

// Test data builders. Import this in integration tests (*.int.test.ts) only: it writes to the
// database in TEST_DATABASE_URL. Never depend on seed data in tests.
// Dummy data only: fake names, emails on the reserved @kit.example domain, codes KIT26xxx.

faker.seed(2026);

// Deterministic, collision-free values for unique columns (email, codes, names).
let counter = 0;
const next = (): number => ++counter;

const DAY_MS = 24 * 60 * 60 * 1000;

// The DB stores @db.Date columns; pass a Date at UTC midnight.
function utcDate(daysFromNow: number): Date {
  const d = new Date(Date.now() + daysFromNow * DAY_MS);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export async function createUser(
  overrides: Partial<{
    role: Role;
    name: string;
    email: string;
    studentCode: string | null;
    mustChangePassword: boolean;
    isActive: boolean;
  }> = {},
): Promise<User> {
  const n = next();
  const role = overrides.role ?? 'STUDENT';
  const first = faker.person.firstName();
  const last = faker.person.lastName();
  return db.user.create({
    data: {
      name: overrides.name ?? `${first} ${last}`,
      email:
        overrides.email ??
        `${first}.${last}.${n}@kit.example`.toLowerCase().replace(/[^a-z0-9.@-]/g, ''),
      role,
      studentCode:
        overrides.studentCode !== undefined
          ? overrides.studentCode
          : role === 'STUDENT'
            ? `KIT26${String(n).padStart(3, '0')}`
            : null,
      mustChangePassword: overrides.mustChangePassword ?? false,
      isActive: overrides.isActive ?? true,
    },
  });
}

export async function createTerm(
  overrides: Partial<{
    name: string;
    startDate: Date;
    endDate: Date;
    isCurrent: boolean;
  }> = {},
): Promise<Term> {
  const n = next();
  return db.term.create({
    data: {
      name: overrides.name ?? `Test Term ${n}`,
      startDate: overrides.startDate ?? utcDate(-30),
      endDate: overrides.endDate ?? utcDate(120),
      // Only one term can be current (partial unique index), so default to false.
      isCurrent: overrides.isCurrent ?? false,
    },
  });
}

export async function createCohort(
  overrides: Partial<{ name: string; programme: string; year: number }> = {},
): Promise<Cohort> {
  const n = next();
  return db.cohort.create({
    data: {
      name: overrides.name ?? `Test Cohort ${n}`,
      programme: overrides.programme ?? 'Software Engineering',
      year: overrides.year ?? 4,
    },
  });
}

export async function createRoom(
  overrides: Partial<{
    code: string;
    building: string;
    capacity: number;
    type: RoomType;
    isActive: boolean;
  }> = {},
): Promise<Room> {
  const n = next();
  return db.room.create({
    data: {
      code: overrides.code ?? `R${String(n).padStart(3, '0')}`,
      building: overrides.building ?? 'B',
      capacity: overrides.capacity ?? 40, // CHECK: capacity > 0
      type: overrides.type ?? 'LECTURE',
      isActive: overrides.isActive ?? true,
    },
  });
}

export async function createCourse(
  overrides: Partial<{ code: string; title: string; credits: number }> = {},
): Promise<Course> {
  const n = next();
  return db.course.create({
    data: {
      code: overrides.code ?? `TST${String(n).padStart(3, '0')}`,
      title: overrides.title ?? `Test Course ${n}`,
      credits: overrides.credits ?? 3,
    },
  });
}

/** Creates the teacher, course and term too when they are not passed in. */
export async function createSection(
  overrides: Partial<{
    teacherId: string;
    courseId: string;
    termId: string;
    cohortId: string | null;
    label: string;
    capacity: number;
  }> = {},
): Promise<Section> {
  const teacherId = overrides.teacherId ?? (await createUser({ role: 'TEACHER' })).id;
  const courseId = overrides.courseId ?? (await createCourse()).id;
  const termId = overrides.termId ?? (await createTerm()).id;
  return db.section.create({
    data: {
      teacherId,
      courseId,
      termId,
      cohortId: overrides.cohortId ?? null,
      label: overrides.label ?? 'A',
      capacity: overrides.capacity ?? 40, // CHECK: capacity > 0
    },
  });
}

export async function createEnrollment(input: {
  sectionId: string;
  studentId: string;
}): Promise<Enrollment> {
  return db.enrollment.create({ data: input });
}

/**
 * An open form (opened yesterday, closes in a week) with two questions copied the way the real
 * service does: one RATING_1_5 and one TEXT. Creates section and admin creator when not passed in.
 */
export async function createFeedbackForm(
  overrides: Partial<{
    sectionId: string;
    createdById: string;
    title: string;
    opensAt: Date;
    closesAt: Date;
    minResponsesToShow: number;
    questions: { type: QuestionType; text: string; required?: boolean }[];
  }> = {},
): Promise<FeedbackForm> {
  const section = overrides.sectionId
    ? await db.section.findUniqueOrThrow({ where: { id: overrides.sectionId } })
    : await createSection();
  const createdById = overrides.createdById ?? (await createUser({ role: 'ADMIN' })).id;
  const questions = overrides.questions ?? [
    { type: 'RATING_1_5' as const, text: 'The lectures were clear.' },
    { type: 'TEXT' as const, text: 'What could be improved?', required: false },
  ];
  return db.feedbackForm.create({
    data: {
      sectionId: section.id,
      termId: section.termId,
      title: overrides.title ?? `Test feedback form ${next()}`,
      opensAt: overrides.opensAt ?? new Date(Date.now() - DAY_MS),
      closesAt: overrides.closesAt ?? new Date(Date.now() + 7 * DAY_MS), // CHECK: closesAt > opensAt
      minResponsesToShow: overrides.minResponsesToShow ?? 5, // CHECK: >= 3
      createdById,
      questions: {
        create: questions.map((q, i) => ({
          order: i + 1,
          type: q.type,
          text: q.text,
          required: q.required ?? true,
        })),
      },
    },
  });
}

/** Empties every table (not the migrations table). Call it in beforeEach of integration tests. */
export async function resetDb(): Promise<void> {
  const rows = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (rows.length === 0) return;
  const tables = rows.map((r) => `"public"."${r.tablename}"`).join(', ');
  await db.$executeRawUnsafe(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
}
