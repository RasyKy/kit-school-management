# Decisions, deviations and known gaps

One line each, newest at the bottom of its ticket. Format: `[ticket] what was decided, and why`. Contracts stay frozen; anything that departs from them is listed here.

## Day 0 and A-01

- [day-0] Next 16 scaffold: kept defaults, removed `cacheComponents` and the Turbopack Tailwind loader (not in the spec; `cacheComponents` changes every route handler). Tailwind runs through `@tailwindcss/postcss`.
- [day-0] shadcn style is `base-nova` (Base UI) because `--defaults` picks it; its `form` is an empty stub, so `field` is installed instead.
- [day-0] `openapi-typescript` 7.13.0 declares a TypeScript 5 peer; pinned TS is 6, so `package.json` has a scoped `overrides` entry instead of `--force`.
- [day-0] `npm ci` must work without `.env`: `postinstall` is `scripts/postinstall.mjs`, which gives `prisma generate` a placeholder `DATABASE_URL` (frozen `prisma.config.ts` throws without one).
- [day-0] `npm run typecheck` runs `next typegen` first, because `LayoutProps` / `PageProps` are generated and absent on a fresh clone.
- [day-0] `prisma migrate reset` no longer seeds in Prisma 7, so `db:reset` runs `prisma db seed` explicitly (exactly once).
- [day-0] Seed production guard is `SEED_ALLOW_PROD=true` (setup prompt); `docs/seed-plan.md` was corrected from `SEED_FORCE`.
- [day-0] Prism mock serves paths without `/api/v1` and answers 401 without a session cookie; the typed client treats `NEXT_PUBLIC_API_BASE_URL` as the full base URL.
- [day-0] Docker image is large (about 1.6 GB) because `prisma migrate deploy` needs the full production `node_modules`; trim in A-11 if time allows.
- [day-0] CI `secrets` job uses the gitleaks CLI with an explicit commit range (the action fails on a push that contains the root commit).
- [A-01] Lockout is per lower-cased email in `LoginThrottle`, counted by an atomic upsert; unknown emails are counted too so existence is not revealed.
- [A-01] `/api/auth/*` errors are reshaped to `{ error: { code, message, details.reason } }` to match `openapi.yaml`; success bodies are left as Better Auth returns them.
- [A-01] GAP: with `disableIpTracking: true`, Better Auth's built-in per-IP rate limiter is inert (no IP to key on). The per-email lockout is the only login rate limit.
- [A-01] GAP: Better Auth's sign-in success body is `{ redirect, token, user }`, not the contract's `Me`; `GET /me` (A-04) returns `Me`.
- [A-01] `src/proxy.ts` only checks that a session cookie exists (optimistic) and marks protected pages `no-store`; real validation is in `requireSession`.
- [A-01] GAP: the "seed admin logs in" check moves to A-03; the back-button check is limited until `/dashboard` exists (D-01/D-07). E2E specs belong to D (D-09).

## A-02

- [A-02] Absolute 7-day session timeout is measured from `Session.createdAt` (the sliding 8 h refresh does not change it); an expired session row is deleted on first use.
- [A-02] An inactive user is refused (401) on every request through `requireSession`, so deactivation takes effect without waiting for the session to expire.
- [A-02] `TEACHER_CAN_VIEW_FEEDBACK` is read at call time (a getter on `ROLE_PERMISSIONS.TEACHER`), so tests flip it without reloading modules; production still needs a restart to change it.
