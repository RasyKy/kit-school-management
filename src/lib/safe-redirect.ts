// Where to send a user after sign-in. `?next=` comes from the URL, so it is untrusted: only a path
// on this site is accepted, never another origin (open redirect).

export const DEFAULT_AFTER_LOGIN_PATH = '/dashboard';

const AUTH_PAGES = ['/login', '/logout'];

export function safeNextPath(raw: unknown): string {
  if (typeof raw !== 'string' || raw.length === 0) return DEFAULT_AFTER_LOGIN_PATH;
  // Must be "/something": not "//host" (scheme-relative), not "/\host" (browsers read \ as /),
  // and no control characters (header or log injection).
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) {
    return DEFAULT_AFTER_LOGIN_PATH;
  }
  if (/[\u0000-\u001f\u007f]/.test(raw)) return DEFAULT_AFTER_LOGIN_PATH;

  // Belt and braces: it must still resolve to this site.
  const base = 'http://localhost';
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return DEFAULT_AFTER_LOGIN_PATH;
  }
  if (url.origin !== base) return DEFAULT_AFTER_LOGIN_PATH;

  // Never bounce back to the sign-in or sign-out pages: that would loop.
  if (AUTH_PAGES.some((p) => url.pathname === p || url.pathname.startsWith(`${p}/`))) {
    return DEFAULT_AFTER_LOGIN_PATH;
  }
  return `${url.pathname}${url.search}${url.hash}`;
}
