import { beforeEach, describe, expect, it } from 'vitest';
import type { Section, Term } from '@/generated/prisma/client';
import { db } from '@/lib/db';
import { countOpenForms, getPendingForms, getTeacherFeedbackStatus } from '@/modules/feedback';
import {
  createEnrollment,
  createFeedbackForm,
  createSection,
  createTerm,
  createUser,
  resetDb,
} from '../../../tests/factories';
import { submitFeedback } from './service';

// C-05: the public functions D's dashboard calls (PRT-04). Tested through index.ts, as D uses them.

const DAY = 24 * 60 * 60 * 1000;
const at = (days: number) => new Date(Date.now() + days * DAY);

let term: Term; // the current term
let teacherId: string;
let section: Section; // taught by teacherId, in the current term

/** Adds `count` enrolled students and `responses` anonymous responses to a form. */
async function fill(formId: string, sectionId: string, count: number, responses: number) {
  for (let i = 0; i < count; i++) {
    const student = await createUser();
    await createEnrollment({ sectionId, studentId: student.id });
  }
  const submittedDate = new Date(new Date().toISOString().slice(0, 10));
  for (let i = 0; i < responses; i++) {
    await db.feedbackResponse.create({ data: { formId, submittedDate } });
  }
}

beforeEach(async () => {
  await resetDb();
  term = await createTerm({ isCurrent: true });
  teacherId = (await createUser({ role: 'TEACHER' })).id;
  section = await createSection({ termId: term.id, teacherId });
});

describe('getPendingForms', () => {
  it('PRT-04 gives the student the open forms they still have to answer, without counts', async () => {
    const student = await createUser();
    await createEnrollment({ sectionId: section.id, studentId: student.id });
    const open = await createFeedbackForm({ sectionId: section.id });
    await createFeedbackForm({ sectionId: section.id, opensAt: at(8), closesAt: at(15) }); // scheduled
    await createFeedbackForm(); // another section

    const pending = await getPendingForms(student.id);
    expect(pending.map((f) => f.id)).toEqual([open.id]);
    expect(pending[0]).not.toHaveProperty('responseCount');

    const [question] = await db.feedbackQuestion.findMany({
      where: { formId: open.id, type: 'RATING_1_5' },
    });
    await submitFeedback({
      formId: open.id,
      studentId: student.id,
      answers: [{ questionId: question!.id, ratingValue: 4 }],
    });
    expect(await getPendingForms(student.id)).toEqual([]);
  });
});

describe('getTeacherFeedbackStatus', () => {
  it('PRT-04 lists only the teacher’s own sections in the current term, with real counts', async () => {
    const form = await createFeedbackForm({ sectionId: section.id });
    await fill(form.id, section.id, 6, 2);
    await createFeedbackForm({ sectionId: (await createSection({ termId: term.id })).id }); // another teacher, same term
    const oldTerm = await createTerm();
    const oldSection = await createSection({ termId: oldTerm.id, teacherId });
    await createFeedbackForm({ sectionId: oldSection.id, opensAt: at(-90), closesAt: at(-60) });

    const status = await getTeacherFeedbackStatus(teacherId);
    expect(status).toHaveLength(1);
    expect(status[0]).toMatchObject({
      id: form.id,
      section: { id: section.id },
      status: 'open',
      responseCount: 2,
      enrolledCount: 6,
      minResponsesToShow: 5,
      resultsVisible: false,
    });
  });

  it('PRT-04 results become visible exactly at the threshold (4 of 5 hidden, 5 of 5 shown)', async () => {
    const form = await createFeedbackForm({ sectionId: section.id, minResponsesToShow: 5 });
    await fill(form.id, section.id, 10, 4);
    expect((await getTeacherFeedbackStatus(teacherId))[0]?.resultsVisible).toBe(false);
    await fill(form.id, section.id, 0, 1);
    expect((await getTeacherFeedbackStatus(teacherId))[0]?.resultsVisible).toBe(true);
  });

  it('PRT-04 shows scheduled, open and closed forms, newest window first', async () => {
    const closed = await createFeedbackForm({
      sectionId: section.id,
      opensAt: at(-20),
      closesAt: at(-10),
    });
    const open = await createFeedbackForm({
      sectionId: section.id,
      opensAt: at(-2),
      closesAt: at(5),
    });
    const later = await createFeedbackForm({
      sectionId: section.id,
      opensAt: at(10),
      closesAt: at(20),
    });
    const status = await getTeacherFeedbackStatus(teacherId);
    expect(status.map((f) => [f.id, f.status])).toEqual([
      [later.id, 'scheduled'],
      [open.id, 'open'],
      [closed.id, 'closed'],
    ]);
  });

  it('NFR-02 the teacher status holds counts only, nothing about who answered', async () => {
    const student = await createUser({ name: 'Sentinel Student' });
    await createEnrollment({ sectionId: section.id, studentId: student.id });
    const form = await createFeedbackForm({ sectionId: section.id });
    const [question] = await db.feedbackQuestion.findMany({
      where: { formId: form.id, type: 'RATING_1_5' },
    });
    await submitFeedback({
      formId: form.id,
      studentId: student.id,
      answers: [{ questionId: question!.id, ratingValue: 5 }],
    });
    const text = JSON.stringify(await getTeacherFeedbackStatus(teacherId));
    expect(text).toContain('"responseCount":1');
    for (const secret of [student.id, student.email, 'Sentinel Student']) {
      expect(text).not.toContain(secret);
    }
  });
});

describe('countOpenForms', () => {
  it('PRT-04 counts only the forms of that term that are open right now', async () => {
    const other = await createSection({ termId: term.id });
    await createFeedbackForm({ sectionId: section.id }); // open
    await createFeedbackForm({ sectionId: other.id }); // open
    await createFeedbackForm({ sectionId: section.id, opensAt: at(8), closesAt: at(15) }); // scheduled
    await createFeedbackForm({ sectionId: other.id, opensAt: at(-20), closesAt: at(-10) }); // closed
    await createFeedbackForm(); // open, but another term

    expect(await countOpenForms(term.id)).toBe(2);
    expect(await countOpenForms('no-such-term')).toBe(0);
  });
});
