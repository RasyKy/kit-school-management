// PUBLIC SURFACE of the schedule module: the only file other modules may import.
// Signatures are fixed (docs/TASKS.md "Integration points"). Changing one needs approval from every caller.
// Day-0 stubs return fixture data and never touch the database.
import type { components } from '@/lib/api/schema';
import { getCurrentTerm as readCurrentTerm } from './service';

export type Term = components['schemas']['Term'];
export type TimetableEntry = components['schemas']['TimetableEntry'];
export type ClassSession = components['schemas']['ClassSession'];
export type Conflict = components['schemas']['Conflict'];
export type CapacityWarning = components['schemas']['CapacityWarning'];

/**
 * One proposed weekly slot. Works for a section that already exists and for one that does not yet
 * (timetable import), so it names the course and label instead of a section id.
 * Times are "HH:mm" on the 15-minute grid, dates "YYYY-MM-DD"; validFrom/validTo default to the term dates.
 */
export type SessionDraft = {
  termId: string;
  courseCode: string;
  sectionLabel: string;
  teacherId: string;
  cohortId: string | null;
  roomId: string;
  dayOfWeek: components['schemas']['DayOfWeek'];
  startTime: string;
  endTime: string;
  validFrom?: string;
  validTo?: string;
};

export type SessionCheckResult = {
  /** Hard clashes (room, teacher, cohort, shared student). Any entry means the session cannot be saved. */
  conflicts: Conflict[];
  /** Soft warning: enrolled students exceed the room capacity. The session still saves. */
  capacityWarning: Omit<CapacityWarning, 'sessionId'> | null;
};

export type OpenConflictCounts = {
  conflictCount: number;
  capacityWarningCount: number;
};

const STUB_TERM: Term = {
  id: 'stub-term-2026-27-s1',
  name: '2026-27 Semester 1',
  startDate: '2026-11-02',
  endDate: '2027-03-12',
  isCurrent: true,
};

const STUB_ENTRY: TimetableEntry = {
  sessionId: 'stub-session-1',
  day: 1,
  start: '09:00',
  end: '10:30',
  course: { code: 'SE301', title: 'Software Architecture' },
  section: { id: 'stub-section-1', code: 'SE301-A', courseTitle: 'Software Architecture' },
  room: { id: 'stub-room-1', code: 'B201' },
  teacher: { id: 'stub-teacher-1', name: 'Demo Teacher' },
};

export async function getCurrentTerm(): Promise<Term | null> {
  return readCurrentTerm();
}

// STUB: owner B replaces body in ticket B-07; signature is fixed
// date is "YYYY-MM-DD"; returns that day's classes for a student (enrolled) or teacher (taught).
export async function getTodaySessions(userId: string, date: string): Promise<TimetableEntry[]> {
  void userId;
  void date;
  return [STUB_ENTRY];
}

// STUB: owner B replaces body in ticket B-07; signature is fixed
// Sections the user teaches or is enrolled in, within one term.
export async function getUserSectionIds(userId: string, termId: string): Promise<string[]> {
  void userId;
  void termId;
  return ['stub-section-1'];
}

// STUB: owner B replaces body in ticket B-07; signature is fixed
export async function countOpenConflicts(termId: string): Promise<OpenConflictCounts> {
  void termId;
  return { conflictCount: 0, capacityWarningCount: 1 };
}

// STUB: owner B replaces body in ticket B-07; signature is fixed
// Checks one proposed session against the database and against earlier import rows (extraDrafts).
export async function checkSessionConflicts(
  draft: SessionDraft,
  extraDrafts: SessionDraft[],
): Promise<SessionCheckResult> {
  void draft;
  void extraDrafts;
  return { conflicts: [], capacityWarning: null };
}

// STUB: owner B replaces body in ticket B-07; signature is fixed
// Saves the session and creates the section if it is missing. Rejects with a CONFLICT ApiError on a clash.
export async function createSession(input: SessionDraft): Promise<ClassSession> {
  return {
    id: 'stub-session-new',
    sectionId: 'stub-section-1',
    roomId: input.roomId,
    dayOfWeek: input.dayOfWeek,
    startTime: input.startTime,
    endTime: input.endTime,
    validFrom: input.validFrom ?? STUB_TERM.startDate,
    validTo: input.validTo ?? STUB_TERM.endDate,
  };
}
