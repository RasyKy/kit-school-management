import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getValidSession = vi.hoisted(() => vi.fn());
vi.mock('@/lib/session', () => ({ getValidSession }));

import { isPublicPath, proxy } from '@/proxy';

const request = (path: string) => new NextRequest(`http://localhost:3000${path}`);
const signedIn = (mustChangePassword = false) =>
  getValidSession.mockResolvedValue({ userId: 'u1', role: 'STUDENT', mustChangePassword });

beforeEach(() => {
  getValidSession.mockReset();
  getValidSession.mockResolvedValue(null);
});

describe('isPublicPath', () => {
  it('PRT-01 only the home, login and logout pages are public', () => {
    expect(isPublicPath('/')).toBe(true);
    expect(isPublicPath('/login')).toBe(true);
    expect(isPublicPath('/logout')).toBe(true);
    for (const path of [
      '/dashboard',
      '/admin/users',
      '/schedule',
      '/change-password',
      '/login/x',
    ]) {
      expect(isPublicPath(path), path).toBe(false);
    }
  });
});

describe('proxy', () => {
  it('PRT-02 sends a signed-out visitor to /login and remembers the page', async () => {
    const res = await proxy(request('/schedule?week=3'));
    expect(res.status).toBe(307);
    const location = new URL(res.headers.get('location')!);
    expect(location.pathname).toBe('/login');
    expect(location.searchParams.get('next')).toBe('/schedule?week=3');
  });

  it('PRT-02 marks the redirect and protected pages no-store, so the back button cannot show them', async () => {
    expect((await proxy(request('/dashboard'))).headers.get('cache-control')).toBe('no-store');
    signedIn();
    expect((await proxy(request('/dashboard'))).headers.get('cache-control')).toBe('no-store');
  });

  it('PRT-01 lets a user with a valid session through', async () => {
    signedIn();
    const res = await proxy(request('/admin/users'));
    expect(res.status).toBe(200);
    expect(res.headers.get('location')).toBeNull();
  });

  it('PRT-01 a stale cookie (no valid session) is treated as signed out', async () => {
    getValidSession.mockResolvedValue(null);
    const res = await proxy(request('/dashboard'));
    expect(new URL(res.headers.get('location')!).pathname).toBe('/login');
  });

  it('PRT-01 serves /login without a session, and not from cache, without checking the session', async () => {
    const res = await proxy(request('/login'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(getValidSession).not.toHaveBeenCalled();
  });

  it('PRT-01 serves the public home page without a session', async () => {
    const res = await proxy(request('/'));
    expect(res.status).toBe(200);
    expect(res.headers.get('location')).toBeNull();
  });

  it('PRT-03 redirects a user who must change the password to /change-password from any page', async () => {
    signedIn(true);
    for (const path of ['/dashboard', '/admin/users', '/schedule?week=1']) {
      const res = await proxy(request(path));
      expect(res.status, path).toBe(307);
      expect(new URL(res.headers.get('location')!).pathname).toBe('/change-password');
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
  });

  it('PRT-03 lets that user stay on /change-password (no redirect loop)', async () => {
    signedIn(true);
    const res = await proxy(request('/change-password'));
    expect(res.status).toBe(200);
    expect(res.headers.get('location')).toBeNull();
  });

  it('PRT-03 a user without the flag can open /change-password voluntarily', async () => {
    signedIn(false);
    const res = await proxy(request('/change-password'));
    expect(res.status).toBe(200);
  });

  it('PRT-03 a signed-out visitor to /change-password goes to /login first', async () => {
    const res = await proxy(request('/change-password'));
    const location = new URL(res.headers.get('location')!);
    expect(location.pathname).toBe('/login');
    expect(location.searchParams.get('next')).toBe('/change-password');
  });
});
