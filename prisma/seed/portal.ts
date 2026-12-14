import { faker } from '@faker-js/faker';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { resolveSeedSize } from './core';

// Seed for the portal module (owner D, ticket D-04). See docs/seed-plan.md for the data to create.
// Called by prisma/seed.ts in this order: core, schedule, feedback, portal.
// Idempotent (an announcement with the same title and author is not created twice), faker.seed(2026),
// @kit.example accounts and dummy text only.
//
// docs/seed-plan.md, demo size (8): 1 pinned ALL, 1 expired, 1 ROLE_TEACHER, 2 COHORT, 2 SECTION,
// 1 ROLE_STUDENT. The 2 SECTION ones need classes, which the schedule seed (B-06) creates: until
// then they are skipped and the demo has 6. The demo student has already read the welcome post (PRT-13).

const LOAD_TOTAL = 30;
const day = (iso: string) => new Date(`${iso}T02:00:00.000Z`);

type Draft = {
  title: string;
  body: string;
  audience: 'ALL' | 'ROLE_STUDENT' | 'ROLE_TEACHER' | 'COHORT' | 'SECTION';
  authorId: string;
  cohortId?: string;
  sectionId?: string;
  pinned?: boolean;
  publishedAt: Date;
  expiresAt?: Date | null;
};

export async function seedPortal(prisma: PrismaClient): Promise<void> {
  faker.seed(2026);

  const [admin, demoTeacher, demoStudent] = await Promise.all([
    prisma.user.findUnique({ where: { email: 'admin@kit.example' }, select: { id: true } }),
    prisma.user.findUnique({ where: { email: 'teacher@kit.example' }, select: { id: true } }),
    prisma.user.findUnique({
      where: { email: 'student@kit.example' },
      select: { id: true, cohortMembership: { select: { cohortId: true } } },
    }),
  ]);
  if (!admin || !demoTeacher) {
    throw new Error(
      'seed portal: run the core seed first (admin@kit.example and teacher@kit.example are missing).',
    );
  }

  // The demo student's batch, and one more batch for "not mine" examples.
  const cohorts = await prisma.cohort.findMany({ orderBy: { name: 'asc' }, select: { id: true } });
  const myCohortId = demoStudent?.cohortMembership?.cohortId ?? cohorts[0]?.id;
  const otherCohortId = cohorts.find((c) => c.id !== myCohortId)?.id;

  // Classes, preferring the demo teacher's own (their announcements may only go to their classes).
  const sections = await prisma.section.findMany({
    orderBy: [{ teacherId: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      teacherId: true,
      course: { select: { code: true, title: true } },
      label: true,
    },
  });
  const ownFirst = [
    ...sections.filter((s) => s.teacherId === demoTeacher.id),
    ...sections.filter((s) => s.teacherId !== demoTeacher.id),
  ];

  const drafts: Draft[] = [
    {
      title: 'Welcome to the new term',
      body: 'Classes for **2026-27 Semester 1** have started.\n\n- Check your timetable in the portal\n- Give feedback on your classes when a form opens\n- Ask the academic office if something is missing',
      audience: 'ALL',
      authorId: admin.id,
      pinned: true,
      publishedAt: day('2026-12-01'),
    },
    {
      title: 'Library hours during the holidays',
      body: 'The library closes at 17:00 from 21 December to 3 January.',
      audience: 'ALL',
      authorId: admin.id,
      publishedAt: day('2026-11-20'),
      expiresAt: day('2026-11-30'), // already expired: must never show in lists
    },
    {
      title: 'Staff meeting on Friday',
      body: 'All teachers: please join the staff meeting on Friday at 16:00 in room B201. Bring your draft exam dates.',
      audience: 'ROLE_TEACHER',
      authorId: admin.id,
      publishedAt: day('2026-12-08'),
    },
    {
      title: 'Student ID cards',
      body: 'Collect your new student ID card at the academic office. Bring your **old card** if you have one.',
      audience: 'ROLE_STUDENT',
      authorId: admin.id,
      publishedAt: day('2026-12-04'),
      expiresAt: day('2027-06-30'),
    },
    ...(myCohortId
      ? [
          {
            title: 'Project showcase for your batch',
            body: 'Your batch presents its projects on the last Friday of the term. Teams of up to four.',
            audience: 'COHORT' as const,
            authorId: admin.id,
            cohortId: myCohortId,
            publishedAt: day('2026-12-05'),
          },
        ]
      : []),
    ...(otherCohortId
      ? [
          {
            title: 'Internship briefing',
            body: 'The internship briefing for your batch is next Tuesday at 10:00 in the main hall.',
            audience: 'COHORT' as const,
            authorId: admin.id,
            cohortId: otherCohortId,
            publishedAt: day('2026-12-06'),
          },
        ]
      : []),
    ...ownFirst.slice(0, 2).map((section, i): Draft => ({
      title: i === 0 ? 'Bring your laptops on Monday' : 'Reading for next class',
      body:
        i === 0
          ? `Class ${section.course.code}-${section.label}: we start the lab on Monday. Bring your laptop and charger.`
          : `Class ${section.course.code}-${section.label}: please read chapter 3 before we meet again.`,
      audience: 'SECTION',
      authorId: section.teacherId,
      sectionId: section.id,
      publishedAt: day(i === 0 ? '2026-12-09' : '2026-12-10'),
    })),
  ];

  // Load size: top up to the planned total with varied text, cycling through the audiences.
  if (resolveSeedSize() === 'load') {
    const cycle: Draft['audience'][] = ['ALL', 'ROLE_STUDENT', 'ROLE_TEACHER', 'COHORT', 'SECTION'];
    for (let i = 0; drafts.length < LOAD_TOTAL && i < 1000; i += 1) {
      const audience = cycle[i % cycle.length]!;
      const section = ownFirst[i % Math.max(1, ownFirst.length)];
      if (audience === 'SECTION' && !section) continue;
      if (audience === 'COHORT' && !cohorts.length) continue;
      drafts.push({
        title: `${faker.lorem.words({ min: 2, max: 5 })} (${i + 1})`,
        body: faker.lorem.paragraph(),
        audience,
        authorId: audience === 'SECTION' ? section!.teacherId : admin.id,
        cohortId: audience === 'COHORT' ? cohorts[i % cohorts.length]!.id : undefined,
        sectionId: audience === 'SECTION' ? section!.id : undefined,
        publishedAt: day('2026-11-15'),
      });
    }
  }

  let created = 0;
  for (const draft of drafts) {
    const exists = await prisma.announcement.findFirst({
      where: { title: draft.title, authorId: draft.authorId },
      select: { id: true },
    });
    if (exists) continue;
    await prisma.announcement.create({
      data: {
        authorId: draft.authorId,
        title: draft.title,
        body: draft.body,
        audience: draft.audience,
        cohortId: draft.cohortId ?? null,
        sectionId: draft.sectionId ?? null,
        pinned: draft.pinned ?? false,
        publishedAt: draft.publishedAt,
        expiresAt: draft.expiresAt ?? null,
      },
    });
    created += 1;
  }
  if (!ownFirst.length) {
    console.log(
      'seed portal: no classes yet, so the 2 SECTION announcements were skipped (B-06 creates them).',
    );
  }
  void created;

  // PRT-13: so the demo shows both states, the demo student has already opened the welcome post and
  // has the rest to read.
  const welcome = await prisma.announcement.findFirst({
    where: { title: 'Welcome to the new term', authorId: admin.id },
    select: { id: true },
  });
  if (welcome && demoStudent) {
    await prisma.announcementRead.upsert({
      where: { announcementId_userId: { announcementId: welcome.id, userId: demoStudent.id } },
      create: { announcementId: welcome.id, userId: demoStudent.id },
      update: {},
    });
  }
}
