import { ZodError } from 'zod';
import { ApiError, ERROR_STATUS, type ErrorCode } from '@/lib/api/errors';

// Response shapes from docs/openapi.yaml: { data }, list { data, page, pageSize, total },
// error { error: { code, message, details? } }.

export type PageMeta = { page: number; pageSize: number; total: number };

export function ok<T>(data: T): Response {
  return Response.json({ data });
}

export function created<T>(data: T): Response {
  return Response.json({ data }, { status: 201 });
}

export function list<T>(data: T[], meta: PageMeta): Response {
  return Response.json({ data, page: meta.page, pageSize: meta.pageSize, total: meta.total });
}

export function errorResponse(
  code: ErrorCode,
  message: string,
  details?: Record<string, unknown>,
): Response {
  const error = details === undefined ? { code, message } : { code, message, details };
  return Response.json({ error }, { status: ERROR_STATUS[code] });
}

/** Zod issues reduced to path, message and code. The submitted value is never echoed back. */
function zodDetails(err: ZodError): Record<string, unknown> {
  return {
    issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message, code: i.code })),
  };
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** Wrap a route handler so a thrown ApiError or ZodError becomes the standard error response. */
export function withErrors<C = unknown>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      if (err instanceof ApiError) {
        return errorResponse(err.code, err.message, err.details);
      }
      if (err instanceof ZodError) {
        return errorResponse('VALIDATION', 'Request validation failed.', zodDetails(err));
      }
      // Log the error type only: messages and stacks can contain request data (feedback is anonymous).
      console.error('Unhandled API error:', err instanceof Error ? err.name : typeof err);
      return errorResponse('INTERNAL', 'Something went wrong.');
    }
  };
}
