import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';

// Next 16 "proxy" (formerly middleware). It runs before every page request.
//
// This is only an optimistic check: it looks for the session cookie, it does not validate it.
// The real check stays server-side (requireSession / requirePermission, server components).
// What it buys us: a signed-out visitor never gets a protected page, and `no-store` stops the
// browser from restoring a protected page from its back/forward cache after logout (PRT-02).

const PUBLIC_PATHS = new Set(['/', '/login', '/logout']);

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname);
}

export function proxy(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;

  // TODO(A-04): while user.mustChangePassword is true, redirect pages to /change-password.
  // TODO(C-09): reject POST/PUT/PATCH/DELETE to /api/v1/* whose Origin is not BETTER_AUTH_URL.

  if (isPublicPath(pathname)) {
    const response = NextResponse.next();
    // The sign-in and sign-out pages must not be restored from cache either.
    if (pathname !== '/') response.headers.set('Cache-Control', 'no-store');
    return response;
  }

  if (!getSessionCookie(request)) {
    const login = new URL('/login', request.url);
    login.searchParams.set('next', `${pathname}${search}`);
    const response = NextResponse.redirect(login);
    response.headers.set('Cache-Control', 'no-store');
    return response;
  }

  const response = NextResponse.next();
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export const config = {
  // Pages only: API routes answer 401 themselves, and static files need no session.
  matcher: ['/((?!api/|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
