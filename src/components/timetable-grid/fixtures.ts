import type { TimetableEntry } from './grid-layout';

// Dummy classes for the demo page and for tests (D-02). Not seed data: nothing here is stored.
const room = (code: string) => ({ id: `room-${code}`, code });
const teacher = (name: string) => ({ id: `teacher-${name}`, name });

function entry(
  id: string,
  day: number,
  start: string,
  end: string,
  code: string,
  title: string,
  roomCode: string,
  teacherName: string,
): TimetableEntry {
  return {
    sessionId: id,
    day,
    start,
    end,
    course: { code, title },
    section: { id: `section-${code}`, code: `${code}-A`, courseTitle: title },
    room: room(roomCode),
    teacher: teacher(teacherName),
  };
}

export const FIXTURE_ENTRIES: TimetableEntry[] = [
  entry('f1', 1, '08:00', '09:30', 'SE301', 'Software Architecture', 'B201', 'Dara Sok'),
  entry('f2', 1, '10:00', '11:00', 'SE305', 'Databases', 'B104', 'Vanna Chea'),
  entry('f3', 2, '08:00', '10:00', 'TM110', 'Tourism Marketing', 'A101', 'Sreyleak Heng'),
  entry('f4', 2, '13:00', '14:30', 'SE301', 'Software Architecture', 'B201', 'Dara Sok'),
  entry('f5', 3, '09:00', '12:00', 'SE320', 'Project Studio', 'LAB1', 'Rithy Pov'),
  // Two classes at the same time: shown side by side.
  entry('f6', 3, '09:30', '10:30', 'SE305', 'Databases', 'B104', 'Vanna Chea'),
  entry('f7', 4, '14:00', '15:15', 'TM110', 'Tourism Marketing', 'A101', 'Sreyleak Heng'),
  entry('f8', 5, '07:00', '08:00', 'SE330', 'Cloud Basics', 'B203', 'Rithy Pov'),
  entry('f9', 5, '18:30', '21:00', 'SE340', 'Evening Seminar', 'B201', 'Dara Sok'),
  entry('f10', 6, '09:00', '11:00', 'SE320', 'Project Studio', 'LAB1', 'Rithy Pov'),
];
