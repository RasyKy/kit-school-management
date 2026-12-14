// Business logic and row-level checks for the feedback module (owner C).
// Takes plain inputs, returns plain data. Route handlers stay thin and call into here.
//
// ANONYMITY (docs/auth.md section 5): nothing in this file may log, return or store anything that
// links a FeedbackResponse to a student. No console.log of answers, not even while debugging.
import { Prisma } from '@/generated/prisma/client';
import { ApiError } from '@/lib/api/errors';
import { db } from '@/lib/db';
import { messages } from './messages';
import type { AnswerInput } from './schemas';
import { phnomPenhDate, validateAnswers } from './submit-rules';

const t = messages.submit;

/**
 * FBK-04, FBK-05, FBK-06, NFR-02: submit a feedback form anonymously.
 *
 * In ONE transaction it writes the receipt (FeedbackSubmission: who, which form, which date) and the
 * anonymous FeedbackResponse with its answers (what, which form, which date). The two rows share no id
 * and nothing else but the form and the date. Returns no id.
 *
 * Errors: 404 form missing; 403 not enrolled or outside opensAt..closesAt; 409 already submitted;
 * 400 answers do not fit the form.
 */
export async function submitFeedback(input: {
  formId: string;
  studentId: string;
  answers: AnswerInput[];
  now?: Date;
}): Promise<{ ok: true }> {
  const now = input.now ?? new Date();

  const form = await db.feedbackForm.findUnique({
    where: { id: input.formId },
    select: {
      id: true,
      sectionId: true,
      opensAt: true,
      closesAt: true,
      questions: { select: { id: true, type: true, required: true }, orderBy: { order: 'asc' } },
    },
  });
  if (!form) throw new ApiError('NOT_FOUND', t.formNotFound);

  const enrolled = await db.enrollment.findUnique({
    where: { sectionId_studentId: { sectionId: form.sectionId, studentId: input.studentId } },
    select: { sectionId: true },
  });
  if (!enrolled) throw new ApiError('FORBIDDEN', t.notEnrolled);

  if (now < form.opensAt || now >= form.closesAt) throw new ApiError('FORBIDDEN', t.notOpen);

  const existing = await db.feedbackSubmission.findUnique({
    where: { formId_studentId: { formId: form.id, studentId: input.studentId } },
    select: { formId: true },
  });
  if (existing) throw new ApiError('CONFLICT', t.alreadySubmitted);

  const rows = validateAnswers(form.questions, input.answers);
  const submittedDate = phnomPenhDate(now);

  try {
    await db.$transaction(async (tx) => {
      await tx.feedbackSubmission.create({
        data: { formId: form.id, studentId: input.studentId, submittedDate },
        select: { formId: true },
      });
      await tx.feedbackResponse.create({
        data: { formId: form.id, submittedDate, answers: { create: rows } },
        select: { formId: true },
      });
    });
  } catch (err) {
    // Two submits at the same moment: the unique (formId, studentId) on the receipt decides.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new ApiError('CONFLICT', t.alreadySubmitted);
    }
    throw err;
  }

  return { ok: true };
}
