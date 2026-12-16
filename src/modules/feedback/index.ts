// PUBLIC SURFACE of the feedback module: the only file other modules may import.
// Signatures are fixed (docs/TASKS.md "Integration points"). Changing one needs approval from every caller.
// The bodies live in service.ts (C-05); nothing here returns who answered a form.
import type { components } from '@/lib/api/schema';
import { countOpenFormsInTerm, listPendingForms, listTeacherFeedbackStatus } from './service';

export type FeedbackFormSummary = components['schemas']['FeedbackFormSummary'];

/** Per own section: responses, enrolled, and whether results may be shown yet (responseCount >= minResponsesToShow). */
export type TeacherFeedbackStatus = FeedbackFormSummary & { resultsVisible: boolean };

// Open forms the student is enrolled for and has not submitted yet, closing soonest first.
export async function getPendingForms(userId: string): Promise<FeedbackFormSummary[]> {
  return listPendingForms(userId);
}

// The teacher's forms in the current term, with response and enrolment counts.
export async function getTeacherFeedbackStatus(
  teacherId: string,
): Promise<TeacherFeedbackStatus[]> {
  return listTeacherFeedbackStatus(teacherId);
}

// Number of forms of this term that are open right now.
export async function countOpenForms(termId: string): Promise<number> {
  return countOpenFormsInTerm(termId);
}
