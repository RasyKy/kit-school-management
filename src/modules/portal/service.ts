// Business logic and row-level checks for the portal module (owner D).
// Takes plain inputs, returns plain data. Route handlers stay thin and call into here.
import type { Prisma } from '@/generated/prisma/client';
import type { AnnouncementAudience, Role } from '@/generated/prisma/enums';
import { ApiError } from '@/lib/api/errors';
import type { components } from '@/lib/api/schema';
import { audit } from '@/lib/audit';
import { db } from '@/lib/db';
import { can } from '@/lib/rbac';
import { countOpenForms, getPendingForms, getTeacherFeedbackStatus } from '@/modules/feedback';
import { countUsers } from '@/modules/platform';
import { countOpenConflicts, getCurrentTerm, getTodaySessions } from '@/modules/schedule';
import { messages } from './messages';
import type {
  CreateAnnouncementInput,
  ListAnnouncementsQuery,
  UpdateAnnouncementInput,
} from './schemas';

const t = messages.announcements;

export type AnnouncementDto = components['schemas']['Announcement'];

/** Who is asking: enough to apply the audience rules. */
export type Viewer = { userId: string; role: Role };

// ROLE_STUDENT and ROLE_TEACHER name an audience of that role (docs/openapi.yaml `Audience`).
const ROLE_AUDIENCE: Partial<Record<Role, AnnouncementAudience>> = {
  STUDENT: 'ROLE_STUDENT',
  TEACHER: 'ROLE_TEACHER',
};

/** Whoever can post to everyone (an admin, or an academic clerk) also reads and manages everything. */
const managesAll = (viewer: Viewer) => can(viewer.role, 'announcements.post_all');

/**
 * What to read for an announcement, including whether `userId` has opened it (PRT-13): at most one
 * row of that user's own, never anybody else's.
 */
const announcementSelectFor = (userId: string) =>
  ({
    id: true,
    title: true,
    body: true,
    audience: true,
    cohortId: true,
    sectionId: true,
    pinned: true,
    publishedAt: true,
    expiresAt: true,
    authorId: true,
    author: { select: { id: true, name: true } },
    reads: { where: { userId }, select: { userId: true }, take: 1 },
  }) satisfies Prisma.AnnouncementSelect;

type AnnouncementRow = Prisma.AnnouncementGetPayload<{
  select: ReturnType<typeof announcementSelectFor>;
}>;

/** PRT-13: read once opened; the author's own announcements are always read. */
function toDto(row: AnnouncementRow, viewerId: string): AnnouncementDto {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    audience: row.audience,
    cohortId: row.cohortId,
    sectionId: row.sectionId,
    pinned: row.pinned,
    publishedAt: row.publishedAt.toISOString(),
    expiresAt: row.expiresAt?.toISOString() ?? null,
    author: { id: row.author.id, name: row.author.name },
    read: row.authorId === viewerId || row.reads.length > 0,
  };
}

/** Expired announcements stay readable for their author and for whoever manages all of them. */
function readableNow(
  viewer: Viewer,
  row: { authorId: string; expiresAt: Date | null },
  now: Date,
): boolean {
  const expired = row.expiresAt != null && row.expiresAt <= now;
  return !expired || managesAll(viewer) || row.authorId === viewer.userId;
}

/** Not expired: no expiry, or the expiry is still ahead. */
const notExpired = (now: Date): Prisma.AnnouncementWhereInput => ({
  OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
});

/**
 * PRT-07 / docs/auth.md section 4: an announcement is visible when its audience includes the viewer:
 * everyone (ALL), their role, their batch, a class they are enrolled in or teach. Authors always see
 * their own. Someone who manages all announcements sees all of them.
 */
export function visibleTo(viewer: Viewer): Prisma.AnnouncementWhereInput {
  if (managesAll(viewer)) return {};
  const roleAudience = ROLE_AUDIENCE[viewer.role];
  return {
    OR: [
      { audience: 'ALL' },
      ...(roleAudience ? [{ audience: roleAudience }] : []),
      { audience: 'COHORT', cohort: { members: { some: { userId: viewer.userId } } } },
      {
        audience: 'SECTION',
        section: {
          OR: [
            { teacherId: viewer.userId },
            { enrollments: { some: { studentId: viewer.userId } } },
          ],
        },
      },
      { authorId: viewer.userId },
    ],
  };
}

/** Whether this viewer may edit or delete the announcement (PRT-08): its author, or an all-rights poster. */
export function canManage(viewer: Viewer, item: { author: { id: string } }): boolean {
  return managesAll(viewer) || item.author.id === viewer.userId;
}

/** Pinned first, then newest; the id keeps the order stable when two share a time. */
const newestFirst: Prisma.AnnouncementOrderByWithRelationInput[] = [
  { pinned: 'desc' },
  { publishedAt: 'desc' },
  { id: 'desc' },
];

/** GET /announcements: what this viewer may read, expired ones hidden. */
export async function listAnnouncements(
  viewer: Viewer,
  query: ListAnnouncementsQuery,
  now: Date = new Date(),
): Promise<{ data: AnnouncementDto[]; page: number; pageSize: number; total: number }> {
  const where: Prisma.AnnouncementWhereInput = { AND: [visibleTo(viewer), notExpired(now)] };
  const [rows, total] = await Promise.all([
    db.announcement.findMany({
      where,
      orderBy: newestFirst,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: announcementSelectFor(viewer.userId),
    }),
    db.announcement.count({ where }),
  ]);
  return {
    data: rows.map((row) => toDto(row, viewer.userId)),
    page: query.page,
    pageSize: query.pageSize,
    total,
  };
}

/**
 * GET /announcements/{id}. 404, never 403, when the viewer is not in the audience, so nobody can
 * learn that an announcement exists. An expired one stays readable for its author and for whoever
 * manages all announcements, so it can still be edited or removed.
 */
export async function getAnnouncement(
  viewer: Viewer,
  id: string,
  now: Date = new Date(),
): Promise<AnnouncementDto> {
  const row = await db.announcement.findFirst({
    where: { AND: [{ id }, visibleTo(viewer)] },
    select: announcementSelectFor(viewer.userId),
  });
  if (!row || !readableNow(viewer, row, now)) throw new ApiError('NOT_FOUND', t.notFound);
  return toDto(row, viewer.userId);
}

/**
 * POST /announcements/{id}/read (PRT-13): the viewer opened it. Same visibility as reading it, so
 * 404 for one they cannot see. Safe to repeat. The author's own announcement needs no row.
 */
export async function markAnnouncementRead(
  viewer: Viewer,
  id: string,
  now: Date = new Date(),
): Promise<void> {
  const row = await db.announcement.findFirst({
    where: { AND: [{ id }, visibleTo(viewer)] },
    select: { authorId: true, expiresAt: true },
  });
  if (!row || !readableNow(viewer, row, now)) throw new ApiError('NOT_FOUND', t.notFound);
  if (row.authorId === viewer.userId) return;
  // INSERT ... ON CONFLICT DO NOTHING: two requests at the same moment (a double click, two tabs)
  // must both succeed. An upsert is not atomic and would fail one of them on the primary key.
  await db.announcementRead.createMany({
    data: [{ announcementId: id, userId: viewer.userId }],
    skipDuplicates: true,
  });
}

/**
 * How many announcements this viewer has not opened yet (PRT-13): visible, not expired, not their
 * own. Drives the number next to "Announcements" in the menu.
 */
export async function countUnreadAnnouncements(
  viewer: Viewer,
  now: Date = new Date(),
): Promise<number> {
  return db.announcement.count({
    where: {
      AND: [
        visibleTo(viewer),
        notExpired(now),
        { authorId: { not: viewer.userId } },
        { reads: { none: { userId: viewer.userId } } },
      ],
    },
  });
}

function fieldFailure(field: string, message: string, code: 'VALIDATION' | 'FORBIDDEN') {
  return new ApiError(code, message, { fieldErrors: { [field]: [message] }, formErrors: [] });
}

type Target = {
  audience: AnnouncementAudience;
  cohortId?: string | null;
  sectionId?: string | null;
};

/** The posting rules of PRT-06, shared by create and edit (PRT-08): who may use which audience. */
async function assertMayPost(viewer: Viewer, input: Target): Promise<void> {
  const all = managesAll(viewer);

  if (input.audience === 'SECTION') {
    const section = await db.section.findUnique({
      where: { id: input.sectionId ?? '' },
      select: { id: true, teacherId: true },
    });
    if (!section) throw fieldFailure('sectionId', t.sectionMissing, 'VALIDATION');
    if (!all && section.teacherId !== viewer.userId) {
      throw fieldFailure('sectionId', t.notYourSection, 'FORBIDDEN');
    }
    return;
  }
  if (!all) throw new ApiError('FORBIDDEN', t.cannotPostToAudience);
  if (input.audience === 'COHORT') {
    const cohort = await db.cohort.findUnique({
      where: { id: input.cohortId ?? '' },
      select: { id: true },
    });
    if (!cohort) throw fieldFailure('cohortId', t.cohortMissing, 'VALIDATION');
  }
}

/**
 * PRT-06 / docs/auth.md section 4. Everyone, a role or a batch needs `announcements.post_all`. A class
 * needs `announcements.post_section`, and a teacher may only post to a class they teach (unless they
 * also have `announcements.post_all`). The route already checked that one of the two is held.
 */
export async function createAnnouncement(
  viewer: Viewer,
  input: CreateAnnouncementInput,
): Promise<AnnouncementDto> {
  await assertMayPost(viewer, input);

  const row = await db.announcement.create({
    data: {
      authorId: viewer.userId,
      title: input.title,
      body: input.body,
      audience: input.audience,
      cohortId: input.audience === 'COHORT' ? input.cohortId : null,
      sectionId: input.audience === 'SECTION' ? input.sectionId : null,
      pinned: input.pinned,
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
    },
    select: announcementSelectFor(viewer.userId),
  });
  await audit(viewer, 'announcement.create', { type: 'Announcement', id: row.id });
  return toDto(row, viewer.userId);
}

/**
 * The announcement to change or delete (PRT-08). 404 when the viewer cannot see it, 403 when they can
 * but are neither its author nor someone who manages all announcements (docs/auth.md section 4).
 */
async function loadOwned(viewer: Viewer, id: string) {
  const row = await db.announcement.findFirst({
    where: { AND: [{ id }, visibleTo(viewer)] },
    select: announcementSelectFor(viewer.userId),
  });
  if (!row) throw new ApiError('NOT_FOUND', t.notFound);
  if (!managesAll(viewer) && row.authorId !== viewer.userId) {
    throw new ApiError('FORBIDDEN', t.notAuthor);
  }
  return row;
}

/** PATCH /announcements/{id}. Changing the audience or its batch or class re-runs the posting rules. */
export async function updateAnnouncement(
  viewer: Viewer,
  id: string,
  input: UpdateAnnouncementInput,
): Promise<AnnouncementDto> {
  await loadOwned(viewer, id);
  if (input.audience) await assertMayPost(viewer, { ...input, audience: input.audience });

  const row = await db.announcement.update({
    where: { id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.body !== undefined ? { body: input.body } : {}),
      ...(input.pinned !== undefined ? { pinned: input.pinned } : {}),
      ...(input.expiresAt !== undefined
        ? { expiresAt: input.expiresAt === null ? null : new Date(input.expiresAt) }
        : {}),
      ...(input.audience
        ? {
            audience: input.audience,
            cohortId: input.audience === 'COHORT' ? input.cohortId : null,
            sectionId: input.audience === 'SECTION' ? input.sectionId : null,
          }
        : {}),
    },
    select: announcementSelectFor(viewer.userId),
  });
  await audit(viewer, 'announcement.update', { type: 'Announcement', id });
  return toDto(row, viewer.userId);
}

/** DELETE /announcements/{id}. */
export async function deleteAnnouncement(viewer: Viewer, id: string): Promise<void> {
  await loadOwned(viewer, id);
  await db.announcement.delete({ where: { id } });
  await audit(viewer, 'announcement.delete', { type: 'Announcement', id });
}

/** The newest announcements a user may read, for the dashboard (`portal.getLatestAnnouncements`). */
export async function latestAnnouncementsFor(
  userId: string,
  limit: number,
  now: Date = new Date(),
): Promise<AnnouncementDto[]> {
  if (limit <= 0) return [];
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { role: true, isActive: true },
  });
  if (!user || !user.isActive) return [];
  const { data } = await listAnnouncements(
    { userId, role: user.role },
    { page: 1, pageSize: Math.min(limit, 100) },
    now,
  );
  return data.slice(0, limit);
}

export type PostingOptions = {
  /** Audiences this viewer may post to, in the order the form lists them. Empty = may not post. */
  audiences: AnnouncementAudience[];
  cohorts: { id: string; name: string }[];
  sections: { id: string; name: string }[];
};

/**
 * What the "new announcement" form offers (PRT-06). Whoever holds `announcements.post_all` may use
 * every audience; a teacher gets only the classes they teach. Reading Cohort and Section is allowed
 * (shared tables); the real checks stay in `createAnnouncement`.
 */
export async function postingOptionsFor(viewer: Viewer): Promise<PostingOptions> {
  const all = managesAll(viewer);
  const mayPostSection = all || can(viewer.role, 'announcements.post_section');
  if (!mayPostSection) return { audiences: [], cohorts: [], sections: [] };

  const [cohorts, sections] = await Promise.all([
    all ? db.cohort.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }) : [],
    db.section.findMany({
      where: all ? {} : { teacherId: viewer.userId },
      orderBy: [{ course: { code: 'asc' } }, { label: 'asc' }],
      take: 500,
      select: { id: true, label: true, course: { select: { code: true, title: true } } },
    }),
  ]);
  return {
    audiences: all ? ['ALL', 'ROLE_STUDENT', 'ROLE_TEACHER', 'COHORT', 'SECTION'] : ['SECTION'],
    cohorts,
    sections: sections.map((s) => ({
      id: s.id,
      name: `${s.course.code} ${s.course.title} (${s.label})`,
    })),
  };
}

// ---------------------------------------------------------------------------------------------
// Dashboard (D-07, PRT-04). Built only from the other modules' public functions (`index.ts`), plus
// reading the shared Room and Section tables for the admin counts.
// ---------------------------------------------------------------------------------------------

export type DashboardDto =
  | components['schemas']['StudentDashboard']
  | components['schemas']['TeacherDashboard']
  | components['schemas']['AdminDashboard'];

const LATEST_ANNOUNCEMENTS = 5;
const PHNOM_PENH_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Today's date as YYYY-MM-DD in Cambodian time, whatever the server clock's zone is. */
export function todayInPhnomPenh(now: Date = new Date()): string {
  return new Date(now.getTime() + PHNOM_PENH_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Which dashboard a user gets follows their permissions, never their role name: whoever runs the
 * school (users or schedule) sees the admin one, whoever gives feedback the student one, and the
 * rest (people who teach) the teacher one.
 */
export type DashboardKind = DashboardDto['kind'];
export function dashboardKindFor(role: Role): DashboardKind {
  if (can(role, 'users.manage') || can(role, 'schedule.manage')) return 'admin';
  if (can(role, 'feedback.submit')) return 'student';
  return 'teacher';
}

export async function getDashboard(viewer: Viewer, now: Date = new Date()): Promise<DashboardDto> {
  const kind = dashboardKindFor(viewer.role);

  if (kind === 'admin') {
    const term = await getCurrentTerm();
    const [users, rooms, sections, conflicts, openForms] = await Promise.all([
      countUsers(),
      db.room.count({ where: { isActive: true } }),
      db.section.count({ where: term ? { termId: term.id } : {} }),
      term ? countOpenConflicts(term.id) : { conflictCount: 0, capacityWarningCount: 0 },
      term ? countOpenForms(term.id) : 0,
    ]);
    return {
      kind: 'admin',
      counts: { users: users.total, rooms, sections },
      conflictCount: conflicts.conflictCount,
      capacityWarningCount: conflicts.capacityWarningCount,
      openForms,
    };
  }

  const [todayClasses, announcements] = await Promise.all([
    getTodaySessions(viewer.userId, todayInPhnomPenh(now)),
    latestAnnouncementsFor(viewer.userId, LATEST_ANNOUNCEMENTS, now),
  ]);

  if (kind === 'student') {
    return {
      kind: 'student',
      todayClasses,
      announcements,
      pendingForms: await getPendingForms(viewer.userId),
    };
  }

  // Teacher: the feedback block only with feedback.view_own (the school may switch it off).
  return {
    kind: 'teacher',
    todayClasses,
    announcements,
    ...(can(viewer.role, 'feedback.view_own')
      ? { feedbackStatus: await getTeacherFeedbackStatus(viewer.userId) }
      : {}),
  };
}
