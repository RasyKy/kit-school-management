import { z, ZodError } from 'zod';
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

/** Stops browsers and proxies from storing the response. Use it on anything that carries a secret. */
export function noStore(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store');
  return response;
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

/**
 * openapi "Validation": details.fieldErrors maps each field to its messages (formErrors holds the
 * ones not tied to a field). Only messages are returned, never the submitted values.
 */
function zodDetails(err: ZodError): Record<string, unknown> {
  return { ...z.flattenError(err) };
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
