// Runs `prisma generate` after `npm ci` so a fresh clone and CI get the Prisma client.
//
// prisma.config.ts (frozen) reads env("DATABASE_URL"), which throws when it is unset, and a fresh
// clone has no .env yet. `prisma generate` never connects to a database, so a placeholder is enough
// when no real URL is configured. Real commands (migrate, seed, dev) still use your own .env.
import { spawnSync } from 'node:child_process';

const env = { ...process.env };
env.DATABASE_URL ||= 'postgresql://placeholder:placeholder@localhost:5432/placeholder';

const result = spawnSync('prisma generate', { stdio: 'inherit', env, shell: true });
process.exit(result.status ?? 1);
