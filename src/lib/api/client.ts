import createClient from 'openapi-fetch';
import type { paths } from '@/lib/api/schema';

// Typed client for the REST API in docs/openapi.yaml (paths in the spec are relative to /api/v1).
//
// NEXT_PUBLIC_API_BASE_URL empty (default): same origin, requests go to /api/v1/...
// NEXT_PUBLIC_API_BASE_URL set: used as the full base URL, no /api/v1 is added. Set it to
//   http://localhost:4010 to build a page against the Prism mock (`npm run mock`) before the real
//   route exists. Prism serves the paths at its root (http://localhost:4010/me), without /api/v1.
//   The mock answers 401 without a cookie; send any `better-auth.session_token` to get a body.
const configuredBase = (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').replace(/\/+$/, '');

export const api = createClient<paths>({
  baseUrl: configuredBase || '/api/v1',
  credentials: 'include', // send the session cookie
});
