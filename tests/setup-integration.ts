import { resolveTestDatabaseUrl } from './test-env';

// Runs before every integration test file and before any of its imports, so the Prisma client in
// src/lib/db.ts connects to the test database and never to DATABASE_URL.
process.env.DATABASE_URL = resolveTestDatabaseUrl();
