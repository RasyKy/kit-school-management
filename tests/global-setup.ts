import { execSync } from 'node:child_process';
import { resolveTestDatabaseUrl } from './test-env';

// Runs once per `vitest run`, before any integration test: rebuild the test database from the
// migrations (no seed; tests build their own data with tests/factories.ts).
export default function setup(): void {
  const testUrl = resolveTestDatabaseUrl();
  execSync('npx prisma migrate reset --force', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: testUrl },
  });
}
