import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@/lib/auth';
import { reshapeAuthError } from '@/lib/api/auth-errors';

const handlers = toNextJsHandler(auth);

// Better Auth failures are reshaped to the openapi error body: { error: { code, message } }.
export async function GET(req: Request): Promise<Response> {
  return reshapeAuthError(await handlers.GET(req));
}

export async function POST(req: Request): Promise<Response> {
  return reshapeAuthError(await handlers.POST(req));
}
