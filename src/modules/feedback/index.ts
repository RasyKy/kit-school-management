// PUBLIC SURFACE of the feedback module: the only file other modules may import.
// Signatures are fixed (docs/TASKS.md "Integration points"). Changing one needs approval from every caller.
// Day-0 stubs return fixture data and never touch the database.
import type { components } from '@/lib/api/schema';

export type FeedbackFormSummary = components['schemas']['FeedbackFormSummary'];

/** Per own section: responses, enrolled, and whether results may be shown yet (responseCount >= minResponsesToShow). */
export type TeacherFeedbackStatus = FeedbackFormSummary & { resultsVisible: boolean };

const STUB_SECTION = {
  id: 'stub-section-1',
  code: 'SE301-A',
  courseTitle: 'Software Architecture',
};

// STUB: owner C replaces body in ticket C-05; signature is fixed
// Open forms the student is enrolled for and has not submitted yet.
export async function getPendingForms(userId: string): Promise<FeedbackFormSummary[]> {
  void userId;
  return [
    {
      id: 'stub-form-1',
      title: 'SE301-A class feedback',
      section: STUB_SECTION,
      opensAt: '2026-12-01T00:00:00.000Z',
      closesAt: '2027-01-31T00:00:00.000Z',
      status: 'open',
    },
  ];
}

// STUB: owner C replaces body in ticket C-05; signature is fixed
export async function getTeacherFeedbackStatus(
  teacherId: string,
): Promise<TeacherFeedbackStatus[]> {
  void teacherId;
  return [
    {
      id: 'stub-form-1',
      title: 'SE301-A class feedback',
      section: STUB_SECTION,
      opensAt: '2026-12-01T00:00:00.000Z',
      closesAt: '2027-01-31T00:00:00.000Z',
      status: 'open',
      responseCount: 7,
      enrolledCount: 30,
      minResponsesToShow: 5,
      resultsVisible: true,
    },
  ];
}

// STUB: owner C replaces body in ticket C-05; signature is fixed
export async function countOpenForms(termId: string): Promise<number> {
  void termId;
  return 2;
}
