import { db } from '@/lib/db';

// Liveness and DB status for the Docker health check (docs/openapi.yaml, GET /health).
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ status: 'ok', db: 'ok' });
  } catch {
    return Response.json({ status: 'error', db: 'error' }, { status: 503 });
  }
}
