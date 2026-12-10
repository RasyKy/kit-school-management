import { describe, expect, it } from 'vitest';
import { errorCodeForStatus, reshapeAuthError } from '@/lib/api/auth-errors';

function json(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { 'content-type': 'application/json', ...init.headers },
  });
}

describe('errorCodeForStatus', () => {
  it('PRT-01 maps statuses to the openapi error codes', () => {
    expect(errorCodeForStatus(400)).toBe('VALIDATION');
    expect(errorCodeForStatus(401)).toBe('UNAUTHENTICATED');
    expect(errorCodeForStatus(403)).toBe('FORBIDDEN');
    expect(errorCodeForStatus(404)).toBe('NOT_FOUND');
    expect(errorCodeForStatus(409)).toBe('CONFLICT');
    expect(errorCodeForStatus(429)).toBe('RATE_LIMITED');
    expect(errorCodeForStatus(500)).toBe('INTERNAL');
  });
});

describe('reshapeAuthError', () => {
  it('PRT-01 turns a Better Auth 401 into { error: { code, message } } and keeps the reason', async () => {
    const res = await reshapeAuthError(
      json(
        { message: 'Invalid email or password', code: 'INVALID_EMAIL_OR_PASSWORD' },
        { status: 401 },
      ),
    );
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Invalid email or password',
        details: { reason: 'INVALID_EMAIL_OR_PASSWORD' },
      },
    });
  });

  it('PRT-01 turns a 429 into RATE_LIMITED and keeps Retry-After and cookies', async () => {
    const headers = new Headers({ 'content-type': 'application/json', 'retry-after': '60' });
    headers.append('set-cookie', 'a=1; Path=/');
    const res = await reshapeAuthError(
      new Response(JSON.stringify({ message: 'Too many attempts. Try again later.' }), {
        status: 429,
        headers,
      }),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('60');
    expect(res.headers.get('set-cookie')).toContain('a=1');
    expect(res.headers.get('content-length')).toBeNull();
    expect(await res.json()).toEqual({
      error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again later.' },
    });
  });

  it('PRT-01 falls back to a generic message when there is none', async () => {
    const res = await reshapeAuthError(json({}, { status: 500 }));
    expect(await res.json()).toEqual({ error: { code: 'INTERNAL', message: 'Request failed.' } });
  });

  it('PRT-02 passes success responses through untouched', async () => {
    const ok = json({ ok: true });
    expect(await reshapeAuthError(ok)).toBe(ok);
  });

  it('PRT-01 passes non-JSON and already-shaped errors through untouched', async () => {
    const html = new Response('<p>no</p>', {
      status: 500,
      headers: { 'content-type': 'text/html' },
    });
    expect(await reshapeAuthError(html)).toBe(html);
    const shaped = json({ error: { code: 'FORBIDDEN', message: 'x' } }, { status: 403 });
    expect(await reshapeAuthError(shaped)).toBe(shaped);
  });
});
