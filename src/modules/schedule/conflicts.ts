import type { components } from '@/lib/api/schema';

type Conflict = components['schemas']['Conflict'];
type CapacityWarning = components['schemas']['CapacityWarning'];

export type ConflictCheckSession = {
  sectionCode: string;
  teacherId: string;
  cohortId: string | null;
  studentIds: readonly string[];
  roomId: string;
  roomCode: string;
  roomCapacity: number;
  enrolledCount: number;
  dayOfWeek: components['schemas']['DayOfWeek'];
  startMin: number;
  endMin: number;
  validFrom: string;
  validTo: string;
};

export type ExistingConflictCheckSession = ConflictCheckSession & {
  sessionId: string;
};

export type ConflictCheckResult = {
  conflicts: Conflict[];
  capacityWarning: Omit<CapacityWarning, 'sessionId'> | null;
};

function intervalsOverlap(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA < endB && startB < endA;
}

function dateRangesOverlap(fromA: string, toA: string, fromB: string, toB: string): boolean {
  return fromA <= toB && fromB <= toA;
}

function formatTime(minutes: number): string {
  const hours = Math.floor(minutes / 60)
    .toString()
    .padStart(2, '0');
  const remainder = (minutes % 60).toString().padStart(2, '0');
  return `${hours}:${remainder}`;
}

function createConflict(
  type: Conflict['type'],
  session: ExistingConflictCheckSession,
  studentCount?: number,
): Conflict {
  return {
    type,
    withSessionId: session.sessionId,
    section: session.sectionCode,
    day: session.dayOfWeek,
    start: formatTime(session.startMin),
    end: formatTime(session.endMin),
    room: session.roomCode,
    ...(studentCount === undefined ? {} : { studentCount }),
  };
}

function countSharedStudents(candidateIds: ReadonlySet<string>, existingIds: readonly string[]) {
  let count = 0;
  const counted = new Set<string>();

  for (const studentId of existingIds) {
    if (candidateIds.has(studentId) && !counted.has(studentId)) {
      counted.add(studentId);
      count += 1;
    }
  }

  return count;
}

export function checkSessionConflicts(
  candidate: ConflictCheckSession,
  existingSessions: readonly ExistingConflictCheckSession[],
): ConflictCheckResult {
  const conflicts: Conflict[] = [];
  const candidateStudentIds = new Set(candidate.studentIds);

  for (const session of existingSessions) {
    if (
      candidate.dayOfWeek !== session.dayOfWeek ||
      !dateRangesOverlap(
        candidate.validFrom,
        candidate.validTo,
        session.validFrom,
        session.validTo,
      ) ||
      !intervalsOverlap(candidate.startMin, candidate.endMin, session.startMin, session.endMin)
    ) {
      continue;
    }

    if (candidate.roomId === session.roomId) {
      conflicts.push(createConflict('ROOM', session));
    }

    if (candidate.teacherId === session.teacherId) {
      conflicts.push(createConflict('TEACHER', session));
    }

    if (candidate.cohortId !== null && candidate.cohortId === session.cohortId) {
      conflicts.push(createConflict('COHORT', session));
    } else {
      const studentCount = countSharedStudents(candidateStudentIds, session.studentIds);
      if (studentCount > 0) {
        conflicts.push(createConflict('STUDENT', session, studentCount));
      }
    }
  }

  const capacityWarning =
    candidate.enrolledCount > candidate.roomCapacity
      ? {
          section: candidate.sectionCode,
          room: candidate.roomCode,
          roomCapacity: candidate.roomCapacity,
          enrolledCount: candidate.enrolledCount,
        }
      : null;

  return { conflicts, capacityWarning };
}
