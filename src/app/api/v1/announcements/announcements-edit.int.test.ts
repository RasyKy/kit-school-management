/* eslint-disable @typescript-eslint/no-explicit-any -- test helpers read loosely typed JSON bodies */
import { beforeEach, describe, expect, it } from 'vitest';
import { DELETE as remove, PATCH as patch } from '@/app/api/v1/announcements/[id]/route';
import { db } from '@/lib/db';
import { createUserWithPassword, signInCookie } from '../../../../../tests/auth-helpers';
import { createCohort, createSection, resetDb } from '../../../../../tests/factories';

// D-06: PRT-08 edit and delete. Author or announcements.post_all only; others 403; hidden = 404.

const ORIGIN = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
type Json = Record<string, any>;
const json = async (res: Response): Promise<Json> => (await res.json()) as Json;

function request(method: string, id: string, cookie?: string, body?: unknown): Request {
  return new Request(`${ORIGIN}/api/v1/announcements/${id}`, {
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

const stored = (authorId: string, over: Record<string, unknown> = {}) =>
  db.announcement.create({
    data: { authorId, title: 'Old title', body: 'Old body', audience: 'ALL', ...over },
  });

const edit = (who: Person | undefined, id: string, body: unknown) =>
  patch(request('PATCH', id, who?.cookie, body), ctx(id));
const del = (who: Person | undefined, id: string) =>
  remove(request('DELETE', id, who?.cookie), ctx(id));

describe('401 and 403 (PRT-08)', () => {
  it('PRT-08 PATCH and DELETE answer 401 without a session', async () => {
    const note = await stored(admin.id);
    expect((await edit(undefined, note.id, { title: 'x' })).status).toBe(401);
    expect((await del(undefined, note.id)).status).toBe(401);
  });

  it('PRT-08 a student cannot edit or delete: 403', async () => {
    const note = await stored(admin.id);
    expect((await edit(student, note.id, { title: 'x' })).status).toBe(403);
    expect((await del(student, note.id)).status).toBe(403);
    expect(await db.announcement.count()).toBe(1);
  });
});

describe('PATCH /announcements/{id} (PRT-08)', () => {
  it('PRT-08 the author edits title, text and pin', async () => {
    const section = await createSection({ teacherId: teacher.id });
    const note = await stored(teacher.id, { audience: 'SECTION', sectionId: section.id });
    const res = await edit(teacher, note.id, { title: ' New title ', body: 'New', pinned: true });
    expect(res.status).toBe(200);
    expect((await json(res)).data).toMatchObject({ title: 'New title', body: 'New', pinned: true });
  });

  it('PRT-08 an admin edits someone else’s announcement', async () => {
    const section = await createSection({ teacherId: teacher.id });
    const note = await stored(teacher.id, { audience: 'SECTION', sectionId: section.id });
    expect((await edit(admin, note.id, { title: 'Fixed' })).status).toBe(200);
    expect((await db.announcement.findUniqueOrThrow({ where: { id: note.id } })).title).toBe(
      'Fixed',
    );
  });

  it('PRT-08 a teacher who can read but did not write it gets 403, nothing changes', async () => {
    const note = await stored(admin.id); // ALL: the teacher can read it
    const res = await edit(teacher, note.id, { title: 'Mine now' });
    expect(res.status).toBe(403);
    expect((await db.announcement.findUniqueOrThrow({ where: { id: note.id } })).title).toBe(
      'Old title',
    );
  });

  it('PRT-08 someone who cannot read it gets 404, not 403', async () => {
    const section = await createSection({ teacherId: teacher.id });
    const note = await stored(teacher.id, { audience: 'SECTION', sectionId: section.id });
    expect((await edit(otherTeacher, note.id, { title: 'x' })).status).toBe(404);
    expect((await edit(admin, 'missing', { title: 'x' })).status).toBe(404);
  });

  it('PRT-08 the author can still edit one that has expired', async () => {
    const note = await stored(admin.id, { expiresAt: new Date('2020-01-01T00:00:00.000Z') });
    expect((await edit(admin, note.id, { expiresAt: null })).status).toBe(200);
    expect(
      (await db.announcement.findUniqueOrThrow({ where: { id: note.id } })).expiresAt,
    ).toBeNull();
  });

  it('PRT-06 a teacher cannot widen a class post to everyone: 403', async () => {
    const section = await createSection({ teacherId: teacher.id });
    const note = await stored(teacher.id, { audience: 'SECTION', sectionId: section.id });
    expect((await edit(teacher, note.id, { audience: 'ALL' })).status).toBe(403);
  });

  it('PRT-06 a teacher cannot move a post to a class they do not teach: 403', async () => {
    const mine = await createSection({ teacherId: teacher.id });
    const theirs = await createSection({ teacherId: otherTeacher.id });
    const note = await stored(teacher.id, { audience: 'SECTION', sectionId: mine.id });
    const res = await edit(teacher, note.id, { audience: 'SECTION', sectionId: theirs.id });
    expect(res.status).toBe(403);
    expect((await json(res)).error.details.fieldErrors.sectionId).toBeDefined();
  });

  it('PRT-08 changing the audience clears the old batch or class', async () => {
    const cohort = await createCohort();
    const note = await stored(admin.id, { audience: 'COHORT', cohortId: cohort.id });
    const res = await edit(admin, note.id, { audience: 'ROLE_STUDENT' });
    expect(res.status).toBe(200);
    expect((await json(res)).data).toMatchObject({ audience: 'ROLE_STUDENT', cohortId: null });
  });

  it('PRT-08 sets and clears the expiry', async () => {
    const note = await stored(admin.id);
    const set = await edit(admin, note.id, { expiresAt: '2027-01-01T00:00:00.000Z' });
    expect((await json(set)).data.expiresAt).toBe('2027-01-01T00:00:00.000Z');
    const cleared = await edit(admin, note.id, { expiresAt: null });
    expect((await json(cleared)).data.expiresAt).toBeNull();
  });

  it('PRT-08 rejects an empty body, a stray field and a batch without an audience: 400', async () => {
    const note = await stored(admin.id);
    const cohort = await createCohort();
    for (const body of [{}, { nope: 1 }, { cohortId: cohort.id }, { title: '' }]) {
      expect((await edit(admin, note.id, body)).status).toBe(400);
    }
    expect((await edit(admin, note.id, { audience: 'COHORT' })).status).toBe(400);
  });
});

describe('DELETE /announcements/{id} (PRT-08)', () => {
  it('PRT-08 the author deletes: 204 and it is gone', async () => {
    const section = await createSection({ teacherId: teacher.id });
    const note = await stored(teacher.id, { audience: 'SECTION', sectionId: section.id });
    expect((await del(teacher, note.id)).status).toBe(204);
    expect(await db.announcement.count()).toBe(0);
  });

  it('PRT-08 an admin deletes someone else’s', async () => {
    const note = await stored(teacher.id, { audience: 'ROLE_TEACHER' });
    expect((await del(admin, note.id)).status).toBe(204);
  });

  it('PRT-08 a reader who is not the author gets 403 and it stays', async () => {
    const note = await stored(admin.id);
    expect((await del(teacher, note.id)).status).toBe(403);
    expect(await db.announcement.count()).toBe(1);
  });

  it('PRT-08 someone who cannot read it, or an unknown id, gets 404', async () => {
    const section = await createSection({ teacherId: teacher.id });
    const note = await stored(teacher.id, { audience: 'SECTION', sectionId: section.id });
    expect((await del(otherTeacher, note.id)).status).toBe(404);
    expect((await del(admin, 'missing')).status).toBe(404);
    expect(await db.announcement.count()).toBe(1);
  });
});
