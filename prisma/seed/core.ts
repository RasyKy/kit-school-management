import { faker } from '@faker-js/faker';
import { hashPassword } from 'better-auth/crypto';
import type { PrismaClient } from '../../src/generated/prisma/client';
import type { Role } from '../../src/generated/prisma/enums';

// Core seed (owner A, ticket A-03): demo accounts, users, terms and cohorts. See docs/seed-plan.md.
// Runs first, after prisma/seed.ts has emptied the tables. Dummy data only: fake names from
// faker (seeded, so every run gives the same data), emails on the reserved @kit.example domain,
// student codes KIT26001, KIT26002, ...

export type SeedSize = 'demo' | 'load';

type SizeConfig = {
  programmes: { short: string; name: string }[];
  students: number;
  teachers: number;
  admins: number;
};

const PROGRAMMES = [
  { short: 'SE', name: 'Software Engineering' },
  { short: 'TM', name: 'Tourism Management' },
  { short: 'BUS', name: 'Business' },
  { short: 'ARC', name: 'Architecture' },
];

// docs/seed-plan.md dataset table. Cohorts (shown as "Batch" in the app) = programmes x 4 years (demo: SE and TM only).
export const SEED_SIZES: Record<SeedSize, SizeConfig> = {
  demo: { programmes: PROGRAMMES.slice(0, 2), students: 120, teachers: 12, admins: 2 },
  load: { programmes: PROGRAMMES, students: 1000, teachers: 60, admins: 3 },
};

export const DEMO_PASSWORD = 'Demo1234!';
export const NEW_USER_PASSWORD = 'Temp1234!';
// Everyone else gets this temporary password and must change it, like an admin-created account.
export const BULK_PASSWORD = 'Temp1234!';

export function resolveSeedSize(value: string | undefined = process.env.SEED_SIZE): SeedSize {
  if (value === undefined || value === '') return 'demo';
  if (value === 'demo' || value === 'load') return value;
  throw new Error(`SEED_SIZE must be "demo" or "load", got "${value}".`);
}

type SeedUser = {
  name: string;
  email: string;
  role: Role;
  studentCode: string | null;
  mustChangePassword: boolean;
  isActive: boolean;
  password: 'demo' | 'temp';
};

// The five demo accounts from docs/seed-plan.md. They count towards the totals below.
const DEMO_ACCOUNTS: SeedUser[] = [
  account('Demo Admin', 'admin@kit.example', 'ADMIN', { mustChange: false }),
  account('Demo Teacher', 'teacher@kit.example', 'TEACHER', { mustChange: false }),
  account('Demo Student', 'student@kit.example', 'STUDENT', {
    mustChange: false,
    code: 'KIT26001',
  }),
  account('New User', 'newuser@kit.example', 'STUDENT', {
    mustChange: true,
    code: 'KIT26002',
    temp: true,
  }),
  account('Inactive Teacher', 'inactive@kit.example', 'TEACHER', {
    mustChange: false,
    active: false,
  }),
];

function account(
  name: string,
  email: string,
  role: Role,
  o: { mustChange: boolean; code?: string; active?: boolean; temp?: boolean },
): SeedUser {
  return {
    name,
    email,
    role,
    studentCode: o.code ?? null,
    mustChangePassword: o.mustChange,
    isActive: o.active ?? true,
    password: o.temp ? 'temp' : 'demo',
  };
}

function slug(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[^\p{L}]/gu, '')
    .toLowerCase();
}

/** firstname.lastname@kit.example, with a number added when two people share a name. */
function uniqueIdentity(used: Set<string>): { name: string; email: string } {
  const first = faker.person.firstName();
  const last = faker.person.lastName();
  const base = `${slug(first) || 'user'}.${slug(last) || 'name'}`;
  let email = `${base}@kit.example`;
  for (let n = 2; used.has(email); n++) email = `${base}${n}@kit.example`;
  used.add(email);
  return { name: `${first} ${last}`, email };
}

const studentCode = (n: number): string => `KIT26${String(n).padStart(3, '0')}`;

function utcDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

export async function seedCore(prisma: PrismaClient): Promise<void> {
  faker.seed(2026);
  const config = SEED_SIZES[resolveSeedSize()];

  const [demoHash, tempHash] = await Promise.all([
    hashPassword(DEMO_PASSWORD),
    hashPassword(NEW_USER_PASSWORD),
  ]);

  // Terms: one past, one current (the partial unique index allows exactly one isCurrent).
  await prisma.term.createMany({
    data: [
      {
        name: '2025-26 Semester 2',
        startDate: utcDate('2026-03-02'),
        endDate: utcDate('2026-07-10'),
        isCurrent: false,
      },
      {
        name: '2026-27 Semester 1',
        startDate: utcDate('2026-11-02'),
        endDate: utcDate('2027-03-12'),
        isCurrent: true,
      },
    ],
  });

  // Batches: Year 4 = Batch 12, Year 3 = Batch 13, Year 2 = Batch 14, Year 1 = Batch 15. Ordered Year 4 first so the demo student (the first student) lands in "SE Batch 12" (Year 4).
  const cohortDefs = config.programmes.flatMap((p) =>
    [4, 3, 2, 1].map((year) => ({
      name: `${p.short} Batch ${16 - year}`,
      programme: p.name,
      year,
    })),
  );
  const cohorts = await prisma.cohort.createManyAndReturn({
    data: cohortDefs,
    select: { id: true, name: true },
  });
  const cohortByName = new Map(cohorts.map((c) => [c.name, c.id]));
  const cohortIds = cohortDefs.map((d) => cohortByName.get(d.name)!);

  // People: demo accounts first, then fake ones up to the totals in the dataset table.
  const used = new Set(DEMO_ACCOUNTS.map((a) => a.email));
  const people: SeedUser[] = [...DEMO_ACCOUNTS];
  const have = (role: Role) => people.filter((p) => p.role === role).length;
  const bulk = (role: Role, total: number, code: boolean) => {
    let nextCode = have('STUDENT') + 1;
    for (let i = have(role); i < total; i++) {
      const { name, email } = uniqueIdentity(used);
      people.push({
        name,
        email,
        role,
        studentCode: code ? studentCode(nextCode++) : null,
        mustChangePassword: true,
        isActive: true,
        password: 'temp',
      });
    }
  };
  bulk('ADMIN', config.admins, false);
  bulk('TEACHER', config.teachers, false);
  bulk('STUDENT', config.students, true);

  const users = await prisma.user.createManyAndReturn({
    data: people.map((p) => ({
      name: p.name,
      email: p.email,
      role: p.role,
      studentCode: p.studentCode,
      mustChangePassword: p.mustChangePassword,
      isActive: p.isActive,
      emailVerified: true,
    })),
    select: { id: true, email: true },
  });
  const idByEmail = new Map(users.map((u) => [u.email, u.id]));

  // Email + password accounts. The hash is Better Auth's own, so sign-in accepts it.
  await prisma.account.createMany({
    data: people.map((p) => {
      const userId = idByEmail.get(p.email)!;
      return {
        userId,
        accountId: userId,
        providerId: 'credential',
        password: p.password === 'demo' ? demoHash : tempHash,
      };
    }),
  });

  // Students spread evenly over the cohorts, in the order the students were created.
  const students = people.filter((p) => p.role === 'STUDENT');
  await prisma.cohortMember.createMany({
    data: students.map((s, i) => ({
      userId: idByEmail.get(s.email)!,
      cohortId: cohortIds[i % cohortIds.length]!,
    })),
  });
}
