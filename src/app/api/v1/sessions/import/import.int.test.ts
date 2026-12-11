/* eslint-disable @typescript-eslint/no-explicit-any -- test helpers read loosely typed JSON bodies */
import ExcelJS from 'exceljs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The schedule module (B) is still a stub, so its clash rules and saving are faked here. This tests
// what the import itself does: the checks it owns, what it hands to the schedule module, and how it
// reports the answers. When B-07 lands the real functions replace this fake with no change to A.
const engine = vi.hoisted(() => ({ check: vi.fn(), create: vi.fn() }));
vi.mock('@/modules/schedule', () => ({
  checkSessionConflicts: engine.check,
  createSession: engine.create,
}));

import { POST as importSessions } from '@/app/api/v1/sessions/import/route';
import { GET as downloadTemplate } from '@/app/api/v1/sessions/import/template/route';
import { ApiError } from '@/lib/api/errors';
import { db } from '@/lib/db';
import { readTable } from '@/lib/import';
import { SESSION_IMPORT_COLUMNS, checkTimes } from '@/modules/platform/timetable-import';
import { createUserWithPassword, signInCookie } from '../../../../../../tests/auth-helpers';
import {
  createCohort,
  createCourse,
  createRoom,
  createSection,
  createTerm,
  createUser as makeUser,
  resetDb,
} from '../../../../../../tests/factories';
import { bytes, makeXlsx, timeCell, type TestCell } from '../../../../../../tests/xlsx-helpers';

const ORIGIN = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const HEADER = [
  'courseCode',
  'sectionLabel',
  'day',
  'start',
  'end',
  'roomCode',
  'teacherEmail',
  'cohort',
  'capacity',
];

type Json = Record<string, any>;
type Draft = Record<string, any>;
const json = async (res: Response): Promise<Json> => (await res.json()) as Json;
const toMin = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

let admin: { cookie: string };
let student: { cookie: string };
let teacher: { cookie: string };
let ids: {
  term: string;
  otherTerm: string;
  room: string;
  room2: string;
  teacher: string;
  teacher2: string;
  cohort: string;
};
const roomCode = new Map<string, string>();

/** A stand-in for B's conflict engine: reports a room clash with an earlier row of the same file. */
function installFakeEngine() {
  engine.check.mockImplementation(async (draft: Draft, extras: Draft[]) => {
    const clash = extras.find(
      (e) =>
        e.roomId === draft.roomId &&
        e.dayOfWeek === draft.dayOfWeek &&
        toMin(draft.startTime) < toMin(e.endTime) &&
        toMin(e.startTime) < toMin(draft.endTime),
    );
    return {
      conflicts: clash
        ? [
            {
              type: 'ROOM',
              withSessionId: 'x',
              section: `${clash.courseCode}-${clash.sectionLabel}`,
              day: clash.dayOfWeek,
              start: clash.startTime,
              end: clash.endTime,
              room: roomCode.get(clash.roomId) ?? '?',
            },
          ]
        : [],
      capacityWarning: null,
    };
  });
  engine.create.mockImplementation(async (draft: Draft) => ({
    id: 'saved',
    sectionId: 's',
    roomId: draft.roomId,
    dayOfWeek: draft.dayOfWeek,
    startTime: draft.startTime,
    endTime: draft.endTime,
    validFrom: '2026-11-02',
    validTo: '2027-03-12',
  }));
}

function upload(
  file: { data: Uint8Array; name?: string } | null,
  o: { dryRun?: string; termId?: string; cookie?: string } = {},
): Request {
  const form = new FormData();
  if (file)
    form.append(
      'file',
      new File([file.data as BlobPart], file.name ?? 'timetable.xlsx', { type: XLSX }),
    );
  if (o.dryRun !== undefined) form.append('dryRun', o.dryRun);
  if (o.termId !== undefined) form.append('termId', o.termId);
  return new Request(`${ORIGIN}/api/v1/sessions/import`, {
    method: 'POST',
    headers: o.cookie ? { cookie: o.cookie } : {},
    body: form,
  });
}
const run = (file: Parameters<typeof upload>[0], o: Parameters<typeof upload>[1] = {}) =>
  importSessions(upload(file, { cookie: admin.cookie, ...o }), undefined);
const sheet = async (rows: TestCell[][]) => ({ data: await makeXlsx([HEADER, ...rows]) });

async function account(role: 'ADMIN' | 'TEACHER' | 'STUDENT') {
  const { user } = await createUserWithPassword({ role });
  return { cookie: await signInCookie(user.email) };
}

beforeEach(async () => {
  await resetDb();
  engine.check.mockReset();
  engine.create.mockReset();
  installFakeEngine();

  admin = await account('ADMIN');
  teacher = await account('TEACHER');
  student = await account('STUDENT');

  const term = await createTerm({ name: 'Current', isCurrent: true });
  const otherTerm = await createTerm({ name: 'Other' });
  const room = await createRoom({ code: 'B201', capacity: 40 });
  const room2 = await createRoom({ code: 'B202', capacity: 40 });
  await createRoom({ code: 'OLD1', isActive: false });
  roomCode.set(room.id, 'B201');
  roomCode.set(room2.id, 'B202');
  await createCourse({ code: 'SE301' });
  await createCourse({ code: 'IT205' });
  const t1 = await makeUser({ role: 'TEACHER', email: 'teacher.one@kit.example' });
  const t2 = await makeUser({ role: 'TEACHER', email: 'teacher.two@kit.example' });
  await makeUser({ role: 'TEACHER', email: 'teacher.gone@kit.example', isActive: false });
  await makeUser({ role: 'STUDENT', email: 'not.a.teacher@kit.example' });
  const cohort = await createCohort({ name: 'SE Year 4' });
  ids = {
    term: term.id,
    otherTerm: otherTerm.id,
    room: room.id,
    room2: room2.id,
    teacher: t1.id,
    teacher2: t2.id,
    cohort: cohort.id,
  };
});

describe('access control (SCH-12)', () => {
  it('SCH-12 POST /sessions/import returns 401 without a session and 403 for a student and a teacher', async () => {
    const file = await sheet([
      ['SE301', 'A', 'Mon', '08:00', '09:30', 'B201', 'teacher.one@kit.example', null, null],
    ]);
    expect((await importSessions(upload(file), undefined)).status).toBe(401);
    expect((await importSessions(upload(file, { cookie: student.cookie }), undefined)).status).toBe(
      403,
    );
    expect((await importSessions(upload(file, { cookie: teacher.cookie }), undefined)).status).toBe(
      403,
    );
    expect(engine.create).not.toHaveBeenCalled();
  });

  it('SCH-12 GET /sessions/import/template returns 401 without a session and 403 for a student and a teacher', async () => {
    const get = (cookie?: string) =>
      downloadTemplate(
        new Request(`${ORIGIN}/api/v1/sessions/import/template`, {
          headers: cookie ? { cookie } : {},
        }),
        undefined,
      );
    expect((await get()).status).toBe(401);
    expect((await get(student.cookie)).status).toBe(403);
    expect((await get(teacher.cookie)).status).toBe(403);
  });
});

describe('dry run: every row is OK or an error and nothing is saved (SCH-12)', () => {
  const row = (
    over: Partial<
      Record<
        'course' | 'label' | 'day' | 'start' | 'end' | 'room' | 'teacher' | 'cohort' | 'capacity',
        TestCell
      >
    > = {},
  ): TestCell[] => [
    over.course ?? 'SE301',
    over.label ?? 'A',
    over.day ?? 'Mon',
    over.start ?? '08:00',
    over.end ?? '09:30',
    over.room ?? 'B201',
    over.teacher ?? 'teacher.one@kit.example',
    over.cohort ?? null,
    over.capacity ?? null,
  ];

  it('SCH-12 reports each row with all its reasons, keeps sheet row numbers, calls nothing that saves', async () => {
    await createSection({
      teacherId: ids.teacher2,
      termId: ids.term,
      courseId: (await db.course.findFirstOrThrow({ where: { code: 'IT205' } })).id,
      label: 'D',
    });
    const file = await sheet([
      row({ cohort: 'SE Year 4', capacity: 35 }), // 1 ok
      row({ day: 'wed', start: timeCell(8, 0), end: timeCell(9, 30) }), // 2 ok: Excel time cells, same section and teacher
      row({
        course: 'IT205',
        label: 'b',
        day: 'Tue',
        start: '9:00 AM',
        end: '10:30 AM',
        room: 'b202',
        teacher: 'TEACHER.TWO@kit.example',
      }), // 3 ok: case and AM/PM
      [], // 4 blank
      row({ course: 'NOPE101' }), // 5 unknown course
      row({ day: 'Sun' }), // 6 Sunday
      row({ day: 'Thu', start: '06:00', end: '07:30' }), // 7 before opening
      row({ day: 'Thu', start: '08:10', end: '09:00' }), // 8 off grid
      row({ day: 'Fri', start: '10:00', end: '09:00' }), // 9 end before start
      row({ label: 'L10', room: 'Z999' }), // 10 unknown room
      row({ label: 'L11', room: 'OLD1' }), // 11 inactive room
      row({ label: 'L12', teacher: 'nobody@kit.example' }), // 12 unknown teacher
      row({ label: 'L13', teacher: 'not.a.teacher@kit.example' }), // 13 a student
      row({ label: 'L14', teacher: 'teacher.gone@kit.example' }), // 14 deactivated
      row({ label: 'L15', cohort: 'No Such Cohort' }), // 15 unknown cohort
      row({ label: 'L16', capacity: 'lots' }), // 16 bad capacity
      row({ cohort: 'SE Year 4' }), // 17 same session as row 1
      row({
        course: 'IT205',
        label: 'C',
        day: 'Mon',
        start: '09:00',
        end: '10:00',
        teacher: 'teacher.two@kit.example',
      }), // 18 room clash with row 1
      row({
        day: 'Fri',
        start: '08:00',
        end: '09:00',
        room: 'B202',
        teacher: 'teacher.two@kit.example',
      }), // 19 SE301-A has teacher one on row 1
      row({ course: 'IT205', label: 'D', day: 'Sat', start: '08:00', end: '09:00', room: 'B202' }), // 20 IT205-D exists with teacher two
      row({ course: '', label: '', day: '', start: '', end: '', room: '', teacher: '' }), // blank cells only: skipped as blank
      ['', 'x', '', '', '', '', '', '', ''], // 22 almost empty
    ]);
    const res = await run(file, { dryRun: 'true' });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const { data } = await json(res);

    const status = Object.fromEntries(data.rows.map((r: Json) => [r.row, r.status]));
    expect(status).toMatchObject({ 1: 'ok', 2: 'ok', 3: 'ok' });
    for (const n of [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22])
      expect(status[n], `row ${n}`).toBe('error');
    expect(status[4]).toBeUndefined(); // blank row skipped
    expect(data).toMatchObject({ dryRun: true, created: 0 });

    const msgs = (n: number): string[] => data.rows.find((r: Json) => r.row === n).errors;
    expect(msgs(5)).toEqual(['The course NOPE101 does not exist. Create it first.']);
    expect(msgs(6)).toEqual(['Sunday is not a class day. Use Mon to Sat.']);
    expect(msgs(7)).toEqual(['Classes run from 07:00 to 21:00.']);
    expect(msgs(8)).toEqual([
      'Times must be on the 15 minute grid, for example 08:00, 08:15 or 08:30.',
    ]);
    expect(msgs(9)).toEqual(['The end time must be after the start time.']);
    expect(msgs(10)).toEqual(['The room Z999 does not exist.']);
    expect(msgs(11)).toEqual(['The room OLD1 is not in use any more.']);
    expect(msgs(12)).toEqual(['No user has the email nobody@kit.example.']);
    expect(msgs(13)).toEqual(['not.a.teacher@kit.example is not a teacher.']);
    expect(msgs(14)).toEqual(['teacher.gone@kit.example is deactivated.']);
    expect(msgs(15)).toEqual(['The cohort "No Such Cohort" does not exist.']);
    expect(msgs(16)).toEqual(['The capacity must be a whole number from 1 to 1000.']);
    expect(msgs(17)).toEqual(['This is the same session as row 1.']);
    expect(msgs(18)).toEqual(['Room B201 is already booked by SE301-A on Mon 08:00-09:30.']);
    expect(msgs(19)).toEqual(['The section SE301-A has a different teacher on row 1 of the file.']);
    expect(msgs(20)).toEqual(['The section IT205-D already exists with a different teacher.']);
    expect(msgs(22)).toEqual(
      expect.arrayContaining([
        'Enter the course code.',
        'Enter the day: Mon to Sat.',
        'Enter the start time, for example 08:00.',
      ]),
    );

    expect(engine.create).not.toHaveBeenCalled();
    expect(data.rows.some((r: Json) => 'temporaryPassword' in r)).toBe(false);
  });

  it('SCH-12 hands only the earlier VALID rows to the schedule module, and never a row that already has errors', async () => {
    const file = await sheet([
      row(), // 1 valid
      row({ course: 'NOPE101' }), // 2 invalid: must not be checked or passed on
      row({ day: 'Tue' }), // 3 valid
    ]);
    await run(file, { dryRun: 'true' });
    expect(engine.check).toHaveBeenCalledTimes(2);
    expect(engine.check.mock.calls[0]![1]).toEqual([]);
    const [draft3, extras3] = engine.check.mock.calls[1]!;
    expect(draft3).toMatchObject({ dayOfWeek: 2 });
    expect(extras3).toHaveLength(1);
    expect(extras3[0]).toMatchObject({
      courseCode: 'SE301',
      sectionLabel: 'A',
      dayOfWeek: 1,
      startTime: '08:00',
      endTime: '09:30',
    });
  });

  it('SCH-12 builds the draft the schedule module expects (ids, normalised values, term, optional capacity and cohort)', async () => {
    await run(
      await sheet([
        row({ label: 'a', day: 3, start: 0.375, end: 0.4375, cohort: 'se year 4', capacity: 35 }),
      ]),
      { dryRun: 'true' },
    );
    expect(engine.check.mock.calls[0]![0]).toEqual({
      termId: ids.term,
      courseCode: 'SE301',
      sectionLabel: 'A',
      teacherId: ids.teacher,
      cohortId: ids.cohort,
      roomId: ids.room,
      dayOfWeek: 3,
      startTime: '09:00',
      endTime: '10:30',
      capacity: 35,
    });
  });

  it('SCH-12 shows a capacity warning from the schedule module on an OK row', async () => {
    engine.check.mockResolvedValue({
      conflicts: [],
      capacityWarning: { section: 'SE301-A', room: 'B201', roomCapacity: 30, enrolledCount: 35 },
    });
    const { data } = await json(await run(await sheet([row()]), { dryRun: 'true' }));
    expect(data.rows[0]).toMatchObject({
      status: 'ok',
      warnings: ['Room B201 holds 30 but 35 students are enrolled.'],
    });
  });

  it('SCH-12 turns every clash type from the schedule module into a sentence naming the other section, time and room', async () => {
    engine.check.mockResolvedValue({
      conflicts: [
        {
          type: 'ROOM',
          withSessionId: 'a',
          section: 'SE301-A',
          day: 1,
          start: '08:00',
          end: '09:30',
          room: 'B201',
        },
        {
          type: 'TEACHER',
          withSessionId: 'b',
          section: 'IT205-B',
          day: 1,
          start: '09:00',
          end: '10:00',
          room: 'B202',
        },
        {
          type: 'COHORT',
          withSessionId: 'c',
          section: 'SE302-A',
          day: 1,
          start: '09:00',
          end: '10:00',
          room: 'B203',
        },
        {
          type: 'STUDENT',
          withSessionId: 'd',
          section: 'SE303-A',
          day: 6,
          start: '09:00',
          end: '10:00',
          room: 'B204',
          studentCount: 3,
        },
      ],
      capacityWarning: null,
    });
    const { data } = await json(await run(await sheet([row()]), { dryRun: 'true' }));
    expect(data.rows[0].errors).toEqual([
      'Room B201 is already booked by SE301-A on Mon 08:00-09:30.',
      'The teacher already teaches IT205-B on Mon 09:00-10:00 in B202.',
      'The cohort already has SE302-A on Mon 09:00-10:00 in B203.',
      '3 students are also in SE303-A on Sat 09:00-10:00.',
    ]);
  });

  it('SCH-12 imports into the term chosen in the form, and refuses an unknown term or no current term', async () => {
    await run(await sheet([row()]), { dryRun: 'true', termId: ids.otherTerm });
    expect(engine.check.mock.calls[0]![0]).toMatchObject({ termId: ids.otherTerm });

    const unknown = await run(await sheet([row()]), { dryRun: 'true', termId: 'no-such-term' });
    expect(unknown.status).toBe(404);

    await db.term.updateMany({ data: { isCurrent: false } });
    const none = await run(await sheet([row()]), { dryRun: 'true' });
    expect(none.status).toBe(404);
    expect((await json(none)).error.message).toContain('no current term');
  });
});

describe('confirm: only the OK rows are saved (SCH-12)', () => {
  const ok = (day = 'Mon', over: TestCell[] = []): TestCell[] => [
    'SE301',
    'A',
    day,
    '08:00',
    '09:30',
    'B201',
    'teacher.one@kit.example',
    null,
    null,
    ...over,
  ];

  it('SCH-12 saves each OK row through the schedule module, in order, and skips the rest', async () => {
    const file = await sheet([
      ok('Mon'),
      ['NOPE101', 'A', 'Mon', '08:00', '09:30', 'B201', 'teacher.one@kit.example', null, null],
      ok('Tue'),
    ]);
    const res = await run(file, { dryRun: 'false' });
    expect(res.status).toBe(200);
    const { data } = await json(res);

    expect(data).toMatchObject({ dryRun: false, total: 3, created: 2, skipped: 1 });
    expect(data.rows.map((r: Json) => r.status)).toEqual(['ok', 'error', 'ok']);
    expect(engine.create).toHaveBeenCalledTimes(2);
    expect(engine.create.mock.calls.map((c) => c[0].dayOfWeek)).toEqual([1, 2]);
    expect(engine.create.mock.calls[0]![0]).toMatchObject({
      termId: ids.term,
      courseCode: 'SE301',
      sectionLabel: 'A',
      teacherId: ids.teacher,
      roomId: ids.room,
    });
  });

  it('SCH-12 a missing dryRun field means a real import', async () => {
    const { data } = await json(await run(await sheet([ok()])));
    expect(data).toMatchObject({ dryRun: false, created: 1 });
  });

  it("SCH-12 a clash found while saving becomes that row's error and the other rows still save", async () => {
    engine.create.mockImplementationOnce(async () => {
      throw new ApiError('CONFLICT', 'Session clashes.', {
        conflicts: [
          {
            type: 'ROOM',
            withSessionId: 'z',
            section: 'SE301-B',
            day: 1,
            start: '08:00',
            end: '09:30',
            room: 'B201',
          },
        ],
      });
    });
    const { data } = await json(
      await run(await sheet([ok('Mon'), ok('Tue')]), { dryRun: 'false' }),
    );
    expect(data).toMatchObject({ created: 1, skipped: 1 });
    expect(data.rows[0]).toMatchObject({
      status: 'error',
      errors: ['Room B201 is already booked by SE301-B on Mon 08:00-09:30.'],
    });
    expect(data.rows[1].status).toBe('ok');
  });

  it('SCH-12 refuses to confirm while the schedule module is still the day-0 stub, instead of claiming sessions were saved', async () => {
    engine.create.mockResolvedValue({ id: 'stub-session-new' });
    const res = await run(await sheet([ok('Mon'), ok('Tue')]), { dryRun: 'false' });
    expect(res.status).toBe(500);
    const { error } = await json(res);
    expect(error.code).toBe('INTERNAL');
    expect(error.message).toContain('Nothing was saved');
    expect(engine.create).toHaveBeenCalledTimes(1); // stops at the first row
  });

  it('SCH-12 an unexpected failure while saving is reported on its row without leaking details', async () => {
    engine.create.mockImplementationOnce(async () => {
      throw new Error('connection to secret-host refused');
    });
    const { data } = await json(
      await run(await sheet([ok('Mon'), ok('Tue')]), { dryRun: 'false' }),
    );
    expect(data.rows[0]).toMatchObject({
      status: 'error',
      errors: ['This row could not be saved. Check it and import again.'],
    });
    expect(JSON.stringify(data)).not.toContain('secret-host');
    expect(data.created).toBe(1);
  });

  it('SCH-12 preview and save run the same checks, so a clash with an earlier row shows up in both', async () => {
    const file = await sheet([
      ok('Mon'),
      ['IT205', 'C', 'Mon', '09:00', '10:00', 'B201', 'teacher.two@kit.example', null, null],
    ]);
    const preview = (await json(await run(file, { dryRun: 'true' }))).data;
    const saved = (await json(await run(file, { dryRun: 'false' }))).data;
    expect(preview.rows[1].status).toBe('error');
    expect(saved.rows[1].errors).toEqual(preview.rows[1].errors);
    expect(engine.create).toHaveBeenCalledTimes(1);
  });
});

describe('file formats and file-level problems (SCH-12)', () => {
  it('SCH-12 reads a semicolon CSV with header aliases (section, room, teacher, startTime, endTime)', async () => {
    const csv =
      '﻿courseCode;section;day;startTime;endTime;room;teacher\r\nSE301;A;Mon;08:00;09:30;B201;teacher.one@kit.example\r\n';
    const { data } = await json(
      await run({ data: bytes(csv), name: 'timetable.csv' }, { dryRun: 'false' }),
    );
    expect(data).toMatchObject({ created: 1, skipped: 0 });
  });

  it('SCH-12 wrong headers, a bad file type or no file are 400 with the message under "file"', async () => {
    const wrong = await makeXlsx([
      ['courseCode', 'sectionLabel'],
      ['SE301', 'A'],
    ]);
    const a = await run({ data: wrong });
    expect(a.status).toBe(400);
    expect((await json(a)).error.details.fieldErrors.file[0]).toContain('Missing columns');
    const b = await run({ data: bytes('x'), name: 'plan.pdf' });
    expect((await json(b)).error.details.fieldErrors.file[0]).toContain('.xlsx (Excel) or .csv');
    const c = await run(null);
    expect((await json(c)).error.details.fieldErrors.file).toEqual(['Choose a file to import.']);
    expect(engine.create).not.toHaveBeenCalled();
  });
});

describe('checkTimes (SCH-12)', () => {
  it('SCH-12 accepts times inside 07:00 to 21:00 on the 15 minute grid', () => {
    expect(checkTimes(7 * 60, 8 * 60 + 15)).toEqual([]);
    expect(checkTimes(20 * 60 + 45, 21 * 60)).toEqual([]);
  });

  it('SCH-12 flags hours, grid and order, separately', () => {
    expect(checkTimes(6 * 60 + 45, 8 * 60)).toEqual(['Classes run from 07:00 to 21:00.']);
    expect(checkTimes(20 * 60, 21 * 60 + 15)).toEqual(['Classes run from 07:00 to 21:00.']);
    expect(checkTimes(8 * 60 + 5, 9 * 60)).toEqual([
      'Times must be on the 15 minute grid, for example 08:00, 08:15 or 08:30.',
    ]);
    expect(checkTimes(9 * 60, 9 * 60)).toEqual(['The end time must be after the start time.']);
    expect(checkTimes(10 * 60, 9 * 60)).toEqual(['The end time must be after the start time.']);
  });
});

describe('GET /sessions/import/template (SCH-12)', () => {
  const get = () =>
    downloadTemplate(
      new Request(`${ORIGIN}/api/v1/sessions/import/template`, {
        headers: { cookie: admin.cookie },
      }),
      undefined,
    );

  it('SCH-12 downloads an Excel file with exactly the importer columns and a day dropdown, and it imports as empty', async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe(XLSX);
    expect(res.headers.get('content-disposition')).toBe(
      'attachment; filename="kit-timetable-template.xlsx"',
    );

    const data = new Uint8Array(await res.arrayBuffer());
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      Buffer.from(data) as unknown as Parameters<typeof workbook.xlsx.load>[0],
    );
    const timetable = workbook.getWorksheet('Timetable')!;
    expect(timetable.getRow(1).values).toEqual([undefined, ...HEADER]);
    expect(timetable.getCell(2, 3).dataValidation.formulae).toEqual(['"Mon,Tue,Wed,Thu,Fri,Sat"']);
    expect(
      (
        await readTable(
          { name: 'kit-timetable-template.xlsx', bytes: data },
          SESSION_IMPORT_COLUMNS,
        )
      ).rows,
    ).toEqual([]);
  });

  it('SCH-12 a filled-in copy of the template previews', async () => {
    const data = new Uint8Array(await (await get()).arrayBuffer());
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      Buffer.from(data) as unknown as Parameters<typeof workbook.xlsx.load>[0],
    );
    workbook.getWorksheet('Timetable')!.getRow(2).values = [
      'SE301',
      'A',
      'Mon',
      '08:00',
      '09:30',
      'B201',
      'teacher.one@kit.example',
    ];
    const filled = new Uint8Array((await workbook.xlsx.writeBuffer()) as ArrayBuffer);
    const { data: result } = await json(await run({ data: filled }, { dryRun: 'true' }));
    expect(result.rows[0].status).toBe('ok');
  });
});
