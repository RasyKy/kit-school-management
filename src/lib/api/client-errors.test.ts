import { describe, expect, it } from 'vitest';
import { apiErrorCode, apiErrorMessage, apiFieldErrors } from '@/lib/api/client-errors';

const body = {
  error: {
    code: 'VALIDATION',
    message: 'Request validation failed.',
    details: {
      fieldErrors: { email: ['Enter a valid email address.', 'second'], role: [] },
      formErrors: [],
    },
  },
};

describe('API error helpers (PRT-05)', () => {
  it('PRT-05 apiFieldErrors keeps the first message of each field', () => {
    expect(apiFieldErrors(body)).toEqual({ email: 'Enter a valid email address.' });
  });

  it('PRT-05 apiFieldErrors returns an empty map for anything that is not a field error body', () => {
    for (const value of [
      null,
      undefined,
      'x',
      42,
      {},
      { error: {} },
      { error: { details: {} } },
      { error: { details: { fieldErrors: 'no' } } },
    ]) {
      expect(apiFieldErrors(value)).toEqual({});
    }
  });

  it('PRT-05 apiErrorMessage and apiErrorCode read the plain fields or return null', () => {
    expect(apiErrorMessage(body)).toBe('Request validation failed.');
    expect(apiErrorCode(body)).toBe('VALIDATION');
    expect(apiErrorMessage({ error: { message: '' } })).toBeNull();
    expect(apiErrorMessage(null)).toBeNull();
    expect(apiErrorCode({})).toBeNull();
  });
});
