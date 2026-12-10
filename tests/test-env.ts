import 'dotenv/config';

/**
 * The integration tests wipe their database, so they only ever run against TEST_DATABASE_URL.
 * Throws when it is missing or equal to DATABASE_URL (your dev data would be erased).
 */
export function resolveTestDatabaseUrl(): string {
  const testUrl = process.env.TEST_DATABASE_URL;
  if (!testUrl) {
    throw new Error(
      'TEST_DATABASE_URL is not set. Add your Neon "test" branch (or local kit_test) URL to .env.',
    );
  }
  if (testUrl === process.env.DATABASE_URL) {
    throw new Error(
      'TEST_DATABASE_URL must differ from DATABASE_URL: integration tests reset the test database on every run.',
    );
  }
  return testUrl;
}
