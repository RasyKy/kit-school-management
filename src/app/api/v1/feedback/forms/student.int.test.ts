/* eslint-disable @typescript-eslint/no-explicit-any -- tests read loosely typed JSON bodies */
import { beforeEach, describe, expect, it } from 'vitest';
import { GET as getForm } from '@/app/api/v1/feedback/forms/[id]/route';
import { POST as submit } from '@/app/api/v1/feedback/forms/[id]/responses/route';
import { GET as getPending } from '@/app/api/v1/feedback/forms/pending/route';
import type { FeedbackForm, Section } from '@/generated/prisma/client';
import { db } from '@/lib/db';
import { createUserWithPassword, signInCookie } from '../../../../../../tests/auth-helpers';
import {
  createEnrollment,
  createFeedbackForm,
  createSection,
  resetDb,
} from '../../../../../../tests/factories';

// C-04: the student side of feedback. GET /pending, GET /{id}, POST /{id}/responses.

const ORIGIN = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
const DAY = 24 * 60 * 60 * 1000;
const at = (days: number) => new Date(Date.now() + days * DAY);

type Json = Record<string, any>;
type Reply = { status: number; body: Json };
type Person = { id: string; cookie: string };

let student: Person; // enrolled in `section`
let section: Section;
let form: FeedbackForm; // open, in `section`

async function person(role: 'ADMIN' | 'TEACHER' | 'STUDENT'): Promise<Person> {
  const { user } = await createUserWithPassword({ role });
  return { id: user.id, cookie: await signInCookie(user.email) };
}

function request(method: string, path: string, as: string, body?: unknown) {
  return new Request(`${ORIGIN}/api/v1/feedback/forms${path}`, {
    method,
    headers: { ...(as ? { cookie: as } : {}), 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function reply(res: Response): Promise<Reply> {
  return { status: res.status, body: (await res.json()) as Json };
}

const pending = (as = student.cookie) =>
  getPending(request('GET', '/pending', as), undefined).then(reply);

const read = (id: string, as = student.cookie) =>
  getForm(request('GET', `/${id}`, as), { params: Promise.resolve({ id }) }).then(reply);

const send = (id: string, body: unknown, as = student.cookie) =>
  submit(request('POST', `/${id}/responses`, as, body), { params: Promise.resolve({ id }) }).then(
    reply,
  );

/** A full, valid answer set for a form made by the factory (one rating, one optional text). */
async function answersFor(formId: string) {
  const questions = await db.feedbackQuestion.findMany({
    where: { formId },
    orderBy: { order: 'asc' },
  });
  return questions.map((q) =>
    q.type === 'RATING_1_5'
      ? { questionId: q.id, ratingValue: 4 }
      : { questionId: q.id, textValue: 'More examples, please.' },
  );
}

beforeEach(async () => {
  await resetDb();
  student = await person('STUDENT');
  section = await createSection();
  await createEnrollment({ sectionId: section.id, studentId: student.id });
  form = await createFeedbackForm({ sectionId: section.id });
});

describe('access control', () => {
  it('FBK-03 every student endpoint returns 401 without a session', async () => {
    expect((await pending('')).status).toBe(401);
    expect((await read(form.id, '')).status).toBe(401);
    expect((await send(form.id, { answers: await answersFor(form.id) }, '')).status).toBe(401);
  });

  it('FBK-06 teachers and admins get 403 on the pending list and on submit (no feedback.submit)', async () => {
    const answers = await answersFor(form.id);
    for (const role of ['TEACHER', 'ADMIN'] as const) {
      const { cookie } = await person(role);
      expect((await pending(cookie)).status, `${role} pending`).toBe(403);
      expect((await send(form.id, { answers }, cookie)).status, `${role} submit`).toBe(403);
    }
    expect(await db.feedbackResponse.count()).toBe(0);
  });
});

describe('GET /feedback/forms/pending', () => {
  it('FBK-03 lists only open forms of my enrolled sections that I have not submitted', async () => {
    const other = await createSection();
    await createFeedbackForm({ sectionId: other.id }); // not enrolled
    const later = await createSection();
    await createEnrollment({ sectionId: later.id, studentId: student.id });
    await createFeedbackForm({ sectionId: later.id, opensAt: at(1), closesAt: at(8) }); // scheduled
    const past = await createSection();
    await createEnrollment({ sectionId: past.id, studentId: student.id });
    await createFeedbackForm({ sectionId: past.id, opensAt: at(-8), closesAt: at(-1) }); // closed
    const done = await createSection();
    await createEnrollment({ sectionId: done.id, studentId: student.id });
    const doneForm = await createFeedbackForm({ sectionId: done.id });
    expect((await send(doneForm.id, { answers: await answersFor(doneForm.id) })).status).toBe(201);

    const res = await pending();
    expect(res.status).toBe(200);
    expect(res.body.data.map((f: Json) => f.id)).toEqual([form.id]);
    expect(res.body.data[0]).toMatchObject({ status: 'open', section: { id: section.id } });
  });

  it('FBK-03 lists the form that closes soonest first', async () => {
    const soon = await createSection();
    await createEnrollment({ sectionId: soon.id, studentId: student.id });
    const soonForm = await createFeedbackForm({ sectionId: soon.id, closesAt: at(2) });
    const res = await pending();
    expect(res.body.data.map((f: Json) => f.id)).toEqual([soonForm.id, form.id]);
  });

  it('FBK-03 a classmate submitting does not hide the form from me', async () => {
    const classmate = await person('STUDENT');
    await createEnrollment({ sectionId: section.id, studentId: classmate.id });
    const answers = await answersFor(form.id);
    expect((await send(form.id, { answers }, classmate.cookie)).status).toBe(201);
    expect((await pending()).body.data.map((f: Json) => f.id)).toEqual([form.id]);
  });

  it('NFR-02 the pending list shows students no response or enrolment counts', async () => {
    const [summary] = (await pending()).body.data;
    expect(summary).not.toHaveProperty('responseCount');
    expect(summary).not.toHaveProperty('enrolledCount');
  });
});

describe('GET /feedback/forms/{id}', () => {
  it('FBK-06 an enrolled student gets the questions in order, alreadySubmitted and no counts', async () => {
    const res = await read(form.id);
    expect(res.status).toBe(200);
    expect(res.body.data.questions.map((q: Json) => [q.order, q.type])).toEqual([
      [1, 'RATING_1_5'],
      [2, 'TEXT'],
    ]);
    expect(res.body.data.alreadySubmitted).toBe(false);
    expect(res.body.data).not.toHaveProperty('responseCount');
    expect(res.body.data).not.toHaveProperty('enrolledCount');

    await send(form.id, { answers: await answersFor(form.id) });
    expect((await read(form.id)).body.data.alreadySubmitted).toBe(true);
  });

  it('FBK-06 a student not enrolled in the section gets 403', async () => {
    const outsider = await person('STUDENT');
    expect((await read(form.id, outsider.cookie)).status).toBe(403);
  });

  it('FBK-06 a teacher sees forms of own sections only, with counts', async () => {
    const teacher = await person('TEACHER');
    const own = await createSection({ teacherId: teacher.id });
    const ownForm = await createFeedbackForm({ sectionId: own.id });

    const res = await read(ownForm.id, teacher.cookie);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ responseCount: 0, enrolledCount: 0 });
    expect(res.body.data).not.toHaveProperty('alreadySubmitted');
    expect((await read(form.id, teacher.cookie)).status).toBe(403);
  });

  it('FBK-06 an admin can read any form', async () => {
    const admin = await person('ADMIN');
    const res = await read(form.id, admin.cookie);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: form.id, responseCount: 0, enrolledCount: 1 });
  });

  it('FBK-06 an unknown form returns 404', async () => {
    expect((await read('no-such-form')).status).toBe(404);
  });
});

describe('POST /feedback/forms/{id}/responses', () => {
  it('FBK-04 an enrolled student submits once: 201 then 409', async () => {
    const answers = await answersFor(form.id);
    expect(await send(form.id, { answers })).toEqual({ status: 201, body: { data: { ok: true } } });
    expect(await send(form.id, { answers })).toMatchObject({
      status: 409,
      body: { error: { code: 'CONFLICT', message: 'Already submitted' } },
    });
    expect(await db.feedbackResponse.count()).toBe(1);
    expect(await db.feedbackSubmission.count()).toBe(1);
  });

  it('FBK-06 a student not enrolled in the section gets 403 and nothing is saved', async () => {
    const outsider = await person('STUDENT');
    const res = await send(form.id, { answers: await answersFor(form.id) }, outsider.cookie);
    expect(res.status).toBe(403);
    expect(await db.feedbackResponse.count()).toBe(0);
  });

  it('FBK-06 submitting before the form opens or after it closes gets 403', async () => {
    const early = await createFeedbackForm({
      sectionId: section.id,
      opensAt: at(1),
      closesAt: at(8),
    });
    const late = await createFeedbackForm({
      sectionId: section.id,
      opensAt: at(-9),
      closesAt: at(-2),
    });
    for (const f of [early, late]) {
      expect((await send(f.id, { answers: await answersFor(f.id) })).status).toBe(403);
    }
    expect(await db.feedbackResponse.count()).toBe(0);
  });

  it('FBK-04 a missing required answer or an unknown field gives 400', async () => {
    const answers = await answersFor(form.id);
    const textOnly = answers.filter((a) => 'textValue' in a);
    const missing = await send(form.id, { answers: textOnly });
    expect(missing.status).toBe(400);
    expect(missing.body.error.details.fieldErrors[answers[0]?.questionId ?? '']).toBeDefined();

    expect((await send(form.id, { answers, studentId: student.id })).status).toBe(400);
    expect(await db.feedbackResponse.count()).toBe(0);
  });

  it('FBK-04 an unknown form returns 404', async () => {
    const res = await send('no-such-form', { answers: [{ questionId: 'q', ratingValue: 3 }] });
    expect(res.status).toBe(404);
  });

  it('NFR-02 the submit reply contains nothing but ok', async () => {
    const res = await send(form.id, { answers: await answersFor(form.id) });
    expect(res.body).toEqual({ data: { ok: true } });
  });
});
