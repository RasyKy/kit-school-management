import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import {
  checkSessionConflicts,
  type ConflictCheckSession,
  type ExistingConflictCheckSession,
} from './conflicts';

function candidate(overrides: Partial<ConflictCheckSession> = {}): ConflictCheckSession {
  return {
    sectionCode: 'SE301-A',
    teacherId: 'teacher-1',
    cohortId: 'cohort-1',
    studentIds: ['student-1'],
    roomId: 'room-1',
    roomCode: 'B201',
    roomCapacity: 30,
    enrolledCount: 20,
    dayOfWeek: 1,
    startMin: 540,
    endMin: 600,
    validFrom: '2026-11-02',
    validTo: '2027-03-12',
    ...overrides,
  };
}

function existing(
  sessionId: string,
  overrides: Partial<ExistingConflictCheckSession> = {},
): ExistingConflictCheckSession {
  return {
    ...candidate({
      sectionCode: 'SE302-B',
      teacherId: 'teacher-2',
      cohortId: 'cohort-2',
      studentIds: ['student-2'],
      roomId: 'room-2',
      roomCode: 'B202',
    }),
    sessionId,
    ...overrides,
  };
}

describe('checkSessionConflicts', () => {
  it('SCH-05 reports a room clash with the existing section, time and room', () => {
    const result = checkSessionConflicts(candidate(), [
      existing('session-room', { startMin: 555, endMin: 615, roomId: 'room-1' }),
    ]);

    expect(result.conflicts).toEqual([
      {
        type: 'ROOM',
        withSessionId: 'session-room',
        section: 'SE302-B',
        day: 1,
        start: '09:15',
        end: '10:15',
        room: 'B202',
      },
    ]);
  });

  it('SCH-05 reports teacher and same-cohort clashes', () => {
    const result = checkSessionConflicts(candidate(), [
      existing('session-teacher', { teacherId: 'teacher-1' }),
      existing('session-cohort', { cohortId: 'cohort-1' }),
    ]);

    expect(result.conflicts.map(({ type }) => type)).toEqual(['TEACHER', 'COHORT']);
  });

  it('SCH-05 reports shared enrolled students and their count without returning identities', () => {
    const result = checkSessionConflicts(
      candidate({ cohortId: null, studentIds: ['student-1', 'student-2', 'student-2'] }),
      [existing('session-students', { cohortId: null, studentIds: ['student-2', 'student-1'] })],
    );

    expect(result.conflicts).toEqual([
      {
        type: 'STUDENT',
        withSessionId: 'session-students',
        section: 'SE302-B',
        day: 1,
        start: '09:00',
        end: '10:00',
        room: 'B202',
        studentCount: 2,
      },
    ]);
  });

  it('SCH-05 reports a same-cohort clash once instead of duplicating it as a student clash', () => {
    const result = checkSessionConflicts(candidate(), [
      existing('session-cohort', {
        cohortId: 'cohort-1',
        studentIds: ['student-1'],
      }),
    ]);

    expect(result.conflicts.map(({ type }) => type)).toEqual(['COHORT']);
  });

  it('SCH-05 treats adjacent class times as non-overlapping', () => {
    const result = checkSessionConflicts(candidate(), [
      existing('session-adjacent', {
        startMin: 600,
        endMin: 660,
        roomId: 'room-1',
        teacherId: 'teacher-1',
        cohortId: 'cohort-1',
        studentIds: ['student-1'],
      }),
    ]);

    expect(result.conflicts).toEqual([]);
  });

  it('SCH-05 ignores sessions on another day or outside the candidate date range', () => {
    const result = checkSessionConflicts(candidate(), [
      existing('session-other-day', { dayOfWeek: 2, roomId: 'room-1' }),
      existing('session-other-dates', {
        validFrom: '2026-03-01',
        validTo: '2026-06-30',
        roomId: 'room-1',
      }),
    ]);

    expect(result.conflicts).toEqual([]);
  });

  it('SCH-06 returns a capacity warning when enrollment exceeds room capacity but does not block saving', () => {
    const result = checkSessionConflicts(candidate({ roomCapacity: 19, enrolledCount: 20 }), []);

    expect(result.conflicts).toEqual([]);
    expect(result.capacityWarning).toEqual({
      section: 'SE301-A',
      room: 'B201',
      roomCapacity: 19,
      enrolledCount: 20,
    });
  });

  it('SCH-06 does not warn when enrollment equals room capacity', () => {
    const result = checkSessionConflicts(candidate({ roomCapacity: 20, enrolledCount: 20 }), []);

    expect(result.capacityWarning).toBeNull();
  });

  it('NFR-08 checks one thousand sessions in under 300 milliseconds', () => {
    const sessions = Array.from({ length: 1_000 }, (_, index) =>
      existing(`session-${index}`, {
        sectionCode: `SE${index}-A`,
        teacherId: `existing-teacher-${index}`,
        cohortId: null,
        studentIds: [`student-${index}`],
        roomId: `existing-room-${index}`,
      }),
    );
    const start = performance.now();

    const result = checkSessionConflicts(
      candidate({ cohortId: null, studentIds: ['candidate-student'] }),
      sessions,
    );

    expect(result.conflicts).toEqual([]);
    expect(performance.now() - start).toBeLessThan(300);
  });
});
