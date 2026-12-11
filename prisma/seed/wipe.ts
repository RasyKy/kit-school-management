import type { PrismaClient } from '../../src/generated/prisma/client';

// docs/seed-plan.md: "the seed wipes and recreates all rows". Called once by prisma/seed.ts before
// any module seed runs, so the module seeds can assume empty tables. Keeps the migrations table.
export async function wipeAllTables(prisma: PrismaClient): Promise<void> {
  const rows = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (rows.length === 0) return;
  const tables = rows.map((r) => `"public"."${r.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
}
