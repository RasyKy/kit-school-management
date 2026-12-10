import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolveTestDatabaseUrl } from './test-env';

const saved = { dev: process.env.DATABASE_URL, test: process.env.TEST_DATABASE_URL };

function restore(key: 'DATABASE_URL' | 'TEST_DATABASE_URL', value: string | undefined) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

beforeEach(() => {
  process.env.DATABASE_URL = 'postgresql://x:y@localhost:5432/dev';
});
afterEach(() => {
  restore('DATABASE_URL', saved.dev);
  restore('TEST_DATABASE_URL', saved.test);
});

describe('resolveTestDatabaseUrl', () => {
  it('throws when TEST_DATABASE_URL is missing', () => {
    delete process.env.TEST_DATABASE_URL;
    expect(() => resolveTestDatabaseUrl()).toThrow(/TEST_DATABASE_URL is not set/);
  });

  it('throws when TEST_DATABASE_URL equals DATABASE_URL', () => {
    process.env.TEST_DATABASE_URL = process.env.DATABASE_URL;
    expect(() => resolveTestDatabaseUrl()).toThrow(/must differ from DATABASE_URL/);
  });

  it('returns the test URL when it is set and different', () => {
    process.env.TEST_DATABASE_URL = 'postgresql://x:y@localhost:5432/test';
    expect(resolveTestDatabaseUrl()).toBe('postgresql://x:y@localhost:5432/test');
  });
});
