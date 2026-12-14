import { beforeEach, describe, expect, it } from 'vitest';
import type { FeedbackForm, User } from '@/generated/prisma/client';
import { db } from '@/lib/db';
import {
  createEnrollment,
  createFeedbackForm,
  createUser,
  resetDb,
} from '../../../tests/factories';
import { submitFeedback } from './service';

let student: User;
let form: FeedbackForm;
let ratingId: string;
let textId: string;

beforeEach(async () => {
  await resetDb();
  student = await createUser({ role: 'STUDENT' });
  form = await createFeedbackForm();
  await createEnrollment({ sectionId: form.sectionId, studentId: student.id });
  const questions = await db.feedbackQuestion.findMany({
    where: { formId: form.id },
    orderBy: { order: 'asc' },
  });
  ratingId = questions.find((q) => q.type === 'RATING_1_5')!.id;
  textId = questions.find((q) => q.type === 'TEXT')!.id;
});

const answers = () => [
  { questionId: ratingId, ratingValue: 4 },
  { questionId: textId, textValue: 'More worked examples please.' },
];

async function counts() {
  return {
    submissions: await db.feedbackSubmission.count(),
    responses: await db.feedbackResponse.count(),
    answers: await db.feedbackAnswer.count(),
  };
}

describe('submitFeedback', () => {
  it('FBK-04 writes one receipt and one anonymous response with its answers', async () => {
    await expect(
      submitFeedback({ formId: form.id, studentId: student.id, answers: answers() }),
    ).resolves.toEqual({ ok: true });

    expect(await counts()).toEqual({ submissions: 1, responses: 1, answers: 2 });
    const receipt = await db.feedbackSubmission.findFirstOrThrow();
    expect(receipt).toMatchObject({ formId: form.id, studentId: student.id });
    const response = await db.feedbackResponse.findFirstOrThrow({ include: { answers: true } });
    expect(response.formId).toBe(form.id);
    expect(response.answers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ questionId: ratingId, ratingValue: 4, textValue: null }),
        expect.objectContaining({ questionId: textId, textValue: 'More worked examples please.' }),
      ]),
    );
  });

  it('FBK-04 a second submit returns 409 "Already submitted" and writes nothing', async () => {
    await submitFeedback({ formId: form.id, studentId: student.id, answers: answers() });
    await expect(
      submitFeedback({ formId: form.id, studentId: student.id, answers: answers() }),
    ).rejects.toMatchObject({ status: 409, message: 'Already submitted' });
    expect(await counts()).toEqual({ submissions: 1, responses: 1, answers: 2 });
  });

  it('FBK-04 two submits at the same moment store only one response', async () => {
    const results = await Promise.allSettled([
      submitFeedback({ formId: form.id, studentId: student.id, answers: answers() }),
      submitFeedback({ formId: form.id, studentId: student.id, answers: answers() }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({
      reason: { status: 409 },
    });
    expect(await counts()).toEqual({ submissions: 1, responses: 1, answers: 2 });
  });

  it('FBK-04 a missing required answer returns 400 and writes nothing', async () => {
    await expect(
      submitFeedback({
        formId: form.id,
        studentId: student.id,
        answers: [{ questionId: textId, textValue: 'Only text.' }],
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(await counts()).toEqual({ submissions: 0, responses: 0, answers: 0 });
  });

  it("FBK-04 an answer to another form's question returns 400 and writes nothing", async () => {
    const other = await createFeedbackForm();
    const foreign = await db.feedbackQuestion.findFirstOrThrow({ where: { formId: other.id } });
    await expect(
      submitFeedback({
        formId: form.id,
        studentId: student.id,
        answers: [...answers(), { questionId: foreign.id, ratingValue: 3 }],
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(await counts()).toEqual({ submissions: 0, responses: 0, answers: 0 });
  });

  it('FBK-04 a database failure after the receipt rolls the receipt back too', async () => {
    // 2001 characters passes no check in the service but breaks the VARCHAR(2000) column,
    // so the response insert fails inside the transaction after the receipt was written.
    await expect(
      submitFeedback({
        formId: form.id,
        studentId: student.id,
        answers: [
          { questionId: ratingId, ratingValue: 4 },
          { questionId: textId, textValue: 'x'.repeat(2001) },
        ],
      }),
    ).rejects.toBeDefined();
    expect(await counts()).toEqual({ submissions: 0, responses: 0, answers: 0 });
  });

  it('FBK-06 a student not enrolled in the section gets 403', async () => {
    const outsider = await createUser({ role: 'STUDENT' });
    await expect(
      submitFeedback({ formId: form.id, studentId: outsider.id, answers: answers() }),
    ).rejects.toMatchObject({ status: 403 });
    expect(await counts()).toEqual({ submissions: 0, responses: 0, answers: 0 });
  });

  it('FBK-06 submitting before opensAt or at closesAt gets 403', async () => {
    await expect(
      submitFeedback({
        formId: form.id,
        studentId: student.id,
        answers: answers(),
        now: new Date(form.opensAt.getTime() - 1),
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      submitFeedback({
        formId: form.id,
        studentId: student.id,
        answers: answers(),
        now: form.closesAt,
      }),
    ).rejects.toMatchObject({ status: 403 });
    expect(await counts()).toEqual({ submissions: 0, responses: 0, answers: 0 });
  });

  it('FBK-04 an unknown form returns 404', async () => {
    await expect(
      submitFeedback({ formId: 'no-such-form', studentId: student.id, answers: answers() }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('NFR-02 the stored response holds nothing that points to the student or the receipt', async () => {
    const now = new Date('2026-12-14T20:30:00Z'); // 03:30 next day in Phnom Penh
    const openForm = await createFeedbackForm({
      sectionId: form.sectionId,
      opensAt: new Date('2026-12-01T00:00:00Z'),
      closesAt: new Date('2027-01-31T00:00:00Z'),
    });
    const q = await db.feedbackQuestion.findMany({
      where: { formId: openForm.id },
      orderBy: { order: 'asc' },
    });
    await submitFeedback({
      formId: openForm.id,
      studentId: student.id,
      answers: [{ questionId: q[0]!.id, ratingValue: 5 }],
      now,
    });

    const receipt = await db.feedbackSubmission.findFirstOrThrow();
    const response = await db.feedbackResponse.findFirstOrThrow({ include: { answers: true } });
    const stored = JSON.stringify(response);
    for (const value of [student.id, student.email, student.studentCode!, receipt.id]) {
      expect(stored).not.toContain(value);
    }
    expect(response.id).not.toBe(receipt.id);
    // Date only, in Phnom Penh: no time of day survives.
    expect(response.submittedDate.toISOString()).toBe('2026-12-15T00:00:00.000Z');
    expect(receipt.submittedDate.toISOString()).toBe('2026-12-15T00:00:00.000Z');
  });
});
