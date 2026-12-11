import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiError, ERROR_STATUS, type ErrorCode } from '@/lib/api/errors';
import { created, errorResponse, list, ok, withErrors } from '@/lib/api/respond';

const req = new Request('http://localhost:3000/api/v1/anything', { method: 'POST' });

describe('success helpers', () => {
  it('ok wraps data in { data } with 200', async () => {
    const res = ok({ id: 'a' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { id: 'a' } });
  });

  it('created returns 201', async () => {
    const res = created({ id: 'a' });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ data: { id: 'a' } });
  });

  it('list adds page, pageSize and total', async () => {
    const res = list([{ id: 'a' }], { page: 2, pageSize: 25, total: 26 });
    expect(await res.json()).toEqual({ data: [{ id: 'a' }], page: 2, pageSize: 25, total: 26 });
  });
});

describe('errorResponse', () => {
  const codes = Object.keys(ERROR_STATUS) as ErrorCode[];

  it('covers exactly the seven openapi error codes', () => {
    expect(codes.sort()).toEqual(
      [
        'CONFLICT',
        'FORBIDDEN',
        'INTERNAL',
        'NOT_FOUND',
        'RATE_LIMITED',
        'UNAUTHENTICATED',
        'VALIDATION',
      ].sort(),
    );
  });

  it('maps each code to its status and omits details when absent', async () => {
    const expected = {
      VALIDATION: 400,
      UNAUTHENTICATED: 401,
      FORBIDDEN: 403,
      NOT_FOUND: 404,
      CONFLICT: 409,
      RATE_LIMITED: 429,
      INTERNAL: 500,
    };
    for (const code of codes) {
      const res = errorResponse(code, 'msg');
      expect(res.status).toBe(expected[code]);
      expect(await res.json()).toEqual({ error: { code, message: 'msg' } });
    }
  });

  it('includes details when given', async () => {
    const res = errorResponse('CONFLICT', 'clash', { conflicts: [] });
    expect(await res.json()).toEqual({
      error: { code: 'CONFLICT', message: 'clash', details: { conflicts: [] } },
    });
  });
});

describe('withErrors', () => {
  it('passes a normal response through', async () => {
    const res = await withErrors(async () => ok({ fine: true }))(req, undefined);
    expect(res.status).toBe(200);
  });

  it('turns ApiError into the standard error body', async () => {
    const handler = withErrors(async () => {
      throw new ApiError('NOT_FOUND', 'No such room.', { id: 'r1' });
    });
    const res = await handler(req, undefined);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: { code: 'NOT_FOUND', message: 'No such room.', details: { id: 'r1' } },
    });
  });

  it('turns ZodError into 400 VALIDATION without echoing the submitted value', async () => {
    const schema = z.object({ title: z.string().max(5) }).strict();
    const handler = withErrors(async () => {
      schema.parse({ title: 'super-secret-value', extra: 1 });
      return ok(null);
    });
    const res = await handler(req, undefined);
    const text = await res.text();
    expect(res.status).toBe(400);
    expect(JSON.parse(text).error.code).toBe('VALIDATION');
    expect(JSON.parse(text).error.details.fieldErrors).toMatchObject({ title: expect.any(Array) });
    expect(JSON.parse(text).error.details.formErrors).toEqual(expect.any(Array));
    expect(text).not.toContain('super-secret-value');
  });

  it('turns unknown errors into 500 INTERNAL without leaking the message', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const handler = withErrors(async () => {
      throw new Error('password=hunter2');
    });
    const res = await handler(req, undefined);
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(JSON.parse(text).error.code).toBe('INTERNAL');
    expect(text).not.toContain('hunter2');
    expect(JSON.stringify(spy.mock.calls)).not.toContain('hunter2');
    spy.mockRestore();
  });
});
