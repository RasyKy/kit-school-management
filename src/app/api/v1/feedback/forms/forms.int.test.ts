/* eslint-disable @typescript-eslint/no-explicit-any -- tests read loosely typed JSON bodies */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PATCH } from '@/app/api/v1/feedback/forms/[id]/route';
import { GET, POST } from '@/app/api/v1/feedback/forms/route';
import type { Section, Term } from '@/generated/prisma/client';
import { db } from '@/lib/db';
import { getCurrentTerm } from '@/modules/schedule';
import { createUserWithPassword, signInCookie } from '../../../../../../tests/auth-helpers';
import {
  createEnrollment,
  createFeedbackForm,
  createSection,
  createTerm,
  createUser,
  resetDb,
} from '../../../../../../tests/factories';

// The schedule module is another owner's: only its public getCurrentTerm is replaced here.
vi.mock('@/modules/schedule', () => ({ getCurrentTerm: vi.fn() }));

const ORIGIN = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
const DAY = 24 * 60 * 60 * 1000;
const at = (days: number) => new Date(Date.now() + days * DAY).toISOString();

type Json = Record<string, any>;
type Reply = { status: number; body: Json };

let cookie: string; // the admin's
let term: Term;
let a: Section;
let b: Section;

async function call(method: string, path: string, body?: unknown, as = cookie): Promise<Reply> {
  const req = new Request(`${ORIGIN}/api/v1/feedback/forms${path}`, {
    method,
    headers: { ...(as ? { cookie: as } : {}), 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res =
    method === 'PATCH'
      ? await PATCH(req, { params: Promise.resolve({ id: path.slice(1) }) })
      : await (method === 'POST' ? POST : GET)(req, undefined);
  return { status: res.status, body: (await res.json()) as Json };
}

const open = (change: object = {}) =>
  call('POST', '', {
    termId: term.id,
    sectionIds: 'ALL',
    opensAt: at(-1),
    closesAt: at(7),
    ...change,
  });

async function cookieFor(role: 'ADMIN' | 'TEACHER' | 'STUDENT') {
  const { user } = await createUserWithPassword({ role });
  return signInCookie(user.email);
}

beforeEach(async () => {
  await resetDb();
  vi.mocked(getCurrentTerm).mockReset().mockResolvedValue(null);
  cookie = await cookieFor('ADMIN');
  term = await createTerm();
  a = await createSection({ termId: term.id });
  b = await createSection({ termId: term.id });
});

describe('access control', () => {
  it('FBK-02 every forms endpoint returns 401 without a session and 403 for students and teachers', async () => {
    const student = await cookieFor('STUDENT');
    const teacher = await cookieFor('TEACHER');
    for (const [method, path] of [
      ['GET', ''],
      ['POST', ''],
      ['PATCH', '/x'],
    ] as const) {
      const body = method === 'GET' ? undefined : { title: 'T' };
      expect((await call(method, path, body, '')).status, `${method} no session`).toBe(401);
      expect((await call(method, path, body, student)).status, `${method} student`).toBe(403);
      expect((await call(method, path, body, teacher)).status, `${method} teacher`).toBe(403);
    }
  });
});

describe('POST /feedback/forms', () => {
  it('FBK-02 opens every section of the term in one action, and no other term', async () => {
    await createSection(); // another term
    expect(await open()).toEqual({ status: 201, body: { data: { created: 2, skipped: 0 } } });
    const forms = await db.feedbackForm.findMany();
    expect(forms.map((f) => f.sectionId).sort()).toEqual([a.id, b.id].sort());
    expect(forms.every((f) => f.termId === term.id && f.minResponsesToShow === 5)).toBe(true);
  });

  it('FBK-02 opens only the chosen sections and counts a repeated id once', async () => {
    const res = await open({ sectionIds: [a.id, a.id] });
    expect(res.body.data).toEqual({ created: 1, skipped: 0 });
    expect((await db.feedbackForm.findFirstOrThrow()).sectionId).toBe(a.id);
  });

  it('FBK-02 skips sections with an overlapping form; windows that only touch are allowed', async () => {
    const closesAt = at(7);
    await open({ sectionIds: [a.id], closesAt });
    expect((await open()).body.data).toEqual({ created: 1, skipped: 1 });
    expect((await open()).body.data).toEqual({ created: 0, skipped: 2 });
    const next = await open({ sectionIds: [a.id], opensAt: closesAt, closesAt: at(14) });
    expect(next.body.data).toEqual({ created: 1, skipped: 0 });
  });

  it('FBK-02 two requests at the same moment open one form per section', async () => {
    const results = await Promise.all([open(), open()]);
    expect(results.map((r) => r.body.data.created).sort()).toEqual([0, 2]);
    expect(await db.feedbackForm.count()).toBe(2);
  });

  it('FBK-01 creates the standard template once when it is missing', async () => {
    await open();
    await open({ opensAt: at(8), closesAt: at(9) });
    expect(await db.feedbackTemplate.count()).toBe(1);
    expect(await db.feedbackTemplateQuestion.count()).toBe(8);
    expect(await db.feedbackQuestion.count()).toBe(4 * 8);
  });

  it('FBK-02 copies the stored template in order; later template edits leave the form alone', async () => {
    await db.feedbackTemplate.create({
      data: {
        name: 'Default',
        questions: {
          create: [
            { order: 2, type: 'TEXT', text: 'Second', required: false },
            { order: 1, type: 'YES_NO', text: 'First' },
          ],
        },
      },
    });
    await open({ sectionIds: [a.id] });
    await db.feedbackTemplateQuestion.updateMany({ data: { text: 'Edited' } });
    const questions = await db.feedbackQuestion.findMany({ orderBy: { order: 'asc' } });
    expect(questions).toMatchObject([
      { order: 1, type: 'YES_NO', text: 'First', required: true },
      { order: 2, type: 'TEXT', text: 'Second', required: false },
    ]);
  });

  it('FBK-02 rejects bad input with 400 on the right field and opens nothing', async () => {
    const other = await createSection();
    const cases: [object, string][] = [
      [{ termId: 'no-such-term' }, 'termId'],
      [{ sectionIds: [a.id, other.id] }, 'sectionIds'],
      [{ closesAt: at(-2) }, 'closesAt'],
      [{ opensAt: at(-3), closesAt: at(-2) }, 'closesAt'],
      [{ minResponsesToShow: 2 }, 'minResponsesToShow'],
    ];
    for (const [change, field] of cases) {
      const res = await open(change);
      expect(res.status, field).toBe(400);
      expect(Object.keys(res.body.error.details.fieldErrors)).toEqual([field]);
    }
    expect(await db.feedbackForm.count()).toBe(0);
  });
});

describe('GET /feedback/forms', () => {
  it('FBK-02 filters by term, section and status', async () => {
    const scheduled = await createFeedbackForm({
      sectionId: a.id,
      opensAt: new Date(at(1)),
      closesAt: new Date(at(2)),
    });
    const opened = await createFeedbackForm({ sectionId: b.id });
    const closed = await createFeedbackForm({
      sectionId: b.id,
      opensAt: new Date(at(-5)),
      closesAt: new Date(at(-4)),
    });
    await createFeedbackForm(); // another term
    const ids = async (query: string) =>
      (await call('GET', `?termId=${term.id}${query}`)).body.data.map((f: Json) => f.id);

    expect(await ids('')).toEqual([scheduled.id, opened.id, closed.id]);
    expect(await ids(`&sectionId=${a.id}`)).toEqual([scheduled.id]);
    expect(await ids('&status=scheduled')).toEqual([scheduled.id]);
    expect(await ids('&status=open')).toEqual([opened.id]);
    expect(await ids('&status=closed')).toEqual([closed.id]);
    expect((await call('GET', '?status=draft')).status).toBe(400);
  });

  it('FBK-02 defaults to the current term, and is empty when there is none', async () => {
    const form = await createFeedbackForm({ sectionId: a.id });
    expect((await call('GET', '')).body).toEqual({ data: [] });
    vi.mocked(getCurrentTerm).mockResolvedValue({
      id: term.id,
      name: term.name,
      startDate: '2026-11-02',
      endDate: '2027-03-12',
      isCurrent: true,
    });
    expect((await call('GET', '')).body.data.map((f: Json) => f.id)).toEqual([form.id]);
  });

  it('NFR-02 returns counts and nothing about who submitted', async () => {
    const form = await createFeedbackForm({ sectionId: a.id });
    const student = await createUser({ role: 'STUDENT' });
    await createEnrollment({ sectionId: a.id, studentId: student.id });
    await createEnrollment({ sectionId: a.id, studentId: (await createUser()).id });
    const submittedDate = new Date('2026-12-14T00:00:00Z');
    await db.feedbackSubmission.create({
      data: { formId: form.id, studentId: student.id, submittedDate },
    });
    await db.feedbackResponse.create({ data: { formId: form.id, submittedDate } });

    const listed = await call('GET', `?termId=${term.id}`);
    expect(listed.body.data[0]).toMatchObject({ responseCount: 1, enrolledCount: 2 });
    const patched = await call('PATCH', `/${form.id}`, { title: 'New title' });
    for (const body of [listed.body, patched.body]) {
      const text = JSON.stringify(body);
      for (const secret of [student.id, student.name, student.email, 'submittedDate']) {
        expect(text).not.toContain(secret);
      }
    }
  });
});

describe('PATCH /feedback/forms/{id}', () => {
  it('FBK-02 changes the title and window and returns the form with its questions', async () => {
    const form = await createFeedbackForm({ sectionId: a.id });
    // Sent as Phnom Penh time, returned as UTC.
    const res = await call('PATCH', `/${form.id}`, {
      title: ' Mid-term ',
      closesAt: '2030-01-01T08:00:00+07:00',
    });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      title: 'Mid-term',
      opensAt: form.opensAt.toISOString(),
      closesAt: '2030-01-01T01:00:00.000Z',
      questions: [{ order: 1 }, { order: 2 }],
    });
  });

  it('FBK-02 setting closesAt to the past closes the form early', async () => {
    const form = await createFeedbackForm({ sectionId: a.id });
    const res = await call('PATCH', `/${form.id}`, { closesAt: at(-0.5) });
    expect(res.body.data.status).toBe('closed');
  });

  it('FBK-02 rejects a bad window, an overlap and unknown fields with 400, changing nothing', async () => {
    const form = await createFeedbackForm({ sectionId: a.id });
    await createFeedbackForm({
      sectionId: a.id,
      opensAt: new Date(at(10)),
      closesAt: new Date(at(12)),
    });
    for (const body of [
      { closesAt: at(-2) }, // before the saved opensAt
      { closesAt: at(11) }, // runs into the next form
      { minResponsesToShow: 3 },
      {},
    ]) {
      expect((await call('PATCH', `/${form.id}`, body)).status).toBe(400);
    }
    expect(await db.feedbackForm.findUnique({ where: { id: form.id } })).toEqual(form);
  });

  it('FBK-02 returns 404 for an unknown form', async () => {
    expect((await call('PATCH', '/no-such-form', { title: 'T' })).status).toBe(404);
  });
});
