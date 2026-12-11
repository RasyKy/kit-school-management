import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { isPublicPath, proxy } from '@/proxy';

const request = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost:3000${path}`, cookie ? { headers: { cookie } } : undefined);

describe('isPublicPath', () => {
  it('PRT-01 only the home, login and logout pages are public', () => {
    expect(isPublicPath('/')).toBe(true);
    expect(isPublicPath('/login')).toBe(true);
    expect(isPublicPath('/logout')).toBe(true);
    for (const path of ['/dashboard', '/admin/users', '/schedule', '/feedback', '/login/x']) {
      expect(isPublicPath(path), path).toBe(false);
    }
  });
});

describe('proxy', () => {
  it('PRT-02 sends a signed-out visitor to /login and remembers the page', () => {
    const res = proxy(request('/schedule?week=3'));
    expect(res.status).toBe(307);
    const location = new URL(res.headers.get('location')!);
    expect(location.pathname).toBe('/login');
    expect(location.searchParams.get('next')).toBe('/schedule?week=3');
  });

  it('PRT-02 marks the redirect and protected pages no-store, so the back button cannot show them', () => {
    expect(proxy(request('/dashboard')).headers.get('cache-control')).toBe('no-store');
    const withCookie = proxy(request('/dashboard', 'better-auth.session_token=abc.def'));
    expect(withCookie.headers.get('cache-control')).toBe('no-store');
  });

  it('PRT-01 lets a visitor with a session cookie through', () => {
    const res = proxy(request('/admin/users', 'better-auth.session_token=abc.def'));
    expect(res.status).toBe(200);
    expect(res.headers.get('location')).toBeNull();
  });

  it('PRT-01 serves /login without a session, and not from cache', () => {
    const res = proxy(request('/login'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('PRT-01 serves the public home page without a session', () => {
    const res = proxy(request('/'));
    expect(res.status).toBe(200);
    expect(res.headers.get('location')).toBeNull();
  });
});
