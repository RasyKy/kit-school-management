/* eslint-disable @typescript-eslint/no-explicit-any -- test helpers read loosely typed JSON bodies */
import { beforeEach, describe, expect, it } from 'vitest';
import { GET as list } from '@/app/api/v1/announcements/route';
import { GET as getOne, PATCH as patch } from '@/app/api/v1/announcements/[id]/route';
import { POST as markRead } from '@/app/api/v1/announcements/[id]/read/route';
import { db } from '@/lib/db';
import { getDashboard } from '@/modules/portal/service';
import { countUnreadAnnouncements, latestAnnouncementsFor } from '@/modules/portal/service';
import { createUserWithPassword, signInCookie } from '../../../../../tests/auth-helpers';
import { resetDb } from '../../../../../tests/factories';

// PRT-13: unread announcements. Read = the user opened it; the author's own posts are always read;
// editing does not make it unread again; each person has their own state.

const ORIGIN = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
type Json = Record<string, any>;
const json = async (res: Response): Promise<Json> => (await res.json()) as Json;

type Person = { id: string; cookie: string };
async function person(role: 'ADMIN' | 'TEACHER' | 'STUDENT'): Promise<Person> {
  const { user } = await createUserWithPassword({ role });
  return { id: user.id, cookie: await signInCookie(user.email) };
}

const empty = { params: Promise.resolve({}) };
const call = (path: string, method: string, cookie?: string, body?: unknown) =>
  new Request(`${ORIGIN}/api/v1/announcements${path}`, {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const read = (who: Person | undefined, id: string) =>
  markRead(call(`/${id}/read`, 'POST', who?.cookie), ctx(id));
const listFor = async (who: Person) =>
  (await json(await list(call('', 'GET', who.cookie), empty))).data as Json[];
const detailFor = async (who: Person, id: string) =>
  (await json(await getOne(call(`/${id}`, 'GET', who.cookie), ctx(id)))).data as Json;

let admin: Person;
let student: Person;
let otherStudent: Person;
let teacher: Person;

const post = (authorId: string, over: Record<string, unknown> = {}) =>
  db.announcement.create({
    data: { authorId, title: 'News', body: 'Body', audience: 'ALL', ...over },
  });
const viewerOf = (who: Person, role: 'ADMIN' | 'TEACHER' | 'STUDENT') => ({
  userId: who.id,
  role,
});

beforeEach(async () => {
  await resetDb();
  admin = await person('ADMIN');
  student = await person('STUDENT');
  otherStudent = await person('STUDENT');
  teacher = await person('TEACHER');
});

describe('POST /announcements/{id}/read (PRT-13)', () => {
  it('PRT-13 answers 401 without a session', async () => {
    const note = await post(admin.id);
    expect((await read(undefined, note.id)).status).toBe(401);
  });

  it('PRT-13 a new announcement is unread, and opening it makes it read (204)', async () => {
    const note = await post(admin.id);
    expect((await listFor(student))[0]!.read).toBe(false);
    expect((await detailFor(student, note.id)).read).toBe(false);

    expect((await read(student, note.id)).status).toBe(204);
    expect((await listFor(student))[0]!.read).toBe(true);
    expect((await detailFor(student, note.id)).read).toBe(true);
  });

  it('PRT-13 reading the detail alone does not mark it read (GET is safe)', async () => {
    const note = await post(admin.id);
    await detailFor(student, note.id);
    await detailFor(student, note.id);
    expect(await db.announcementRead.count()).toBe(0);
  });

  it('PRT-13 marking it again is harmless: still 204 and still one row', async () => {
    const note = await post(admin.id);
    expect((await read(student, note.id)).status).toBe(204);
    expect((await read(student, note.id)).status).toBe(204);
    expect(await db.announcementRead.count()).toBe(1);
  });

  it('PRT-13 two requests at the same moment both succeed (204) and leave one row', async () => {
    const note = await post(admin.id);
    const results = await Promise.all([1, 2, 3, 4].map(() => read(student, note.id)));
    expect(results.map((res) => res.status)).toEqual([204, 204, 204, 204]);
    expect(await db.announcementRead.count()).toBe(1);
  });

  it('PRT-13 read state is per person', async () => {
    const note = await post(admin.id);
    await read(student, note.id);
    expect((await listFor(student))[0]!.read).toBe(true);
    expect((await listFor(otherStudent))[0]!.read).toBe(false);
  });

  it('PRT-13 the author’s own announcement is read from the start and gets no row', async () => {
    const note = await post(teacher.id, { audience: 'ROLE_TEACHER' });
    expect((await listFor(teacher))[0]!.read).toBe(true);
    expect((await read(teacher, note.id)).status).toBe(204);
    expect(await db.announcementRead.count()).toBe(0);
  });

  it('PRT-13 an announcement the caller cannot see is 404 and leaves no row', async () => {
    const note = await post(admin.id, { audience: 'ROLE_TEACHER' });
    expect((await read(student, note.id)).status).toBe(404);
    expect((await read(student, 'does-not-exist')).status).toBe(404);
    expect(await db.announcementRead.count()).toBe(0);
  });

  it('PRT-13 an expired announcement is 404 for a reader', async () => {
    const note = await post(admin.id, { expiresAt: new Date(Date.now() - 60_000) });
    expect((await read(student, note.id)).status).toBe(404);
  });

  it('PRT-13 editing an announcement does not make it unread again', async () => {
    const note = await post(admin.id);
    await read(student, note.id);
    const res = await patch(
      call(`/${note.id}`, 'PATCH', admin.cookie, { title: 'Fixed typo' }),
      ctx(note.id),
    );
    expect(res.status).toBe(200);
    expect((await json(res)).data.read).toBe(true); // the admin wrote it
    expect((await listFor(student))[0]!.read).toBe(true);
  });

  it('PRT-13 deleting an announcement removes its read marks', async () => {
    const note = await post(admin.id);
    await read(student, note.id);
    await db.announcement.delete({ where: { id: note.id } });
    expect(await db.announcementRead.count()).toBe(0);
  });
});

describe('unread count and dashboard (PRT-13)', () => {
  it('PRT-13 counts visible, unexpired announcements the person has not opened', async () => {
    const a = await post(admin.id, { title: 'A' });
    await post(admin.id, { title: 'B' });
    await post(admin.id, { title: 'Teachers only', audience: 'ROLE_TEACHER' }); // not for a student
    await post(admin.id, { title: 'Old', expiresAt: new Date(Date.now() - 60_000) }); // expired
    const me = viewerOf(student, 'STUDENT');

    expect(await countUnreadAnnouncements(me)).toBe(2);
    await read(student, a.id);
    expect(await countUnreadAnnouncements(me)).toBe(1);
    expect(await countUnreadAnnouncements(viewerOf(otherStudent, 'STUDENT'))).toBe(2);
  });

  it('PRT-13 the author never counts their own announcements as unread', async () => {
    await post(teacher.id, { audience: 'ROLE_TEACHER' });
    expect(await countUnreadAnnouncements(viewerOf(teacher, 'TEACHER'))).toBe(0);
  });

  it('PRT-13 the dashboard announcements carry the read flag', async () => {
    const a = await post(admin.id, { title: 'A' });
    await post(admin.id, { title: 'B' });
    await read(student, a.id);

    const latest = await latestAnnouncementsFor(student.id, 5);
    expect(Object.fromEntries(latest.map((n) => [n.title, n.read]))).toEqual({ A: true, B: false });

    const dashboard = await getDashboard(viewerOf(student, 'STUDENT'));
    expect(dashboard.kind).toBe('student');
    if (dashboard.kind === 'student') {
      expect(dashboard.announcements.every((n) => typeof n.read === 'boolean')).toBe(true);
    }
  });
});
