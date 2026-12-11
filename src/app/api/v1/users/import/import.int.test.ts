/* eslint-disable @typescript-eslint/no-explicit-any -- test helpers read loosely typed JSON bodies */
import ExcelJS from 'exceljs';
import { beforeEach, describe, expect, it } from 'vitest';
import { POST as importUsers } from '@/app/api/v1/users/import/route';
import { GET as downloadTemplate } from '@/app/api/v1/users/import/template/route';
import { db } from '@/lib/db';
import { readTable } from '@/lib/import';
import { requireSession } from '@/lib/rbac';
import { createImportedUsers, USER_IMPORT_COLUMNS } from '@/modules/platform/user-import';
import {
  createUserWithPassword,
  requestWithCookie,
  signInCookie,
} from '../../../../../../tests/auth-helpers';
import { createCohort, createUser as makeUser, resetDb } from '../../../../../../tests/factories';
import { bytes, makeXlsx, type TestCell } from '../../../../../../tests/xlsx-helpers';

const ORIGIN = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const HEADER = ['name', 'email', 'role', 'studentCode', 'cohort'];

type Json = Record<string, any>;
let admin: { id: string; email: string; cookie: string };
let teacher: { cookie: string };
let student: { cookie: string };

async function account(role: 'ADMIN' | 'TEACHER' | 'STUDENT') {
  const { user } = await createUserWithPassword({ role });
  return { id: user.id, email: user.email, cookie: await signInCookie(user.email) };
}

function upload(
  file: { data: Uint8Array; name?: string } | null,
  options: { dryRun?: string; cookie?: string } = {},
): Request {
  const form = new FormData();
  if (file)
    form.append(
      'file',
      new File([file.data as BlobPart], file.name ?? 'users.xlsx', { type: XLSX }),
    );
  if (options.dryRun !== undefined) form.append('dryRun', options.dryRun);
  return new Request(`${ORIGIN}/api/v1/users/import`, {
    method: 'POST',
    headers: options.cookie ? { cookie: options.cookie } : {},
    body: form,
  });
}

const run = (file: Parameters<typeof upload>[0], options: Parameters<typeof upload>[1] = {}) =>
  importUsers(upload(file, { cookie: admin.cookie, ...options }), undefined);
const body = async (res: Response): Promise<Json> => (await res.json()) as Json;
const sheet = async (rows: TestCell[][]) => ({ data: await makeXlsx([HEADER, ...rows]) });

beforeEach(async () => {
  await resetDb();
  admin = await account('ADMIN');
  teacher = await account('TEACHER');
  student = await account('STUDENT');
  await createCohort({ name: 'SE Year 4' });
});

describe('access control (PRT-05)', () => {
  it('PRT-05 POST /users/import returns 401 without a session and 403 for a student and a teacher', async () => {
    const file = await sheet([['A', 'a@kit.example', 'ADMIN', null, null]]);
    expect((await importUsers(upload(file), undefined)).status).toBe(401);
    expect((await importUsers(upload(file, { cookie: student.cookie }), undefined)).status).toBe(
      403,
    );
    expect((await importUsers(upload(file, { cookie: teacher.cookie }), undefined)).status).toBe(
      403,
    );
    expect(await db.user.count({ where: { email: 'a@kit.example' } })).toBe(0);
  });

  it('PRT-05 GET /users/import/template returns 401 without a session and 403 for a student and a teacher', async () => {
    const get = (cookie?: string) =>
      downloadTemplate(
        new Request(`${ORIGIN}/api/v1/users/import/template`, {
          headers: cookie ? { cookie } : {},
        }),
        undefined,
      );
    expect((await get()).status).toBe(401);
    expect((await get(student.cookie)).status).toBe(403);
    expect((await get(teacher.cookie)).status).toBe(403);
  });
});

describe('dry run: every row is OK or an error and nothing is saved (PRT-05)', () => {
  const mixed = () =>
    sheet([
      ['Sok Dara', 'sok.dara@kit.example', 'STUDENT', 'kit26001', 'SE Year 4'], // row 1: ok
      ['Ly Teacher', 'ly.teacher@kit.example', 'teacher', null, null], // row 2: ok, role in lower case
      [], // row 3: blank, skipped but counted
      ['No Email', 'nope', 'JANITOR', null, null], // row 4: bad email and bad role
      ['Needs Code', 'needs.code@kit.example', 'STUDENT', null, null], // row 5
      ['T Code', 't.code@kit.example', 'TEACHER', 'KIT1', 'SE Year 4'], // row 6: code and cohort not allowed
      ['Dup Mail', 'SOK.DARA@kit.example', 'STUDENT', 'KIT26002', null], // row 7: email repeats row 1
      ['Dup Code', 'dup.code@kit.example', 'STUDENT', 'KIT26001', null], // row 8: code repeats row 1
      ['Has Account', admin.email, 'ADMIN', null, null], // row 9: email already used
      ['Cohort X', 'cx@kit.example', 'STUDENT', 'KIT26003', 'Nope'], // row 10: unknown cohort
    ]);

  it('PRT-05 marks each row OK or error with every reason, keeps sheet row numbers, and saves nothing', async () => {
    const before = await db.user.count();
    const res = await run(await mixed(), { dryRun: 'true' });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const { data } = await body(res);

    expect(data).toMatchObject({ dryRun: true, total: 9, created: 0, skipped: 7 });
    expect(data.rows.map((r: Json) => [r.row, r.status])).toEqual([
      [1, 'ok'],
      [2, 'ok'],
      [4, 'error'],
      [5, 'error'],
      [6, 'error'],
      [7, 'error'],
      [8, 'error'],
      [9, 'error'],
      [10, 'error'],
    ]);
    const errors = (row: number): string[] => data.rows.find((r: Json) => r.row === row).errors;
    expect(errors(4)).toEqual([
      'Enter a valid email address.',
      'The role must be STUDENT, TEACHER or ADMIN.',
    ]);
    expect(errors(5)).toEqual(['Students need a student code.']);
    expect(errors(6)).toEqual([
      'Only students have a student code.',
      'Only students belong to a cohort.',
    ]);
    expect(errors(7)).toEqual(['This email is already on row 1 of the file.']);
    expect(errors(8)).toEqual(['This student code is already on row 1 of the file.']);
    expect(errors(9)).toEqual([`The email ${admin.email} is already used by an existing user.`]);
    expect(errors(10)).toEqual(['The cohort "Nope" does not exist.']);

    // The v1.0 report fields still work: one entry per message.
    // 9 messages: rows 4 and 6 have two each, rows 5, 7, 8, 9 and 10 one each.
    expect(data.errors).toHaveLength(9);
    expect(data.errors[0]).toEqual({ row: 4, message: 'Enter a valid email address.' });

    expect(data.rows.some((r: Json) => 'temporaryPassword' in r)).toBe(false);
    expect(await db.user.count()).toBe(before);
  });

  it('PRT-05 shows the values as read from the file, trimmed, never a password', async () => {
    const { data } = await body(await run(await mixed(), { dryRun: 'true' }));
    expect(data.rows[0].values).toEqual({
      name: 'Sok Dara',
      email: 'sok.dara@kit.example',
      role: 'STUDENT',
      studentCode: 'kit26001',
      cohort: 'SE Year 4',
    });
  });

  it('PRT-05 matches the cohort name ignoring letter case', async () => {
    const { data } = await body(
      await run(
        await sheet([['Case Test', 'case@kit.example', 'STUDENT', 'KIT26010', 'se year 4']]),
        { dryRun: 'true' },
      ),
    );
    expect(data.rows[0].status).toBe('ok');
  });

  it('PRT-05 reads a student code that Excel stored as a number', async () => {
    const { data } = await body(
      await run(await sheet([['Num Code', 'num@kit.example', 'STUDENT', 26011, null]]), {
        dryRun: 'true',
      }),
    );
    expect(data.rows[0]).toMatchObject({ status: 'ok', values: { studentCode: 26011 } });
  });

  it('PRT-05 an empty file with only the header has zero rows', async () => {
    const { data } = await body(await run(await sheet([]), { dryRun: 'true' }));
    expect(data).toMatchObject({ total: 0, created: 0, skipped: 0, rows: [] });
  });
});

describe('confirm: only the OK rows are saved (PRT-05)', () => {
  it('PRT-05 creates the OK rows with one-time temporary passwords and skips the rest', async () => {
    const file = await sheet([
      ['Sok Dara', 'sok.dara@kit.example', 'STUDENT', 'kit26001', 'SE Year 4'],
      ['Ly Teacher', 'ly.teacher@kit.example', 'TEACHER', null, null],
      ['Broken', 'not-an-email', 'ADMIN', null, null],
    ]);
    const before = await db.user.count();
    const res = await run(file, { dryRun: 'false' });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const { data } = await body(res);

    expect(data).toMatchObject({ dryRun: false, total: 3, created: 2, skipped: 1 });
    expect(data.rows.map((r: Json) => r.status)).toEqual(['ok', 'ok', 'error']);
    for (const row of data.rows.slice(0, 2))
      expect(row.temporaryPassword).toMatch(/^[a-km-zA-HJ-NP-Z2-9]{12}$/);
    expect('temporaryPassword' in data.rows[2]).toBe(false);
    expect(await db.user.count()).toBe(before + 2);

    const created = await db.user.findUniqueOrThrow({
      where: { email: 'sok.dara@kit.example' },
      include: { cohortMembership: { include: { cohort: true } } },
    });
    expect(created).toMatchObject({
      role: 'STUDENT',
      studentCode: 'KIT26001',
      mustChangePassword: true,
      isActive: true,
    });
    expect(created.cohortMembership?.cohort.name).toBe('SE Year 4');
    expect(await db.user.count({ where: { email: 'not-an-email' } })).toBe(0);
  });

  it('PRT-05 each created user signs in with their own temporary password and must change it', async () => {
    const file = await sheet([
      ['One', 'one@kit.example', 'TEACHER', null, null],
      ['Two', 'two@kit.example', 'TEACHER', null, null],
    ]);
    const { data } = await body(await run(file, { dryRun: 'false' }));
    const [p1, p2] = data.rows.map((r: Json) => r.temporaryPassword);
    expect(p1).not.toBe(p2);

    const cookie = await signInCookie('one@kit.example', p1);
    await expect(requireSession(requestWithCookie(cookie))).rejects.toMatchObject({
      status: 403,
      details: { reason: 'PASSWORD_CHANGE_REQUIRED' },
    });
    await expect(signInCookie('two@kit.example', p1)).rejects.toThrow(/401/);
    const account = await db.account.findFirstOrThrow({
      where: { user: { email: 'one@kit.example' } },
    });
    expect(account.password).not.toContain(p1);
  });

  it('PRT-05 a missing dryRun field means a real import', async () => {
    const { data } = await body(
      await run(await sheet([['A', 'a1@kit.example', 'ADMIN', null, null]])),
    );
    expect(data).toMatchObject({ dryRun: false, created: 1 });
  });

  it('PRT-05 imports a larger file in one go with every user, account and cohort link', async () => {
    const rows: TestCell[][] = Array.from({ length: 60 }, (_, i) => [
      `Student ${i}`,
      `bulk.${i}@kit.example`,
      'STUDENT',
      `KIT27${String(i).padStart(3, '0')}`,
      'SE Year 4',
    ]);
    const { data } = await body(await run(await sheet(rows), { dryRun: 'false' }));
    expect(data).toMatchObject({ total: 60, created: 60, skipped: 0 });
    expect(new Set(data.rows.map((r: Json) => r.temporaryPassword)).size).toBe(60);
    expect(await db.user.count({ where: { email: { startsWith: 'bulk.' } } })).toBe(60);
    expect(await db.account.count({ where: { user: { email: { startsWith: 'bulk.' } } } })).toBe(
      60,
    );
    expect(
      await db.cohortMember.count({ where: { user: { email: { startsWith: 'bulk.' } } } }),
    ).toBe(60);
  });

  it('PRT-05 a row that was OK in the preview is rejected if someone created that email in between', async () => {
    const file = await sheet([
      ['Late', 'late@kit.example', 'TEACHER', null, null],
      ['Fine', 'fine@kit.example', 'TEACHER', null, null],
    ]);
    expect((await body(await run(file, { dryRun: 'true' }))).data.skipped).toBe(0);
    await makeUser({ role: 'TEACHER', email: 'late@kit.example' });

    const { data } = await body(await run(file, { dryRun: 'false' }));
    expect(data).toMatchObject({ created: 1, skipped: 1 });
    expect(data.rows[0]).toMatchObject({
      status: 'error',
      errors: ['The email late@kit.example is already used by an existing user.'],
    });
    expect(data.rows[1].status).toBe('ok');
  });

  it('PRT-05 importing the same file twice does not create anything the second time', async () => {
    const file = await sheet([['Twice', 'twice@kit.example', 'TEACHER', null, null]]);
    expect((await body(await run(file, { dryRun: 'false' }))).data.created).toBe(1);
    const second = (await body(await run(file, { dryRun: 'false' }))).data;
    expect(second).toMatchObject({ created: 0, skipped: 1 });
    expect(await db.user.count({ where: { email: 'twice@kit.example' } })).toBe(1);
  });
});

describe('file formats and headers (PRT-05)', () => {
  it('PRT-05 reads a semicolon CSV with a byte order mark', async () => {
    const csv = '﻿name;email;role\r\nCsv Person;csv.person@kit.example;TEACHER\r\n';
    const { data } = await body(
      await run({ data: bytes(csv), name: 'people.csv' }, { dryRun: 'false' }),
    );
    expect(data).toMatchObject({ created: 1, skipped: 0 });
    expect(
      await db.user.findUniqueOrThrow({ where: { email: 'csv.person@kit.example' } }),
    ).toMatchObject({ role: 'TEACHER' });
  });

  it('PRT-05 accepts columns in any order, headers in any case, and ignores extra columns', async () => {
    const data = await makeXlsx([
      ['Notes', 'ROLE', 'E-Mail', 'Full Name'],
      ['ignore me', 'ADMIN', 'any.order@kit.example', 'Any Order'],
    ]);
    const result = (await body(await run({ data }, { dryRun: 'false' }))).data;
    expect(result).toMatchObject({ created: 1, skipped: 0 });
  });
});

describe('file-level problems are 400 with the message under "file" (PRT-05)', () => {
  const fileErrors = async (res: Response): Promise<string[]> => {
    expect(res.status).toBe(400);
    const json = await body(res);
    expect(json.error.code).toBe('VALIDATION');
    return json.error.details.fieldErrors.file;
  };

  it('PRT-05 no file, an empty file, or a body that is not a form upload', async () => {
    expect(await fileErrors(await run(null))).toEqual(['Choose a file to import.']);
    expect(await fileErrors(await run({ data: new Uint8Array() }))).toEqual([
      'Choose a file to import.',
    ]);
    const json = await importUsers(
      new Request(`${ORIGIN}/api/v1/users/import`, {
        method: 'POST',
        headers: { cookie: admin.cookie, 'content-type': 'application/json' },
        body: '{}',
      }),
      undefined,
    );
    expect((await fileErrors(json))[0]).toContain('multipart/form-data');
  });

  it('PRT-05 wrong headers name what is missing', async () => {
    const data = await makeXlsx([
      ['name', 'email'],
      ['A', 'a@kit.example'],
    ]);
    expect((await fileErrors(await run({ data })))[0]).toContain('Missing column: role');
    const unrelated = await makeXlsx([
      ['Phone', 'Address'],
      ['1', '2'],
    ]);
    expect((await fileErrors(await run({ data: unrelated })))[0]).toContain(
      'None of the expected columns',
    );
  });

  it('PRT-05 other file types and old .xls files are refused', async () => {
    expect((await fileErrors(await run({ data: bytes('a,b'), name: 'notes.txt' })))[0]).toContain(
      '.xlsx (Excel) or .csv',
    );
    expect((await fileErrors(await run({ data: bytes('x'), name: 'old.xls' })))[0]).toContain(
      'Save the file as .xlsx',
    );
  });

  it('PRT-05 a file-level error saves nothing and does not count as a sign-in failure', async () => {
    const before = await db.user.count();
    await run({ data: bytes('a,b'), name: 'notes.txt' });
    expect(await db.user.count()).toBe(before);
    expect(await db.loginThrottle.count()).toBe(0);
  });
});

describe('createImportedUsers: failing rows do not stop the others (PRT-05)', () => {
  const input = (email: string, studentCode?: string) => ({
    name: email,
    email,
    role: (studentCode ? 'STUDENT' : 'TEACHER') as 'STUDENT' | 'TEACHER',
    ...(studentCode ? { studentCode } : {}),
  });

  it('PRT-05 falls back to one row at a time when the batch fails, and names the failing rows', async () => {
    // The checks before saving normally prevent this; it is the safety net for a race.
    const outcomes = await createImportedUsers([
      { row: 1, input: input('same@kit.example') },
      { row: 2, input: input('same@kit.example') },
      { row: 3, input: input('other@kit.example') },
    ]);
    expect(outcomes.get(1)).toMatchObject({ ok: true });
    expect(outcomes.get(2)).toEqual({
      ok: false,
      error: 'The email same@kit.example is already used by an existing user.',
    });
    expect(outcomes.get(3)).toMatchObject({ ok: true });
    expect(
      await db.user.count({ where: { email: { in: ['same@kit.example', 'other@kit.example'] } } }),
    ).toBe(2);
  });

  it('PRT-05 reports a repeated student code on its own row', async () => {
    const outcomes = await createImportedUsers([
      { row: 1, input: input('s1@kit.example', 'KIT29001') },
      { row: 2, input: input('s2@kit.example', 'KIT29001') },
    ]);
    expect(outcomes.get(2)).toEqual({
      ok: false,
      error: 'The student code KIT29001 is already used by an existing user.',
    });
    expect(await db.user.count({ where: { email: 's2@kit.example' } })).toBe(0);
  });

  it('PRT-05 an empty list creates nothing', async () => {
    expect((await createImportedUsers([])).size).toBe(0);
  });
});

describe('GET /users/import/template (PRT-05)', () => {
  const get = () =>
    downloadTemplate(
      new Request(`${ORIGIN}/api/v1/users/import/template`, { headers: { cookie: admin.cookie } }),
      undefined,
    );

  it('PRT-05 downloads an Excel file named for the download', async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe(XLSX);
    expect(res.headers.get('content-disposition')).toBe(
      'attachment; filename="kit-users-template.xlsx"',
    );
  });

  it('PRT-05 the template has exactly the importer columns, a role dropdown, and imports as an empty file', async () => {
    const data = new Uint8Array(await (await get()).arrayBuffer());
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      Buffer.from(data) as unknown as Parameters<typeof workbook.xlsx.load>[0],
    );
    const users = workbook.getWorksheet('Users')!;
    expect(users.getRow(1).values).toEqual([
      undefined,
      'name',
      'email',
      'role',
      'studentCode',
      'cohort',
    ]);
    expect(users.getCell(2, 3).dataValidation.formulae).toEqual(['"STUDENT,TEACHER,ADMIN"']);
    expect(workbook.getWorksheet('Instructions')).toBeDefined();

    const table = await readTable(
      { name: 'kit-users-template.xlsx', bytes: data },
      USER_IMPORT_COLUMNS,
    );
    expect(table.rows).toEqual([]);
  });

  it('PRT-05 a filled-in copy of the template imports', async () => {
    const data = new Uint8Array(await (await get()).arrayBuffer());
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      Buffer.from(data) as unknown as Parameters<typeof workbook.xlsx.load>[0],
    );
    workbook.getWorksheet('Users')!.getRow(2).values = [
      'Template Person',
      'template.person@kit.example',
      'STUDENT',
      'KIT26123',
      'SE Year 4',
    ];
    const filled = new Uint8Array((await workbook.xlsx.writeBuffer()) as ArrayBuffer);

    const result = (await body(await run({ data: filled }, { dryRun: 'false' }))).data;
    expect(result).toMatchObject({ created: 1, skipped: 0 });
  });
});
