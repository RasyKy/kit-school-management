import { resolveTestDatabaseUrl } from './test-env';

// Runs before every integration test file and before any of its imports, so the Prisma client in
// src/lib/db.ts connects to the test database and never to DATABASE_URL.
process.env.DATABASE_URL = resolveTestDatabaseUrl();

// src/lib/auth.ts reads these at import time. CI and .env normally provide them; the fallbacks keep
// the integration tests runnable on a machine that has only the two database URLs set.
process.env.BETTER_AUTH_URL ??= 'http://localhost:3000';
process.env.BETTER_AUTH_SECRET ??= 'test-only-secret-0123456789abcdef0123456789abcdef';
