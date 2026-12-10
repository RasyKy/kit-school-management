import type { PrismaClient } from '../../src/generated/prisma/client';

// Seed for the feedback module (owner C, ticket C-03). See docs/seed-plan.md for the data to create.
// Called by prisma/seed.ts in this order: core, schedule, feedback, portal.
// Must be idempotent and use faker.seed(2026), @kit.example emails and dummy data only.
export async function seedFeedback(prisma: PrismaClient): Promise<void> {
  void prisma;
  // TODO(C-03): feedback template, forms and responses
}
