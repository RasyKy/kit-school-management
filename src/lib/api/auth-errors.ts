import { ERROR_STATUS, type ErrorCode } from '@/lib/api/errors';

// Better Auth answers failures with { message, code }. docs/openapi.yaml says every error is
// { error: { code, message, details? } }, so the /api/auth route passes its responses through here.

const CODE_BY_STATUS: Record<number, ErrorCode> = {
  400: 'VALIDATION',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'VALIDATION',
  429: 'RATE_LIMITED',
};

export function errorCodeForStatus(status: number): ErrorCode {
  return CODE_BY_STATUS[status] ?? 'INTERNAL';
}

/** Leaves success, non-JSON and already-shaped responses alone; reshapes Better Auth errors. */
export async function reshapeAuthError(response: Response): Promise<Response> {
  if (response.status < 400) return response;
  if (!response.headers.get('content-type')?.includes('application/json')) return response;

  let body: unknown;
  try {
    body = await response.clone().json();
  } catch {
    return response;
  }
  if (typeof body !== 'object' || body === null || 'error' in body) return response;

  const { message, code } = body as { message?: unknown; code?: unknown };
  const errorCode = errorCodeForStatus(response.status);
  const error: { code: ErrorCode; message: string; details?: { reason: string } } = {
    code: errorCode,
    message: typeof message === 'string' && message ? message : 'Request failed.',
  };
  // Better Auth's own code (for example INVALID_EMAIL_OR_PASSWORD) is kept as a machine-readable reason.
  if (typeof code === 'string') error.details = { reason: code };

  // Keep status and every header (Set-Cookie, Retry-After); the body length changes, so drop it.
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.set('content-type', 'application/json');
  return new Response(JSON.stringify({ error }), {
    status: response.status || ERROR_STATUS[errorCode],
    statusText: response.statusText,
    headers,
  });
}
