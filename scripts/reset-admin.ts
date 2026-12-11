import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { hashPassword } from 'better-auth/crypto';
import { PrismaClient } from '../src/generated/prisma/client';
import { throttleKey } from '../src/lib/auth-throttle-rules';
import { generateTemporaryPassword } from '../src/lib/passwords';

// Rescue for "we lost the only administrator's password". Run on the server, on demand:
//   docker compose exec app npx tsx scripts/reset-admin.ts admin@school.example
// Whoever can run this already controls the server and the database, so it adds no new access.
// It only works for an existing ADMIN account: it makes it active, gives it a new temporary password
// (printed once, must be changed at first sign-in), signs it out everywhere and clears any lockout.
// It never creates users and never touches anyone else.

export async function resetAdmin(
  prisma: PrismaClient,
  rawEmail: string,
): Promise<{ email: string; temporaryPassword: string }> {
  const email = rawEmail.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, role: true },
  });
  if (!user) throw new Error(`No user has the email ${email}.`);
  if (user.role !== 'ADMIN') {
    throw new Error(
      `${email} is not an administrator. Ask an administrator to change their role, or reset an administrator instead.`,
    );
  }

  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);
  await prisma.$transaction(async (tx) => {
    const updated = await tx.account.updateMany({
      where: { userId: user.id, providerId: 'credential' },
      data: { password: passwordHash },
    });
    if (updated.count === 0) {
      await tx.account.create({
        data: {
          userId: user.id,
          accountId: user.id,
          providerId: 'credential',
          password: passwordHash,
        },
      });
    }
    await tx.user.update({
      where: { id: user.id },
      data: { isActive: true, mustChangePassword: true },
    });
    await tx.session.deleteMany({ where: { userId: user.id } });
    await tx.loginThrottle.deleteMany({ where: { key: throttleKey(email) } });
  });
  return { email, temporaryPassword };
}

async function main(): Promise<void> {
  const email = process.argv[2];
  if (!email) {
    throw new Error('Usage: npx tsx scripts/reset-admin.ts <administrator email>');
  }
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set.');
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  try {
    const result = await resetAdmin(prisma, email);
    console.log(`Administrator ${result.email} was reset. Sign in with this temporary password:`);
    console.log(`\n    ${result.temporaryPassword}\n`);
    console.log('It is shown only now. You will be asked to choose a new password at sign-in.');
  } finally {
    await prisma.$disconnect();
  }
}

// Only when run directly (`tsx scripts/reset-admin.ts`), not when a test imports it.
if (typeof require !== 'undefined' && require.main === module) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
