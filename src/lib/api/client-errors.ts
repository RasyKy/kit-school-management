// Reading an API error body in the browser. The body is { error: { code, message, details? } } and a
// validation or conflict error carries details.fieldErrors: a map from field name to messages
// (docs/openapi.yaml). Forms show the first message under each field.

type ErrorBody = {
  error?: {
    code?: unknown;
    message?: unknown;
    details?: { fieldErrors?: unknown };
  };
};

export function apiFieldErrors(body: unknown): Record<string, string> {
  const fieldErrors = (body as ErrorBody | null | undefined)?.error?.details?.fieldErrors;
  const out: Record<string, string> = {};
  if (typeof fieldErrors !== 'object' || fieldErrors === null) return out;
  for (const [field, messages] of Object.entries(fieldErrors)) {
    const first = Array.isArray(messages) ? messages[0] : undefined;
    if (typeof first === 'string') out[field] = first;
  }
  return out;
}

/** The error's own message when it is a plain sentence meant for people (409 rules), else null. */
export function apiErrorMessage(body: unknown): string | null {
  const message = (body as ErrorBody | null | undefined)?.error?.message;
  return typeof message === 'string' && message.length > 0 ? message : null;
}

export function apiErrorCode(body: unknown): string | null {
  const code = (body as ErrorBody | null | undefined)?.error?.code;
  return typeof code === 'string' ? code : null;
}
