import { ApiError } from '@/lib/api/errors';
import { importFileApiError } from '@/lib/api/import-errors';
import { audit } from '@/lib/audit';
import { db } from '@/lib/db';
import {
  buildImportResult,
  buildTemplate,
  cellText,
  errorRow,
  ImportFileError,
  okRow,
  parseDayCell,
  parseTimeCell,
  readTable,
  type CellValue,
  type ColumnSpec,
  type ImportInput,
  type ImportResult,
  type ImportRowResult,
  type RawRow,
} from '@/lib/import';
import type { AppSession } from '@/lib/rbac';
// Only the public surface of the schedule module (B): its clash rules and session saving live there.
import {
  checkSessionConflicts,
  createSession,
  type Conflict,
  type SessionDraft,
} from '@/modules/schedule';
import { messages } from './messages';

// Timetable import from Excel or CSV (A-10, SCH-12). Two calls with the same file: dryRun=true checks
// every row, including clashes with the timetable and with earlier rows, and saves nothing;
// dryRun=false saves the rows that are OK. A row is valid when its data is valid (checked here)
// AND the schedule module reports no clash (checked by schedule.checkSessionConflicts).

const t = messages.timetable;

const DAY_NAMES = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const OPEN_MIN = 7 * 60; // 07:00
const CLOSE_MIN = 21 * 60; // 21:00
const GRID_MIN = 15;

export const SESSION_IMPORT_COLUMNS: ColumnSpec[] = [
  {
    key: 'courseCode',
    header: 'courseCode',
    required: true,
    description: t.templateCourse,
    example: 'SE301',
  },
  {
    key: 'sectionLabel',
    header: 'sectionLabel',
    required: true,
    aliases: ['section'],
    description: t.templateLabel,
    example: 'A',
  },
  {
    key: 'day',
    header: 'day',
    required: true,
    description: t.templateDay,
    example: 'Mon',
    options: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  },
  {
    key: 'start',
    header: 'start',
    required: true,
    aliases: ['startTime'],
    description: t.templateStart,
    example: '08:00',
  },
  {
    key: 'end',
    header: 'end',
    required: true,
    aliases: ['endTime'],
    description: t.templateEnd,
    example: '09:30',
  },
  {
    key: 'roomCode',
    header: 'roomCode',
    required: true,
    aliases: ['room'],
    description: t.templateRoom,
    example: 'B201',
  },
  {
    key: 'teacherEmail',
    header: 'teacherEmail',
    required: true,
    aliases: ['teacher'],
    description: t.templateTeacher,
    example: 'teacher@kit.example',
  },
  {
    key: 'cohort',
    header: 'cohort',
    required: false,
    description: t.templateCohort,
    example: 'SE Batch 12',
  },
  {
    key: 'capacity',
    header: 'capacity',
    required: false,
    description: t.templateCapacity,
    example: '40',
  },
];

/** The downloadable template (GET /sessions/import/template). */
export function buildSessionImportTemplate(): Promise<Uint8Array> {
  return buildTemplate({
    sheetName: t.templateSheet,
    columns: SESSION_IMPORT_COLUMNS,
    instructions: [...t.templateInstructions],
  });
}

/** Problems with the times of one session: opening hours, the 15 minute grid, end after start. */
export function checkTimes(startMin: number, endMin: number): string[] {
  const errors: string[] = [];
  if (startMin < OPEN_MIN || endMin > CLOSE_MIN) errors.push(t.rowHours);
  if (startMin % GRID_MIN !== 0 || endMin % GRID_MIN !== 0) errors.push(t.rowGrid);
  if (endMin <= startMin) errors.push(t.rowEndAfterStart);
  return errors;
}

/** A clash from the schedule module, as one sentence naming the other section, time and room. */
export function conflictMessage(c: Conflict): string {
  const when = `${DAY_NAMES[c.day] ?? c.day} ${c.start}-${c.end}`;
  switch (c.type) {
    case 'ROOM':
      return t.conflictRoom(c.room, c.section, when);
    case 'TEACHER':
      return t.conflictTeacher(c.section, when, c.room);
    case 'COHORT':
      return t.conflictCohort(c.section, when, c.room);
    case 'STUDENT':
      return t.conflictStudents(c.studentCount ?? 0, c.section, when);
  }
}

// ---------------------------------------------------------------------------------------------
// Checking the rows
// ---------------------------------------------------------------------------------------------

/** The draft the schedule module receives; `capacity` is for a section created by the import. */
export type ImportDraft = SessionDraft & { capacity?: number };

type Lookups = {
  termId: string;
  courses: Map<string, { id: string; code: string }>;
  rooms: Map<string, { id: string; code: string; isActive: boolean }>;
  teachers: Map<string, { id: string; role: string; isActive: boolean }>;
  cohorts: Map<string, string>;
  /** "courseId|LABEL" -> teacher of the section that already exists in this term. */
  sections: Map<string, string>;
};

async function loadLookups(rows: RawRow[], termId: string): Promise<Lookups> {
  const teacherEmails = [
    ...new Set(
      rows
        .map((r) => cellText(r.cells.teacherEmail)?.toLowerCase())
        .filter((email): email is string => Boolean(email)),
    ),
  ];
  const [courses, rooms, teachers, cohorts, sections] = await Promise.all([
    db.course.findMany({ select: { id: true, code: true } }),
    db.room.findMany({ select: { id: true, code: true, isActive: true } }),
    teacherEmails.length === 0
      ? []
      : db.user.findMany({
          where: { email: { in: teacherEmails } },
          select: { id: true, email: true, role: true, isActive: true },
        }),
    db.cohort.findMany({ select: { id: true, name: true } }),
    db.section.findMany({
      where: { termId },
      select: { courseId: true, label: true, teacherId: true },
    }),
  ]);
  return {
    termId,
    courses: new Map(courses.map((c) => [c.code.toLowerCase(), c])),
    rooms: new Map(rooms.map((r) => [r.code.toLowerCase(), r])),
    teachers: new Map(teachers.map((u) => [u.email, u])),
    cohorts: new Map(cohorts.map((c) => [c.name.toLowerCase(), c.id])),
    sections: new Map(sections.map((s) => [`${s.courseId}|${s.label}`, s.teacherId])),
  };
}

export type PreparedSession = {
  row: number;
  cells: Record<string, CellValue>;
  errors: string[];
  warnings: string[];
  draft?: ImportDraft;
  /** "courseId|LABEL": which section the row belongs to (set when the row has a draft). */
  sectionKey?: string;
  /** Identity of the exact session (section, day, start, end) for spotting repeated rows. */
  slotKey?: string;
};

/** Everything about one row that can be decided without the schedule module. */
function buildDraft(
  { row, cells }: RawRow,
  lookups: Lookups,
  seen: { sections: Map<string, { teacherId: string; row: number }>; slots: Map<string, number> },
): PreparedSession {
  const errors: string[] = [];

  const courseText = cellText(cells.courseCode);
  const course = courseText ? lookups.courses.get(courseText.toLowerCase()) : undefined;
  if (!courseText) errors.push(t.rowCourseMissing);
  else if (!course) errors.push(t.rowCourseUnknown(courseText));

  const label = cellText(cells.sectionLabel)?.toUpperCase();
  if (!label) errors.push(t.rowLabelMissing);
  else if (label.length > 20) errors.push(t.rowLabelTooLong);

  const day = parseDayCell(cells.day);
  if (!day) errors.push(t.rowDayMissing);
  else if (!day.ok) errors.push(day.reason);

  const start = parseTimeCell(cells.start);
  const end = parseTimeCell(cells.end);
  if (!start) errors.push(t.rowStartMissing);
  else if (!start.ok) errors.push(start.reason);
  if (!end) errors.push(t.rowEndMissing);
  else if (!end.ok) errors.push(end.reason);
  if (start?.ok && end?.ok) errors.push(...checkTimes(start.value.minutes, end.value.minutes));

  const roomText = cellText(cells.roomCode);
  const room = roomText ? lookups.rooms.get(roomText.toLowerCase()) : undefined;
  if (!roomText) errors.push(t.rowRoomMissing);
  else if (!room) errors.push(t.rowRoomUnknown(roomText));
  else if (!room.isActive) errors.push(t.rowRoomInactive(room.code));

  const emailText = cellText(cells.teacherEmail)?.toLowerCase();
  const teacher = emailText ? lookups.teachers.get(emailText) : undefined;
  if (!emailText) errors.push(t.rowTeacherMissing);
  else if (!teacher) errors.push(t.rowTeacherUnknown(emailText));
  else if (teacher.role !== 'TEACHER') errors.push(t.rowTeacherNotTeacher(emailText));
  else if (!teacher.isActive) errors.push(t.rowTeacherInactive(emailText));

  const cohortText = cellText(cells.cohort);
  const cohortId = cohortText ? lookups.cohorts.get(cohortText.toLowerCase()) : undefined;
  if (cohortText && !cohortId) errors.push(t.rowCohortUnknown(cohortText));

  let capacity: number | undefined;
  const capacityText = cellText(cells.capacity);
  if (capacityText) {
    const n = Number(capacityText);
    if (Number.isInteger(n) && n >= 1 && n <= 1000) capacity = n;
    else errors.push(t.rowCapacityInvalid);
  }

  // The section this row belongs to: an existing one must have the same teacher, and so must the
  // earlier rows of this file that name it.
  if (course && label && teacher?.role === 'TEACHER' && teacher.isActive) {
    const sectionCode = `${course.code}-${label}`;
    const existingTeacher = lookups.sections.get(`${course.id}|${label}`);
    const earlier = seen.sections.get(`${course.id}|${label}`);
    if (existingTeacher && existingTeacher !== teacher.id)
      errors.push(t.rowSectionTeacher(sectionCode));
    else if (!existingTeacher && earlier && earlier.teacherId !== teacher.id) {
      errors.push(t.rowSectionTeacherInFile(sectionCode, earlier.row));
    }
  }

  // The exact same session twice in one file (the clash check would also find it; this says so plainly).
  const slotKey =
    course && label && day?.ok && start?.ok && end?.ok
      ? [course.id, label, day.value, start.value.minutes, end.value.minutes].join('|')
      : null;
  if (slotKey && seen.slots.has(slotKey)) errors.push(t.rowSameAsRow(seen.slots.get(slotKey)!));

  if (
    errors.length > 0 ||
    !course ||
    !label ||
    !day?.ok ||
    !start?.ok ||
    !end?.ok ||
    !room ||
    !teacher
  ) {
    return { row, cells, errors, warnings: [] };
  }

  const draft: ImportDraft = {
    termId: lookups.termId,
    courseCode: course.code,
    sectionLabel: label,
    teacherId: teacher.id,
    cohortId: cohortId ?? null,
    roomId: room.id,
    dayOfWeek: day.value as SessionDraft['dayOfWeek'],
    startTime: start.value.text,
    endTime: end.value.text,
    ...(capacity ? { capacity } : {}),
  };
  return {
    row,
    cells,
    errors: [],
    warnings: [],
    draft,
    sectionKey: `${course.id}|${label}`,
    slotKey: slotKey ?? undefined,
  };
}

/**
 * Checks every row. Valid rows are passed to the schedule module as `extraDrafts` for the rows after
 * them, so a later row that clashes with an earlier valid row is reported. Preview and save run this
 * same check, so what the admin sees in the preview is what the import does.
 */
export async function prepareSessionRows(
  rows: RawRow[],
  termId: string,
): Promise<PreparedSession[]> {
  const lookups = await loadLookups(rows, termId);
  const seen = {
    sections: new Map<string, { teacherId: string; row: number }>(),
    slots: new Map<string, number>(),
  };
  const accepted: ImportDraft[] = [];
  const out: PreparedSession[] = [];

  for (const raw of rows) {
    const prepared = buildDraft(raw, lookups, seen);
    if (prepared.draft) {
      const result = await checkSessionConflicts(prepared.draft, [...accepted]);
      if (result.conflicts.length > 0) {
        prepared.errors.push(...result.conflicts.map(conflictMessage));
        delete prepared.draft;
      } else if (result.capacityWarning) {
        const w = result.capacityWarning;
        prepared.warnings.push(t.warnCapacity(w.room, w.roomCapacity, w.enrolledCount));
      }
    }
    if (prepared.draft && prepared.sectionKey) {
      // Only now is the row valid: later rows are compared with it.
      accepted.push(prepared.draft);
      if (!seen.sections.has(prepared.sectionKey)) {
        seen.sections.set(prepared.sectionKey, {
          teacherId: prepared.draft.teacherId,
          row: raw.row,
        });
      }
      if (prepared.slotKey) seen.slots.set(prepared.slotKey, raw.row);
    }
    out.push(prepared);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// The import
// ---------------------------------------------------------------------------------------------

async function resolveTermId(termId: string | undefined): Promise<string> {
  if (termId) {
    const term = await db.term.findUnique({ where: { id: termId }, select: { id: true } });
    if (!term) throw new ApiError('NOT_FOUND', t.termNotFound);
    return term.id;
  }
  const current = await db.term.findFirst({ where: { isCurrent: true }, select: { id: true } });
  if (!current) throw new ApiError('NOT_FOUND', t.noCurrentTerm);
  return current.id;
}

/** Why saving a row failed: the schedule module's own clash message if it gave one, else a generic line. */
function saveFailureMessage(err: unknown): string {
  if (err instanceof ApiError && err.code === 'CONFLICT') {
    const conflicts = (err.details as { conflicts?: Conflict[] } | undefined)?.conflicts;
    if (Array.isArray(conflicts) && conflicts.length > 0)
      return conflicts.map(conflictMessage).join(' ');
    return err.message;
  }
  return t.rowSaveFailed;
}

/** POST /sessions/import. `dryRun` checks and reports; otherwise the OK rows are saved. */
export async function importTimetable(
  actor: AppSession,
  file: ImportInput,
  options: { dryRun: boolean; termId?: string },
): Promise<ImportResult> {
  const termId = await resolveTermId(options.termId);

  let table;
  try {
    table = await readTable(file, SESSION_IMPORT_COLUMNS);
  } catch (err) {
    if (err instanceof ImportFileError) throw importFileApiError(err);
    throw err;
  }

  const prepared = await prepareSessionRows(table.rows, termId);

  let saved = 0;
  const rows: ImportRowResult[] = [];
  for (const p of prepared) {
    if (!p.draft) {
      rows.push(errorRow(p.row, p.cells, p.errors));
      continue;
    }
    if (options.dryRun) {
      rows.push(okRow(p.row, p.cells, p.warnings));
      continue;
    }
    let session;
    try {
      session = await createSession(p.draft);
    } catch (err) {
      rows.push(errorRow(p.row, p.cells, [saveFailureMessage(err)]));
      continue;
    }
    // Until the schedule module (B-07) replaces its day-0 stub, createSession saves nothing and
    // returns a fixture. Say so instead of reporting sessions as saved that were not.
    if (session.id.startsWith('stub-')) throw new ApiError('INTERNAL', t.scheduleNotReady);
    saved++;
    rows.push(okRow(p.row, p.cells, p.warnings));
  }

  if (!options.dryRun) {
    await audit(actor, 'session.import', {
      type: 'Section',
      metadata: { rows: rows.length, saved, termId },
    });
  }
  return buildImportResult(rows, { dryRun: options.dryRun, created: saved });
}
