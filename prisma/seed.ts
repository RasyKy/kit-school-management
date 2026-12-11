import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { seedCore } from './seed/core';
import { seedFeedback } from './seed/feedback';
import { seedPortal } from './seed/portal';
import { seedSchedule } from './seed/schedule';
import { wipeAllTables } from './seed/wipe';

// Seed orchestrator (owner A). Each module owns its own seed file; the order matters because
// later seeds read rows the earlier ones created. Run it with `npm run db:seed` or `npm run db:reset`.

function assertSafeToSeed(): void {
  if (process.env.NODE_ENV === 'production' && process.env.SEED_ALLOW_PROD !== 'true') {
    throw new Error(
      'Refusing to seed: NODE_ENV=production. Set SEED_ALLOW_PROD=true only if you really mean it (the seed wipes data).',
    );
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
  }
}

async function main(): Promise<void> {
  assertSafeToSeed();
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  try {
    // docs/seed-plan.md: the seed wipes and recreates all rows, so every run starts from empty tables.
    console.log('seed: wipe');
    await wipeAllTables(prisma);

    const steps = [
      ['core', seedCore],
      ['schedule', seedSchedule],
      ['feedback', seedFeedback],
      ['portal', seedPortal],
    ] as const;
    for (const [name, run] of steps) {
      console.log(`seed: ${name}`);
      await run(prisma);
    }
    console.log('seed: done');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
