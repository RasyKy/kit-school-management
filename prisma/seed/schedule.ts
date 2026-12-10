import type { PrismaClient } from '../../src/generated/prisma/client';

// Seed for the schedule module (owner B, ticket B-06). See docs/seed-plan.md for the data to create.
// Called by prisma/seed.ts in this order: core, schedule, feedback, portal.
// Must be idempotent and use faker.seed(2026), @kit.example emails and dummy data only.
export async function seedSchedule(prisma: PrismaClient): Promise<void> {
  void prisma;
  // TODO(B-06): rooms, courses, sections, sessions via the greedy slot finder
}
