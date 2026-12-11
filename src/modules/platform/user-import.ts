import { hashPassword } from 'better-auth/crypto';
import { z } from 'zod';
import { Prisma } from '@/generated/prisma/client';
import { Role } from '@/generated/prisma/enums';
import { ApiError } from '@/lib/api/errors';
import { audit } from '@/lib/audit';
import { db } from '@/lib/db';
import {
  buildImportResult,
  buildTemplate,
  cellText,
  errorRow,
  ImportFileError,
  okRow,
  readTable,
  type CellValue,
  type ColumnSpec,
  type ImportInput,
  type ImportResult,
  type ImportRowResult,
  type RawRow,
} from '@/lib/import';
import { generateTemporaryPassword } from '@/lib/passwords';
import type { AppSession } from '@/lib/rbac';
import { messages } from './messages';
import { createUserSchema, type CreateUserInput } from './schemas';

// User import from Excel or CSV (A-09, PRT-05). Two calls with the same file: dryRun=true checks
// every row and saves nothing; dryRun=false saves the rows that are OK. The rules per row are the
// same as POST /users, plus duplicates against the database and against earlier rows of the file.

const t = messages.users;

export const USER_IMPORT_COLUMNS: ColumnSpec[] = [
  {
    key: 'name',
    header: 'name',
    required: true,
    aliases: ['fullName'],
    description: t.templateName,
    example: 'Sok Dara',
  },
  {
    key: 'email',
    header: 'email',
    required: true,
    description: t.templateEmail,
    example: 'sok.dara@kit.example',
  },
  {
    key: 'role',
    header: 'role',
    required: true,
    description: t.templateRole,
    example: 'STUDENT',
    options: Object.values(Role),
  },
  {
    key: 'studentCode',
    header: 'studentCode',
    required: false,
    description: t.templateStudentCode,
    example: 'KIT26001',
  },
  {
    key: 'cohort',
    header: 'cohort',
    required: false,
    description: t.templateCohort,
    example: 'SE Year 4',
  },
];

/** The downloadable template (GET /users/import/template). */
export function buildUserImportTemplate(): Promise<Uint8Array> {
  return buildTemplate({
    sheetName: t.templateSheet,
    columns: USER_IMPORT_COLUMNS,
    instructions: [...t.templateInstructions],
  });
}

// ---------------------------------------------------------------------------------------------
// Checking the rows
// ---------------------------------------------------------------------------------------------

export type PreparedRow = {
  row: number;
  cells: Record<string, CellValue>;
  errors: string[];
  /** Set when the row has no errors: exactly what POST /users would receive. */
  input?: CreateUserInput;
};

const emailCheck = z.email();

/** Checks every row and reports ALL problems of a row at once, not just the first. */
export async function prepareUserRows(rows: RawRow[]): Promise<PreparedRow[]> {
  const emails = new Set<string>();
  const codes = new Set<string>();
  for (const { cells } of rows) {
    const email = cellText(cells.email)?.toLowerCase();
    const code = cellText(cells.studentCode)?.toUpperCase();
    if (email) emails.add(email);
    if (code) codes.add(code);
  }

  const [cohorts, existing] = await Promise.all([
    db.cohort.findMany({ select: { id: true, name: true } }),
    emails.size + codes.size === 0
      ? []
      : db.user.findMany({
          where: {
            OR: [{ email: { in: [...emails] } }, { studentCode: { in: [...codes] } }],
          },
          select: { email: true, studentCode: true },
        }),
  ]);
  const cohortIdByName = new Map(cohorts.map((c) => [c.name.toLowerCase(), c.id]));
  const takenEmails = new Set(existing.map((u) => u.email));
  const takenCodes = new Set(existing.flatMap((u) => (u.studentCode ? [u.studentCode] : [])));

  // First valid row that uses an email or student code; a later row with the same one is the duplicate.
  const emailRow = new Map<string, number>();
  const codeRow = new Map<string, number>();

  return rows.map(({ row, cells }): PreparedRow => {
    const errors: string[] = [];

    const name = cellText(cells.name);
    if (!name) errors.push(t.nameRequired);
    else if (name.length > 120) errors.push(t.nameTooLong);

    const email = cellText(cells.email)?.toLowerCase();
    if (!email || !emailCheck.safeParse(email).success) errors.push(t.emailInvalid);
    else if (takenEmails.has(email)) errors.push(t.rowEmailTaken(email));
    else if (emailRow.has(email)) errors.push(t.rowEmailInFile(emailRow.get(email)!));

    const roleText = cellText(cells.role)?.toUpperCase();
    const role = roleText && Object.hasOwn(Role, roleText) ? (roleText as Role) : null;
    if (!roleText) errors.push(t.rowRoleMissing);
    else if (!role) errors.push(t.rowRoleInvalid);

    const studentCode = cellText(cells.studentCode)?.toUpperCase();
    if (role === 'STUDENT' && !studentCode) errors.push(t.studentCodeRequired);
    if (role && role !== 'STUDENT' && studentCode) errors.push(t.studentCodeNotForRole);
    if (studentCode) {
      if (studentCode.length > 20) errors.push(t.studentCodeTooLong);
      else if (takenCodes.has(studentCode)) errors.push(t.rowCodeTaken(studentCode));
      else if (codeRow.has(studentCode)) errors.push(t.rowCodeInFile(codeRow.get(studentCode)!));
    }

    const cohortName = cellText(cells.cohort);
    let cohortId: string | undefined;
    if (cohortName) {
      if (role && role !== 'STUDENT') errors.push(t.cohortNotForRole);
      else {
        cohortId = cohortIdByName.get(cohortName.toLowerCase());
        if (!cohortId) errors.push(t.rowCohortUnknown(cohortName));
      }
    }

    if (errors.length > 0 || !name || !email || !role) return { row, cells, errors };

    // The same schema POST /users uses has the last word, so the two paths cannot drift apart.
    const parsed = createUserSchema.safeParse({
      name,
      email,
      role,
      ...(studentCode ? { studentCode } : {}),
      ...(cohortId ? { cohortId } : {}),
    });
    if (!parsed.success) {
      return { row, cells, errors: [...new Set(parsed.error.issues.map((i) => i.message))] };
    }
    emailRow.set(email, row);
    if (studentCode) codeRow.set(studentCode, row);
    return { row, cells, errors, input: parsed.data };
  });
}

// ---------------------------------------------------------------------------------------------
// Saving the valid rows
// ---------------------------------------------------------------------------------------------

export type CreateOutcome = { ok: true; temporaryPassword: string } | { ok: false; error: string };

const HASH_BATCH = 16; // hashing runs on Node's thread pool; this many at a time keeps it busy

async function withPasswords(items: { row: number; input: CreateUserInput }[]) {
  const out: { row: number; input: CreateUserInput; temporaryPassword: string; hash: string }[] =
    [];
  for (let i = 0; i < items.length; i += HASH_BATCH) {
    const part = await Promise.all(
      items.slice(i, i + HASH_BATCH).map(async (item) => {
        const temporaryPassword = generateTemporaryPassword();
        return { ...item, temporaryPassword, hash: await hashPassword(temporaryPassword) };
      }),
    );
    out.push(...part);
  }
  return out;
}

type Prepared = Awaited<ReturnType<typeof withPasswords>>;

function userData(input: CreateUserInput): Prisma.UserCreateManyInput {
  return {
    name: input.name,
    email: input.email,
    role: input.role,
    studentCode: input.studentCode ?? null,
    mustChangePassword: true,
    isActive: true,
    emailVerified: true,
  };
}

/** All rows in one transaction: fast, and all or nothing. */
async function insertBatch(prepared: Prepared): Promise<void> {
  await db.$transaction(
    async (tx) => {
      const users = await tx.user.createManyAndReturn({
        data: prepared.map((p) => userData(p.input)),
        select: { id: true, email: true },
      });
      const idByEmail = new Map(users.map((u) => [u.email, u.id]));
      await tx.account.createMany({
        data: prepared.map((p) => {
          const userId = idByEmail.get(p.input.email)!;
          return { userId, accountId: userId, providerId: 'credential', password: p.hash };
        }),
      });
      const members = prepared.flatMap((p) =>
        p.input.cohortId
          ? [{ userId: idByEmail.get(p.input.email)!, cohortId: p.input.cohortId }]
          : [],
      );
      if (members.length > 0) await tx.cohortMember.createMany({ data: members });
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
}

async function insertOne(p: Prepared[number]): Promise<void> {
  await db.$transaction(async (tx) => {
    const user = await tx.user.create({ data: userData(p.input), select: { id: true } });
    await tx.account.create({
      data: { userId: user.id, accountId: user.id, providerId: 'credential', password: p.hash },
    });
    if (p.input.cohortId) {
      await tx.cohortMember.create({ data: { userId: user.id, cohortId: p.input.cohortId } });
    }
  });
}

function rowErrorFor(err: unknown, input: CreateUserInput): string {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    return JSON.stringify(err.meta ?? {}).includes('studentCode')
      ? t.rowCodeTaken(input.studentCode ?? '')
      : t.rowEmailTaken(input.email);
  }
  return t.rowSaveFailed;
}

/**
 * Creates the users, each with its own random temporary password. Normally one batch transaction;
 * if anything in it fails (for example someone created the same email a moment ago) it falls back to
 * one row at a time, so a single bad row cannot stop the others and each failure is reported on its row.
 */
export async function createImportedUsers(
  items: { row: number; input: CreateUserInput }[],
): Promise<Map<number, CreateOutcome>> {
  const outcomes = new Map<number, CreateOutcome>();
  if (items.length === 0) return outcomes;
  const prepared = await withPasswords(items);

  try {
    await insertBatch(prepared);
    for (const p of prepared)
      outcomes.set(p.row, { ok: true, temporaryPassword: p.temporaryPassword });
    return outcomes;
  } catch {
    // fall through to one by one
  }
  for (const p of prepared) {
    try {
      await insertOne(p);
      outcomes.set(p.row, { ok: true, temporaryPassword: p.temporaryPassword });
    } catch (err) {
      outcomes.set(p.row, { ok: false, error: rowErrorFor(err, p.input) });
    }
  }
  return outcomes;
}

// ---------------------------------------------------------------------------------------------
// The import
// ---------------------------------------------------------------------------------------------

/** POST /users/import. `dryRun` checks and reports; otherwise the OK rows are created. */
export async function importUsers(
  actor: AppSession,
  file: ImportInput,
  dryRun: boolean,
): Promise<ImportResult> {
  let table;
  try {
    table = await readTable(file, USER_IMPORT_COLUMNS);
  } catch (err) {
    if (err instanceof ImportFileError) {
      throw new ApiError('VALIDATION', err.message, {
        fieldErrors: { file: err.messages },
        formErrors: [],
      });
    }
    throw err;
  }

  const prepared = await prepareUserRows(table.rows);
  const outcomes = dryRun
    ? new Map<number, CreateOutcome>()
    : await createImportedUsers(
        prepared.flatMap((p) => (p.input ? [{ row: p.row, input: p.input }] : [])),
      );

  let created = 0;
  const rows: ImportRowResult[] = prepared.map((p) => {
    if (p.errors.length > 0) return errorRow(p.row, p.cells, p.errors);
    if (dryRun) return okRow(p.row, p.cells);
    const outcome = outcomes.get(p.row);
    if (outcome?.ok) {
      created++;
      return { ...okRow(p.row, p.cells), temporaryPassword: outcome.temporaryPassword };
    }
    return errorRow(p.row, p.cells, [outcome?.ok === false ? outcome.error : t.rowSaveFailed]);
  });

  if (!dryRun) {
    await audit(actor, 'user.import', { type: 'User', metadata: { rows: rows.length, created } });
  }
  return buildImportResult(rows, { dryRun, created });
}
