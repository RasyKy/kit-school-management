import type { PrismaClient } from '../../src/generated/prisma/client';

// Seed for the portal module (owner D, ticket D-04). See docs/seed-plan.md for the data to create.
// Called by prisma/seed.ts in this order: core, schedule, feedback, portal.
// Must be idempotent and use faker.seed(2026), @kit.example emails and dummy data only.
export async function seedPortal(prisma: PrismaClient): Promise<void> {
  void prisma;
  // TODO(D-04): 8 announcements covering every audience type
}
