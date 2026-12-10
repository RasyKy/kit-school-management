import { beforeEach, describe, expect, it, vi } from 'vitest';

const queryRaw = vi.hoisted(() => vi.fn());
vi.mock('@/lib/db', () => ({ db: { $queryRaw: queryRaw } }));

import { GET } from '@/app/api/health/route';

beforeEach(() => {
  queryRaw.mockReset();
});

describe('GET /api/health', () => {
  it('NFR-16 returns { status: ok, db: ok } when SELECT 1 works', async () => {
    queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok', db: 'ok' });
  });

  it('NFR-16 returns 503 when the database is unreachable', async () => {
    queryRaw.mockImplementation(() => {
      throw new Error('connection refused');
    });
    const res = await GET();
    expect(res.status).toBe(503);
  });
});
