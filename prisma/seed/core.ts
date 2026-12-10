import type { PrismaClient } from '../../src/generated/prisma/client';

// Seed for the core (platform) module (owner A, ticket A-03). See docs/seed-plan.md for the data to create.
// Called by prisma/seed.ts in this order: core, schedule, feedback, portal.
// Must be idempotent and use faker.seed(2026), @kit.example emails and dummy data only.
export async function seedCore(prisma: PrismaClient): Promise<void> {
  void prisma;
  // TODO(A-03): demo accounts, users, terms, cohorts
}
