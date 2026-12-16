// Business logic and row-level checks for the feedback module (owner C).
// Takes plain inputs, returns plain data. Route handlers stay thin and call into here.
//
// ANONYMITY (docs/auth.md section 5): nothing in this file may log, return or store anything that
// links a FeedbackResponse to a student. No console.log of answers, not even while debugging.
import { Prisma } from '@/generated/prisma/client';
import { ApiError } from '@/lib/api/errors';
import type { components } from '@/lib/api/schema';
import { audit } from '@/lib/audit';
import { db } from '@/lib/db';
import { can, type AppSession } from '@/lib/rbac';
import { getCurrentTerm } from '@/modules/schedule';
import { DEFAULT_TEMPLATE_NAME, DEFAULT_TEMPLATE_QUESTIONS } from './default-template';
import { formStatus } from './form-rules';
import { messages } from './messages';
import type { AnswerInput, ListFormsQuery, OpenFormsInput, UpdateFormInput } from './schemas';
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

// ---------------------------------------------------------------------------------------------
// Forms administration (C-02, FBK-02)
// ---------------------------------------------------------------------------------------------

type FormSummaryDto = components['schemas']['FeedbackFormSummary'];
type FormDto = components['schemas']['FeedbackForm'];
type Tx = Prisma.TransactionClient;

const f = messages.forms;

// Counts only: never select submissions or responses themselves here.
const formSelect = {
  id: true,
  title: true,
  opensAt: true,
  closesAt: true,
  minResponsesToShow: true,
  section: {
    select: {
      id: true,
      label: true,
      course: { select: { code: true, title: true } },
      _count: { select: { enrollments: true } },
    },
  },
  _count: { select: { responses: true } },
} satisfies Prisma.FeedbackFormSelect;

type FormRow = Prisma.FeedbackFormGetPayload<{ select: typeof formSelect }>;

function toFormSummary(form: FormRow, now: Date): FormSummaryDto {
  return {
    id: form.id,
    title: form.title,
    section: {
      id: form.section.id,
      code: `${form.section.course.code}-${form.section.label}`,
      courseTitle: form.section.course.title,
    },
    opensAt: form.opensAt.toISOString(),
    closesAt: form.closesAt.toISOString(),
    status: formStatus(form, now),
    responseCount: form._count.responses,
    enrolledCount: form.section._count.enrollments,
    minResponsesToShow: form.minResponsesToShow,
  };
}

/** An error the form can show under one field: same `details` shape as a Zod validation error. */
function fieldFailure(field: string, message: string): ApiError {
  return new ApiError('VALIDATION', message, {
    fieldErrors: { [field]: [message] },
    formErrors: [],
  });
}

/**
 * Makes everyone who opens or moves forms of one term wait their turn, so two requests at the same
 * moment cannot both see "no overlapping form" and create duplicates. Returns false if the term is missing.
 */
async function lockTerm(tx: Tx, termId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT "id" FROM "Term" WHERE "id" = ${termId} FOR UPDATE`;
  return rows.length > 0;
}

/** Windows that only touch (one closes when the other opens) do not overlap. */
const overlaps = (opensAt: Date, closesAt: Date) =>
  ({
    opensAt: { lt: closesAt },
    closesAt: { gt: opensAt },
  }) satisfies Prisma.FeedbackFormWhereInput;

/** The template questions in order. Creates the standard template when the database has none yet. */
async function loadTemplateQuestions(tx: Tx) {
  // ON CONFLICT DO NOTHING: an existing template is left alone, also when two requests race.
  const { count } = await tx.feedbackTemplate.createMany({
    data: [{ name: DEFAULT_TEMPLATE_NAME }],
    skipDuplicates: true,
  });
  const template = await tx.feedbackTemplate.findUniqueOrThrow({
    where: { name: DEFAULT_TEMPLATE_NAME },
    select: { id: true },
  });
  if (count === 1) {
    await tx.feedbackTemplateQuestion.createMany({
      data: DEFAULT_TEMPLATE_QUESTIONS.map((q, i) => ({
        ...q,
        templateId: template.id,
        order: i + 1,
      })),
    });
  }
  return tx.feedbackTemplateQuestion.findMany({
    where: { templateId: template.id },
    orderBy: { order: 'asc' },
    select: { order: true, type: true, text: true, required: true },
  });
}

/**
 * POST /feedback/forms: open one form per chosen section, or for every section of the term.
 * Each form gets its own copy of the template questions. Sections that already have a form
 * overlapping the window are skipped, so running it twice is safe.
 */
export async function openForms(
  session: Pick<AppSession, 'userId'>,
  input: OpenFormsInput,
  now: Date = new Date(),
): Promise<{ created: number; skipped: number }> {
  const opensAt = new Date(input.opensAt);
  const closesAt = new Date(input.closesAt);
  if (closesAt <= now) throw fieldFailure('closesAt', f.closesInPast);

  const result = await db.$transaction(
    async (tx) => {
      if (!(await lockTerm(tx, input.termId))) throw fieldFailure('termId', f.termNotFound);

      const chosenIds = input.sectionIds === 'ALL' ? null : [...new Set(input.sectionIds)];
      const sections = await tx.section.findMany({
        where: { termId: input.termId, ...(chosenIds ? { id: { in: chosenIds } } : {}) },
        select: {
          id: true,
          feedbackForms: { where: overlaps(opensAt, closesAt), select: { id: true } },
        },
      });
      if (chosenIds && sections.length !== chosenIds.length) {
        throw fieldFailure('sectionIds', f.sectionsNotInTerm);
      }

      const toOpen = sections.filter((s) => s.feedbackForms.length === 0);
      if (toOpen.length > 0) {
        const questions = await loadTemplateQuestions(tx);
        const forms = await tx.feedbackForm.createManyAndReturn({
          data: toOpen.map((s) => ({
            sectionId: s.id,
            termId: input.termId,
            title: input.title,
            opensAt,
            closesAt,
            minResponsesToShow: input.minResponsesToShow,
            createdById: session.userId,
          })),
          select: { id: true },
        });
        await tx.feedbackQuestion.createMany({
          data: forms.flatMap((form) => questions.map((q) => ({ ...q, formId: form.id }))),
        });
      }
      return { created: toOpen.length, skipped: sections.length - toOpen.length };
    },
    { timeout: 20_000 }, // a whole term is a few hundred forms
  );

  if (result.created > 0) {
    await audit(session, 'feedback_form.open', {
      type: 'FeedbackForm',
      metadata: { termId: input.termId, ...result },
    });
  }
  return result;
}

/** GET /feedback/forms: forms of one term (default: the current term), by section, newest first. */
export async function listForms(
  query: ListFormsQuery,
  now: Date = new Date(),
): Promise<FormSummaryDto[]> {
  const termId = query.termId ?? (await getCurrentTerm())?.id;
  if (!termId) return [];

  const byStatus = {
    scheduled: { opensAt: { gt: now } },
    open: { opensAt: { lte: now }, closesAt: { gt: now } },
    closed: { closesAt: { lte: now } },
  } satisfies Record<string, Prisma.FeedbackFormWhereInput>;

  const forms = await db.feedbackForm.findMany({
    where: {
      termId,
      ...(query.sectionId ? { sectionId: query.sectionId } : {}),
      ...(query.status ? byStatus[query.status] : {}),
    },
    orderBy: [
      { section: { course: { code: 'asc' } } },
      { section: { label: 'asc' } },
      { opensAt: 'desc' },
    ],
    select: formSelect,
  });
  return forms.map((form) => toFormSummary(form, now));
}

/** PATCH /feedback/forms/{id}: change the title or window. Setting closesAt to the past closes it early. */
export async function updateForm(
  session: Pick<AppSession, 'userId'>,
  id: string,
  input: UpdateFormInput,
  now: Date = new Date(),
): Promise<FormDto> {
  const updated = await db.$transaction(async (tx) => {
    const found = await tx.feedbackForm.findUnique({ where: { id }, select: { termId: true } });
    if (!found) throw new ApiError('NOT_FOUND', t.formNotFound);

    if (input.opensAt !== undefined || input.closesAt !== undefined) {
      // Read the saved window only after the lock, so it cannot change under us.
      await lockTerm(tx, found.termId);
      const form = await tx.feedbackForm.findUniqueOrThrow({
        where: { id },
        select: { sectionId: true, opensAt: true, closesAt: true },
      });
      const opensAt = input.opensAt ? new Date(input.opensAt) : form.opensAt;
      const closesAt = input.closesAt ? new Date(input.closesAt) : form.closesAt;
      if (closesAt <= opensAt) throw fieldFailure('closesAt', f.closesBeforeOpens);
      const clash = await tx.feedbackForm.findFirst({
        where: { sectionId: form.sectionId, id: { not: id }, ...overlaps(opensAt, closesAt) },
        select: { id: true },
      });
      if (clash) {
        throw new ApiError('VALIDATION', f.overlap, { fieldErrors: {}, formErrors: [f.overlap] });
      }
    }

    return tx.feedbackForm.update({
      where: { id },
      data: { title: input.title, opensAt: input.opensAt, closesAt: input.closesAt },
      select: {
        ...formSelect,
        questions: {
          orderBy: { order: 'asc' },
          select: { id: true, order: true, type: true, text: true, required: true },
        },
      },
    });
  });

  await audit(session, 'feedback_form.update', {
    type: 'FeedbackForm',
    id,
    metadata: { fields: Object.keys(input) },
  });
  return { ...toFormSummary(updated, now), questions: updated.questions };
}

export type FormOptions = {
  terms: { id: string; name: string; isCurrent: boolean }[];
  sections: { id: string; termId: string; code: string; courseTitle: string }[];
};

/** Terms (newest first) and their sections, for the choices on the admin page. */
export async function listFormOptions(): Promise<FormOptions> {
  const [terms, sections] = await Promise.all([
    db.term.findMany({
      orderBy: { startDate: 'desc' },
      select: { id: true, name: true, isCurrent: true },
    }),
    db.section.findMany({
      orderBy: [{ course: { code: 'asc' } }, { label: 'asc' }],
      select: {
        id: true,
        termId: true,
        label: true,
        course: { select: { code: true, title: true } },
      },
    }),
  ]);
  return {
    terms,
    sections: sections.map((s) => ({
      id: s.id,
      termId: s.termId,
      code: `${s.course.code}-${s.label}`,
      courseTitle: s.course.title,
    })),
  };
}

// ---------------------------------------------------------------------------------------------
// Student side (C-04, FBK-03, FBK-06)
// ---------------------------------------------------------------------------------------------

/** What a student may see of a form: no response or enrolment counts (openapi: "Omitted for students"). */
function toStudentSummary(form: FormRow, now: Date): FormSummaryDto {
  const { responseCount, enrolledCount, ...summary } = toFormSummary(form, now);
  void responseCount;
  void enrolledCount;
  return summary;
}

/**
 * FBK-03, GET /feedback/forms/pending: open forms of the student's enrolled sections that the student
 * has not submitted yet, closing soonest first. Reads only the receipt table, never the responses.
 */
export async function listPendingForms(
  studentId: string,
  now: Date = new Date(),
): Promise<FormSummaryDto[]> {
  const forms = await db.feedbackForm.findMany({
    where: {
      opensAt: { lte: now },
      closesAt: { gt: now },
      section: { enrollments: { some: { studentId } } },
      submissions: { none: { studentId } },
    },
    orderBy: [
      { closesAt: 'asc' },
      { section: { course: { code: 'asc' } } },
      { section: { label: 'asc' } },
    ],
    select: formSelect,
  });
  return forms.map((form) => toStudentSummary(form, now));
}

/**
 * FBK-04, FBK-06, GET /feedback/forms/{id}: a form with its questions.
 * Allowed for feedback.manage (any form), feedback.view_own (sections I teach) and feedback.submit
 * (sections I am enrolled in); anyone else gets 403. Students also get alreadySubmitted, and no counts.
 */
export async function getForm(
  session: Pick<AppSession, 'userId' | 'role'>,
  id: string,
  now: Date = new Date(),
): Promise<FormDto> {
  const form = await db.feedbackForm.findUnique({
    where: { id },
    select: {
      ...formSelect,
      section: { select: { ...formSelect.section.select, teacherId: true } },
      questions: {
        orderBy: { order: 'asc' },
        select: { id: true, order: true, type: true, text: true, required: true },
      },
    },
  });
  if (!form) throw new ApiError('NOT_FOUND', t.formNotFound);

  if (
    can(session.role, 'feedback.manage') ||
    (can(session.role, 'feedback.view_own') && form.section.teacherId === session.userId)
  ) {
    return { ...toFormSummary(form, now), questions: form.questions };
  }

  if (can(session.role, 'feedback.submit')) {
    const key = { sectionId: form.section.id, studentId: session.userId };
    const [enrolled, receipt] = await Promise.all([
      db.enrollment.findUnique({
        where: { sectionId_studentId: key },
        select: { sectionId: true },
      }),
      db.feedbackSubmission.findUnique({
        where: { formId_studentId: { formId: form.id, studentId: session.userId } },
        select: { formId: true },
      }),
    ]);
    if (enrolled) {
      return {
        ...toStudentSummary(form, now),
        questions: form.questions,
        alreadySubmitted: receipt !== null,
      };
    }
    throw new ApiError('FORBIDDEN', t.notEnrolled);
  }

  throw new ApiError('FORBIDDEN', t.notYourForm);
}

// ---------------------------------------------------------------------------------------------
// Dashboard (C-05, PRT-04): bodies of the public functions in index.ts
// ---------------------------------------------------------------------------------------------

/**
 * PRT-04: the teacher's forms in the current term, one row per form, newest window first.
 * Counts only, never who answered. The current term is read from the shared Term table
 * (`isCurrent`), so this works before schedule's getCurrentTerm() is real.
 */
export async function listTeacherFeedbackStatus(
  teacherId: string,
  now: Date = new Date(),
): Promise<(FormSummaryDto & { resultsVisible: boolean })[]> {
  const forms = await db.feedbackForm.findMany({
    where: { section: { teacherId }, term: { isCurrent: true } },
    orderBy: [
      { opensAt: 'desc' },
      { section: { course: { code: 'asc' } } },
      { section: { label: 'asc' } },
    ],
    select: formSelect,
  });
  return forms.map((form) => ({
    ...toFormSummary(form, now),
    resultsVisible: form._count.responses >= form.minResponsesToShow,
  }));
}

/** PRT-04: how many forms of this term are open right now (opensAt <= now < closesAt). */
export async function countOpenFormsInTerm(
  termId: string,
  now: Date = new Date(),
): Promise<number> {
  return db.feedbackForm.count({
    where: { termId, opensAt: { lte: now }, closesAt: { gt: now } },
  });
}
