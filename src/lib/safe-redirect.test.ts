import { describe, expect, it } from 'vitest';
import { DEFAULT_AFTER_LOGIN_PATH, safeNextPath } from '@/lib/safe-redirect';

describe('safeNextPath', () => {
  it('PRT-01 keeps a normal site path, with its query string', () => {
    expect(safeNextPath('/schedule')).toBe('/schedule');
    expect(safeNextPath('/feedback?term=2026')).toBe('/feedback?term=2026');
    expect(safeNextPath('/admin/rooms#top')).toBe('/admin/rooms#top');
  });

  it('PRT-01 falls back to the dashboard when there is no usable value', () => {
    for (const value of [undefined, null, '', 42, ['/a', '/b']]) {
      expect(safeNextPath(value)).toBe(DEFAULT_AFTER_LOGIN_PATH);
    }
  });

  it('PRT-01 rejects other origins and scheme-relative URLs (open redirect)', () => {
    for (const value of [
      'https://evil.example/steal',
      'http://evil.example',
      '//evil.example',
      '//evil.example/path',
      '/\\evil.example',
      '\\\\evil.example',
      'javascript:alert(1)',
      'dashboard',
      'evil.example/dashboard',
    ]) {
      expect(safeNextPath(value), value).toBe(DEFAULT_AFTER_LOGIN_PATH);
    }
  });

  it('PRT-01 rejects control characters', () => {
    expect(safeNextPath('/ok\r\nSet-Cookie: a=b')).toBe(DEFAULT_AFTER_LOGIN_PATH);
    expect(safeNextPath('/ok\u0000')).toBe(DEFAULT_AFTER_LOGIN_PATH);
  });

  it('PRT-01 never returns to the login or logout pages', () => {
    expect(safeNextPath('/login')).toBe(DEFAULT_AFTER_LOGIN_PATH);
    expect(safeNextPath('/login?next=/x')).toBe(DEFAULT_AFTER_LOGIN_PATH);
    expect(safeNextPath('/logout')).toBe(DEFAULT_AFTER_LOGIN_PATH);
  });

  it('PRT-01 allows a path that merely starts with the same letters', () => {
    expect(safeNextPath('/login-help')).toBe('/login-help');
  });
});
