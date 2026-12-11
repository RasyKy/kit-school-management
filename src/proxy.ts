import { NextResponse, type NextRequest } from 'next/server';
import { getValidSession } from '@/lib/session';

// Next 16 "proxy" (formerly middleware). It runs on Node before every page request.
//
// - A visitor without a usable session (none, expired, deactivated user) goes to /login and comes
//   back to the page afterwards (?next=).
// - A user who still has to change the password is sent to /change-password until done (PRT-03).
// - Protected pages are `no-store`, so the browser never restores one from its back/forward cache
//   after logout (PRT-02).
//
// API routes are not covered here: they answer 401 / 403 themselves through requireSession.
// TODO(C-09): reject POST/PUT/PATCH/DELETE to /api/v1/* whose Origin is not BETTER_AUTH_URL.

const PUBLIC_PATHS = new Set(['/', '/login', '/logout']);
export const CHANGE_PASSWORD_PATH = '/change-password';

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname);
}

function noStore(response: NextResponse): NextResponse {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;

  if (isPublicPath(pathname)) {
    // The sign-in and sign-out pages must not be restored from cache either.
    const response = NextResponse.next();
    return pathname === '/' ? response : noStore(response);
  }

  const session = await getValidSession(request.headers);
  if (!session) {
    const login = new URL('/login', request.url);
    login.searchParams.set('next', `${pathname}${search}`);
    return noStore(NextResponse.redirect(login));
  }

  if (session.mustChangePassword && pathname !== CHANGE_PASSWORD_PATH) {
    return noStore(NextResponse.redirect(new URL(CHANGE_PASSWORD_PATH, request.url)));
  }

  return noStore(NextResponse.next());
}

export const config = {
  // Pages only: API routes answer 401 themselves, and static files need no session.
  matcher: ['/((?!api/|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
