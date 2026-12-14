/* eslint-disable @typescript-eslint/no-explicit-any -- test helpers read loosely typed JSON bodies */
import { beforeEach, describe, expect, it } from 'vitest';
import { GET as getOne } from '@/app/api/v1/announcements/[id]/route';
import { GET as listAll, POST as create } from '@/app/api/v1/announcements/route';
import { db } from '@/lib/db';
import { getLatestAnnouncements } from '@/modules/portal';
import { createUserWithPassword, signInCookie } from '../../../../../tests/auth-helpers';
import {
  createCohort,
  createEnrollment,
  createSection,
  resetDb,
} from '../../../../../tests/factories';

// D-03: PRT-06 (post) and PRT-07 (read). Driven through the real route handlers and a real sign-in.

const ORIGIN = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
type Json = Record<string, any>;
const json = async (res: Response): Promise<Json> => (await res.json()) as Json;

function request(method: string, path: string, cookie?: string, body?: unknown): Request {
  return new Request(`${ORIGIN}/api/v1${path}`, {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

type Person = { id: string; cookie: string };
async function person(role: 'ADMIN' | 'TEACHER' | 'STUDENT'): Promise<Person> {
  const { user } = await createUserWithPassword({ role });
  return { id: user.id, cookie: await signInCookie(user.email) };
}

let admin: Person;
let teacher: Person;
let otherTeacher: Person;
let student: Person;

beforeEach(async () => {
  await resetDb();
  admin = await person('ADMIN');
  teacher = await person('TEACHER');
  otherTeacher = await person('TEACHER');
  student = await person('STUDENT');
});

/** Saves an announcement directly, the way an earlier post would have. */
async function stored(
  over: Partial<{
    title: string;
    audience: 'ALL' | 'ROLE_STUDENT' | 'ROLE_TEACHER' | 'COHORT' | 'SECTION';
    cohortId: string;
    sectionId: string;
    pinned: boolean;
    publishedAt: Date;
    expiresAt: Date | null;
    authorId: string;
  }> = {},
) {
  return db.announcement.create({
    data: {
      authorId: over.authorId ?? admin.id,
      title: over.title ?? 'Notice',
      body: 'Body',
      audience: over.audience ?? 'ALL',
      cohortId: over.cohortId,
      sectionId: over.sectionId,
      pinned: over.pinned ?? false,
      publishedAt: over.publishedAt,
      expiresAt: over.expiresAt,
    },
  });
}

const titlesFor = async (who: Person, path = '/announcements') =>
  ((await json(await listAll(request('GET', path, who.cookie), undefined))).data as Json[]).map(
    (a) => a.title as string,
  );

describe('401 and 403 on every route (PRT-06, PRT-07)', () => {
  it('PRT-07 every route answers 401 without a session', async () => {
    const note = await stored();
    for (const res of [
      await listAll(request('GET', '/announcements'), undefined),
      await create(request('POST', '/announcements', undefined, {}), undefined),
      await getOne(request('GET', `/announcements/${note.id}`), ctx(note.id)),
    ]) {
      expect(res.status).toBe(401);
      expect((await json(res)).error.code).toBe('UNAUTHENTICATED');
    }
  });

  it('PRT-06 a student cannot post: 403', async () => {
    const res = await create(
      request('POST', '/announcements', student.cookie, {
        title: 'Hi',
        body: 'Hi',
        audience: 'ALL',
      }),
      undefined,
    );
    expect(res.status).toBe(403);
    expect(await db.announcement.count()).toBe(0);
  });

  it('PRT-07 every role may read the list (announcements.read)', async () => {
    for (const who of [admin, teacher, student]) {
      expect((await listAll(request('GET', '/announcements', who.cookie), undefined)).status).toBe(
        200,
      );
    }
  });
});

describe('POST /announcements: who may post to whom (PRT-06)', () => {
  const post = (who: Person, body: Json) =>
    create(request('POST', '/announcements', who.cookie, body), undefined);

  it('PRT-06 an admin posts to everyone: 201 with the author and no expiry', async () => {
    const res = await post(admin, { title: 'Welcome', body: 'Hello **all**', audience: 'ALL' });
    expect(res.status).toBe(201);
    const { data } = await json(res);
    expect(data).toMatchObject({
      title: 'Welcome',
      body: 'Hello **all**',
      audience: 'ALL',
      cohortId: null,
      sectionId: null,
      pinned: false,
      expiresAt: null,
      author: { id: admin.id },
    });
    expect(data.id).toBeTruthy();
    expect(data.publishedAt).toBeTruthy();
  });

  it('PRT-06 an admin can target a role, a batch, and any class', async () => {
    const cohort = await createCohort();
    const section = await createSection({ teacherId: teacher.id });
    for (const body of [
      { audience: 'ROLE_STUDENT' },
      { audience: 'ROLE_TEACHER' },
      { audience: 'COHORT', cohortId: cohort.id },
      { audience: 'SECTION', sectionId: section.id },
    ]) {
      const res = await post(admin, { title: 'T', body: 'B', ...body });
      expect(res.status, JSON.stringify(body)).toBe(201);
    }
    expect(await db.announcement.count()).toBe(4);
  });

  it('PRT-06 a teacher posts to a class they teach', async () => {
    const section = await createSection({ teacherId: teacher.id });
    const res = await post(teacher, {
      title: 'Room change',
      body: 'Now in B201',
      audience: 'SECTION',
      sectionId: section.id,
      pinned: true,
    });
    expect(res.status).toBe(201);
    expect((await json(res)).data).toMatchObject({ sectionId: section.id, pinned: true });
  });

  it("PRT-06 a teacher cannot post to another teacher's class: 403 on sectionId", async () => {
    const section = await createSection({ teacherId: otherTeacher.id });
    const res = await post(teacher, {
      title: 'T',
      body: 'B',
      audience: 'SECTION',
      sectionId: section.id,
    });
    expect(res.status).toBe(403);
    expect((await json(res)).error.details.fieldErrors.sectionId).toHaveLength(1);
    expect(await db.announcement.count()).toBe(0);
  });

  it('PRT-06 a teacher cannot post to everyone, a role or a batch: 403', async () => {
    const cohort = await createCohort();
    for (const body of [
      { audience: 'ALL' },
      { audience: 'ROLE_STUDENT' },
      { audience: 'ROLE_TEACHER' },
      { audience: 'COHORT', cohortId: cohort.id },
    ]) {
      const res = await post(teacher, { title: 'T', body: 'B', ...body });
      expect(res.status, JSON.stringify(body)).toBe(403);
    }
    expect(await db.announcement.count()).toBe(0);
  });

  it('PRT-06 a class or batch that does not exist is a 400 on that field', async () => {
    const noSection = await post(admin, {
      title: 'T',
      body: 'B',
      audience: 'SECTION',
      sectionId: 'nope',
    });
    expect(noSection.status).toBe(400);
    expect((await json(noSection)).error.details.fieldErrors.sectionId).toHaveLength(1);
    const noCohort = await post(admin, {
      title: 'T',
      body: 'B',
      audience: 'COHORT',
      cohortId: 'nope',
    });
    expect(noCohort.status).toBe(400);
    expect((await json(noCohort)).error.details.fieldErrors.cohortId).toHaveLength(1);
  });

  it('PRT-06 title is 1 to 120 characters and the text is 1 to 5,000', async () => {
    const edge = await post(admin, {
      title: 'a'.repeat(120),
      body: 'b'.repeat(5000),
      audience: 'ALL',
    });
    expect(edge.status).toBe(201);
    for (const body of [
      { title: '', body: 'B' },
      { title: '   ', body: 'B' },
      { title: 'a'.repeat(121), body: 'B' },
      { title: 'T', body: '' },
      { title: 'T', body: 'b'.repeat(5001) },
    ]) {
      const res = await post(admin, { audience: 'ALL', ...body });
      expect(res.status, JSON.stringify(Object.keys(body))).toBe(400);
    }
  });

  it('PRT-06 the audience and its target must agree, and unknown fields are rejected', async () => {
    const cohort = await createCohort();
    for (const body of [
      { audience: 'COHORT' },
      { audience: 'SECTION' },
      { audience: 'ALL', cohortId: cohort.id },
      { audience: 'ALL', sectionId: 'x' },
      { audience: 'EVERYONE' },
      { audience: 'ALL', authorId: teacher.id },
    ]) {
      const res = await post(admin, { title: 'T', body: 'B', ...body });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect((await json(res)).error.code).toBe('VALIDATION');
    }
  });

  it('PRT-06 a bad expiry is a 400 and a good one is saved', async () => {
    const bad = await post(admin, {
      title: 'T',
      body: 'B',
      audience: 'ALL',
      expiresAt: 'tomorrow',
    });
    expect(bad.status).toBe(400);
    const good = await post(admin, {
      title: 'T',
      body: 'B',
      audience: 'ALL',
      expiresAt: '2030-01-01T00:00:00.000Z',
    });
    expect((await json(good)).data.expiresAt).toBe('2030-01-01T00:00:00.000Z');
  });

  it('PRT-06 a body that is not JSON is a 400', async () => {
    const res = await create(
      new Request(`${ORIGIN}/api/v1/announcements`, {
        method: 'POST',
        headers: { cookie: admin.cookie },
        body: 'not json',
      }),
      undefined,
    );
    expect(res.status).toBe(400);
  });
});

describe('GET /announcements: who sees what (PRT-07)', () => {
  it('PRT-07 a student sees everyone, students, their batch and their classes, and nothing else', async () => {
    const myCohort = await createCohort();
    const otherCohort = await createCohort();
    await db.cohortMember.create({ data: { cohortId: myCohort.id, userId: student.id } });
    const mine = await createSection({ teacherId: teacher.id });
    const notMine = await createSection({ teacherId: teacher.id });
    await createEnrollment({ sectionId: mine.id, studentId: student.id });

    await stored({ title: 'all', audience: 'ALL' });
    await stored({ title: 'students', audience: 'ROLE_STUDENT' });
    await stored({ title: 'teachers', audience: 'ROLE_TEACHER' });
    await stored({ title: 'my batch', audience: 'COHORT', cohortId: myCohort.id });
    await stored({ title: 'other batch', audience: 'COHORT', cohortId: otherCohort.id });
    await stored({ title: 'my class', audience: 'SECTION', sectionId: mine.id });
    await stored({ title: 'other class', audience: 'SECTION', sectionId: notMine.id });

    expect((await titlesFor(student)).sort()).toEqual(['all', 'my batch', 'my class', 'students']);
  });

  it('PRT-07 a teacher sees everyone, teachers and the classes they teach', async () => {
    const taught = await createSection({ teacherId: teacher.id });
    const other = await createSection({ teacherId: otherTeacher.id });
    await stored({ title: 'all', audience: 'ALL' });
    await stored({ title: 'students', audience: 'ROLE_STUDENT' });
    await stored({ title: 'teachers', audience: 'ROLE_TEACHER' });
    await stored({ title: 'taught', audience: 'SECTION', sectionId: taught.id });
    await stored({ title: 'other', audience: 'SECTION', sectionId: other.id });
    expect((await titlesFor(teacher)).sort()).toEqual(['all', 'taught', 'teachers']);
  });

  it('PRT-07 an admin sees all of them', async () => {
    const cohort = await createCohort();
    await stored({ title: 'a', audience: 'ROLE_STUDENT' });
    await stored({ title: 'b', audience: 'COHORT', cohortId: cohort.id });
    expect((await titlesFor(admin)).sort()).toEqual(['a', 'b']);
  });

  it('PRT-07 an author always sees their own, whoever it was for', async () => {
    const section = await createSection({ teacherId: otherTeacher.id });
    await stored({
      title: 'mine',
      audience: 'SECTION',
      sectionId: section.id,
      authorId: teacher.id,
    });
    expect(await titlesFor(teacher)).toEqual(['mine']);
    expect(await titlesFor(student)).toEqual([]);
  });

  it('PRT-07 pinned first, then newest first', async () => {
    const day = (n: number) => new Date(`2026-12-0${n}T02:00:00.000Z`);
    await stored({ title: 'old', publishedAt: day(1) });
    await stored({ title: 'new', publishedAt: day(3) });
    await stored({ title: 'pinned old', pinned: true, publishedAt: day(2) });
    await stored({ title: 'pinned new', pinned: true, publishedAt: day(4) });
    expect(await titlesFor(student)).toEqual(['pinned new', 'pinned old', 'new', 'old']);
  });

  it('PRT-07 an expired announcement is hidden from the list, one that expires later is shown', async () => {
    await stored({ title: 'expired', expiresAt: new Date(Date.now() - 60_000) });
    await stored({ title: 'later', expiresAt: new Date(Date.now() + 3_600_000) });
    await stored({ title: 'never', expiresAt: null });
    expect((await titlesFor(student)).sort()).toEqual(['later', 'never']);
    expect((await titlesFor(admin)).sort()).toEqual(['later', 'never']);
  });

  it('PRT-07 the list is paged with page, pageSize and total', async () => {
    for (let i = 1; i <= 5; i += 1) {
      await stored({ title: `n${i}`, publishedAt: new Date(`2026-12-0${i}T02:00:00.000Z`) });
    }
    const res = await listAll(
      request('GET', '/announcements?page=2&pageSize=2', student.cookie),
      undefined,
    );
    const body = await json(res);
    expect(body).toMatchObject({ page: 2, pageSize: 2, total: 5 });
    expect(body.data.map((a: Json) => a.title)).toEqual(['n3', 'n2']);
  });

  it('PRT-07 a bad page or an unknown query field is a 400', async () => {
    for (const q of ['page=0', 'pageSize=101', 'page=x', 'audience=ALL']) {
      const res = await listAll(request('GET', `/announcements?${q}`, student.cookie), undefined);
      expect(res.status, q).toBe(400);
    }
  });
});

describe('GET /announcements/{id} (PRT-07)', () => {
  it('PRT-07 returns the announcement when the caller is in the audience', async () => {
    const note = await stored({ title: 'Hello', audience: 'ROLE_STUDENT' });
    const res = await getOne(
      request('GET', `/announcements/${note.id}`, student.cookie),
      ctx(note.id),
    );
    expect(res.status).toBe(200);
    expect((await json(res)).data).toMatchObject({
      id: note.id,
      title: 'Hello',
      author: { id: admin.id },
    });
  });

  it('PRT-07 answers 404, not 403, when the caller is not in the audience', async () => {
    const note = await stored({ audience: 'ROLE_TEACHER' });
    const res = await getOne(
      request('GET', `/announcements/${note.id}`, student.cookie),
      ctx(note.id),
    );
    expect(res.status).toBe(404);
    const missing = await getOne(
      request('GET', '/announcements/nope', student.cookie),
      ctx('nope'),
    );
    expect(missing.status).toBe(404);
    // Same body for "hidden" and "does not exist": nothing leaks.
    expect(await json(res)).toEqual(await json(missing));
  });

  it('PRT-07 an expired announcement is 404 for a reader but still opens for its author and an admin', async () => {
    const note = await stored({
      audience: 'ALL',
      authorId: teacher.id,
      expiresAt: new Date(Date.now() - 60_000),
    });
    const open = (who: Person) =>
      getOne(request('GET', `/announcements/${note.id}`, who.cookie), ctx(note.id));
    expect((await open(student)).status).toBe(404);
    expect((await open(teacher)).status).toBe(200);
    expect((await open(admin)).status).toBe(200);
  });
});

describe('portal.getLatestAnnouncements (PRT-04, PRT-07)', () => {
  it('PRT-07 returns the newest visible announcements up to the limit', async () => {
    for (let i = 1; i <= 4; i += 1) {
      await stored({ title: `n${i}`, publishedAt: new Date(`2026-12-0${i}T02:00:00.000Z`) });
    }
    await stored({ title: 'teachers only', audience: 'ROLE_TEACHER' });
    const latest = await getLatestAnnouncements(student.id, 3);
    expect(latest.map((a) => a.title)).toEqual(['n4', 'n3', 'n2']);
  });

  it('PRT-04 returns nothing for a limit of 0, an unknown user or a deactivated user', async () => {
    await stored();
    expect(await getLatestAnnouncements(student.id, 0)).toEqual([]);
    expect(await getLatestAnnouncements('nope', 5)).toEqual([]);
    await db.user.update({ where: { id: student.id }, data: { isActive: false } });
    expect(await getLatestAnnouncements(student.id, 5)).toEqual([]);
  });
});
