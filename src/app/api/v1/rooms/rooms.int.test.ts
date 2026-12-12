/* eslint-disable @typescript-eslint/no-explicit-any -- test helpers read loosely typed JSON bodies */
import { beforeEach, describe, expect, it } from 'vitest';
import { PATCH as updateRoom } from '@/app/api/v1/rooms/[id]/route';
import { GET as listRooms, POST as createRoom } from '@/app/api/v1/rooms/route';
import { db } from '@/lib/db';
import { createUserWithPassword, signInCookie } from '../../../../../tests/auth-helpers';
import {
  createCourse,
  createRoom as makeRoom,
  createSection,
  createTerm,
  createUser,
  resetDb,
} from '../../../../../tests/factories';

const ORIGIN = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const list = (req: Request) => listRooms(req, undefined);
const create = (req: Request) => createRoom(req, undefined);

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

type Json = Record<string, any>;
const json = async (res: Response): Promise<Json> => (await res.json()) as Json;

let admin: { id: string; cookie: string };
let teacher: { id: string; cookie: string };
let student: { id: string; cookie: string };

async function account(role: 'ADMIN' | 'TEACHER' | 'STUDENT') {
  const { user } = await createUserWithPassword({ role });
  return { id: user.id, cookie: await signInCookie(user.email) };
}

const validRoom = {
  code: 'B201',
  building: 'Building B',
  capacity: 40,
  type: 'LECTURE',
};

const endpoints: [string, (cookie?: string) => Promise<Response>][] = [
  ['GET /rooms', (cookie) => list(request('GET', '/rooms', cookie))],
  ['POST /rooms', (cookie) => create(request('POST', '/rooms', cookie, validRoom))],
  [
    'PATCH /rooms/{id}',
    (cookie) =>
      updateRoom(request('PATCH', '/rooms/room-id', cookie, { capacity: 50 }), ctx('room-id')),
  ],
];

beforeEach(async () => {
  await resetDb();
  admin = await account('ADMIN');
  teacher = await account('TEACHER');
  student = await account('STUDENT');
});

describe('room access control (SCH-02)', () => {
  for (const [name, call] of endpoints) {
    it(`SCH-02 ${name} returns 401 without a session`, async () => {
      const response = await call();
      expect(response.status).toBe(401);
      expect((await json(response)).error.code).toBe('UNAUTHENTICATED');
    });
  }

  it('SCH-02 room listing is available to teachers and admins but not students', async () => {
    for (const cookie of [teacher.cookie, admin.cookie]) {
      expect((await list(request('GET', '/rooms', cookie))).status).toBe(200);
    }
    const denied = await list(request('GET', '/rooms', student.cookie));
    expect(denied.status).toBe(403);
    expect((await json(denied)).error.code).toBe('FORBIDDEN');
  });

  for (const [name, call] of endpoints.slice(1)) {
    it(`SCH-02 ${name} returns 403 for a student and teacher`, async () => {
      for (const cookie of [student.cookie, teacher.cookie]) {
        const response = await call(cookie);
        expect(response.status).toBe(403);
        expect((await json(response)).error.code).toBe('FORBIDDEN');
      }
    });
  }
});

describe('room administration (SCH-02)', () => {
  it('SCH-02 creates and edits rooms and filters the room list', async () => {
    const created = await create(request('POST', '/rooms', admin.cookie, validRoom));
    expect(created.status).toBe(201);
    const room = (await json(created)).data;
    expect(room).toMatchObject({ ...validRoom, isActive: true });

    const inactiveLab = await makeRoom({ code: 'LAB101', type: 'LAB', isActive: false });
    await makeRoom({ code: 'LAB102', type: 'LAB', isActive: true });
    const filtered = await json(
      await list(request('GET', '/rooms?isActive=false&type=LAB', teacher.cookie)),
    );
    expect(filtered.data).toHaveLength(1);
    expect(filtered.data[0]).toMatchObject({ id: inactiveLab.id, code: 'LAB101' });

    const updated = await updateRoom(
      request('PATCH', `/rooms/${room.id}`, admin.cookie, { capacity: 50, type: 'LAB' }),
      ctx(room.id),
    );
    expect(updated.status).toBe(200);
    expect((await json(updated)).data).toMatchObject({
      id: room.id,
      capacity: 50,
      type: 'LAB',
    });
  });

  it('SCH-02 deactivates a room with sessions without deleting either record', async () => {
    const room = await makeRoom({ code: 'B202' });
    const term = await createTerm();
    const course = await createCourse();
    const teacherUser = await createUser({ role: 'TEACHER' });
    const section = await createSection({
      courseId: course.id,
      termId: term.id,
      teacherId: teacherUser.id,
    });
    const session = await db.classSession.create({
      data: {
        sectionId: section.id,
        roomId: room.id,
        dayOfWeek: 1,
        startMin: 540,
        endMin: 600,
        validFrom: term.startDate,
        validTo: term.endDate,
      },
    });

    const response = await updateRoom(
      request('PATCH', `/rooms/${room.id}`, admin.cookie, { isActive: false }),
      ctx(room.id),
    );
    expect(response.status).toBe(200);
    expect((await json(response)).data).toMatchObject({ id: room.id, isActive: false });
    expect(await db.room.findUnique({ where: { id: room.id } })).not.toBeNull();
    expect(await db.classSession.findUnique({ where: { id: session.id } })).not.toBeNull();
  });

  it('SCH-02 rejects duplicate codes, invalid bodies and missing rooms', async () => {
    await makeRoom({ code: validRoom.code });
    const other = await makeRoom({ code: 'B203' });
    const duplicate = await create(request('POST', '/rooms', admin.cookie, validRoom));
    expect(duplicate.status).toBe(409);

    const invalid = await create(
      request('POST', '/rooms', admin.cookie, { ...validRoom, capacity: 0, extra: true }),
    );
    expect(invalid.status).toBe(400);

    const conflict = await updateRoom(
      request('PATCH', `/rooms/${other.id}`, admin.cookie, { code: validRoom.code }),
      ctx(other.id),
    );
    expect(conflict.status).toBe(409);

    const missing = await updateRoom(
      request('PATCH', '/rooms/missing', admin.cookie, { capacity: 50 }),
      ctx('missing'),
    );
    expect(missing.status).toBe(404);

    const badQuery = await list(request('GET', '/rooms?isActive=maybe', teacher.cookie));
    expect(badQuery.status).toBe(400);
  });
});
