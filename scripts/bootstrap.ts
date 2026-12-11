import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { PrismaPg } from '@prisma/adapter-pg';
import { hashPassword } from 'better-auth/crypto';
import { z } from 'zod';
import { PrismaClient } from '../src/generated/prisma/client';
import { generateTemporaryPassword } from '../src/lib/passwords';

// Runs every time the container starts, after the migrations, before the app (see the Dockerfile).
// It only ever acts on a database with NO users, so restarting, redeploying or running it twice can
// never wipe or overwrite anything:
//   SEED_DEMO=true         load the demo data (people, terms, cohorts) for a showcase
//   FIRST_ADMIN_EMAIL=...  create the one administrator a real deployment starts with. Its temporary
//                          password is printed once in the container log; it must be changed at first sign-in.
// With neither set, an empty database stays empty and the log says how to get a first admin.

export type BootstrapEnv = {
  SEED_DEMO?: string;
  FIRST_ADMIN_EMAIL?: string;
  FIRST_ADMIN_NAME?: string;
};

export type BootstrapResult =
  | { action: 'none'; reason: 'has-users' | 'nothing-configured' }
  | { action: 'seeded-demo' }
  | { action: 'created-admin'; email: string; temporaryPassword: string };

/** `prisma` is passed in so tests can use the test database; `loadDemo` so they need not run the seed. */
export async function bootstrap(
  prisma: PrismaClient,
  env: BootstrapEnv,
  loadDemo: () => Promise<void>,
): Promise<BootstrapResult> {
  if ((await prisma.user.count()) > 0) return { action: 'none', reason: 'has-users' };

  if (env.SEED_DEMO === 'true') {
    await loadDemo();
    return { action: 'seeded-demo' };
  }

  const rawEmail = env.FIRST_ADMIN_EMAIL?.trim();
  if (!rawEmail) return { action: 'none', reason: 'nothing-configured' };
  const email = z.email().safeParse(rawEmail.toLowerCase());
  if (!email.success) {
    throw new Error(`FIRST_ADMIN_EMAIL "${rawEmail}" is not a valid email address.`);
  }

  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);
  const name = env.FIRST_ADMIN_NAME?.trim() || 'Administrator';
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name,
        email: email.data,
        role: 'ADMIN',
        mustChangePassword: true,
        isActive: true,
        emailVerified: true,
      },
      select: { id: true },
    });
    await tx.account.create({
      data: {
        userId: user.id,
        accountId: user.id,
        providerId: 'credential',
        password: passwordHash,
      },
    });
  });
  return { action: 'created-admin', email: email.data, temporaryPassword };
}

function banner(lines: string[]): string {
  const width = Math.max(...lines.map((l) => l.length));
  const bar = '='.repeat(width + 4);
  return [bar, ...lines.map((l) => `| ${l.padEnd(width)} |`), bar].join('\n');
}

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set.');
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  try {
    const env: BootstrapEnv = {
      SEED_DEMO: process.env.SEED_DEMO,
      FIRST_ADMIN_EMAIL: process.env.FIRST_ADMIN_EMAIL,
      FIRST_ADMIN_NAME: process.env.FIRST_ADMIN_NAME,
    };
    const result = await bootstrap(prisma, env, async () => {
      // The seed wipes tables first, which is safe here because there are no users at all.
      execFileSync('npx', ['prisma', 'db', 'seed'], {
        stdio: 'inherit',
        env: { ...process.env, SEED_ALLOW_PROD: 'true' },
      });
    });

    if (result.action === 'created-admin') {
      console.log(
        banner([
          'FIRST ADMINISTRATOR CREATED',
          `Email:              ${result.email}`,
          `Temporary password: ${result.temporaryPassword}`,
          'Shown once. Sign in and choose a new password. It is not stored anywhere else.',
        ]),
      );
    } else if (result.action === 'seeded-demo') {
      console.log('bootstrap: demo data loaded (SEED_DEMO=true). Demo logins are in the README.');
    } else if (result.reason === 'nothing-configured') {
      console.log(
        'bootstrap: the database has no users and no way to sign in. Set FIRST_ADMIN_EMAIL (a real deployment) or SEED_DEMO=true (a showcase), then restart.',
      );
    } else {
      console.log('bootstrap: users already exist, nothing to do.');
    }
  } finally {
    await prisma.$disconnect();
  }
}

// Only when run directly (`tsx scripts/bootstrap.ts`), not when a test imports it.
if (typeof require !== 'undefined' && require.main === module) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
