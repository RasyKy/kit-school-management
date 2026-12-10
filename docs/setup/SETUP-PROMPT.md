# Day-0 setup prompt (for the lead's Claude Code)

How to use: open this folder in VS Code, start `claude` in the terminal, and paste the one line below. Claude reads the rest of this file itself.

```text
Read SETUP-PROMPT.md and carry out the day-0 setup it describes, phase by phase.
```

---

## Instructions for Claude Code

You are setting up the KIT School System repository on the lead's Windows 11 laptop (PowerShell, VS Code, Docker Desktop installed). Teammates B, C and D start feature work tomorrow, so everything below must work on a fresh clone with `npm ci`, a Neon database and no Docker.

Read these first, fully: `CLAUDE.md`, `docs/TASKS.md` (section "Day-0 setup" and "Integration points and merge order"), `docs/auth.md`, `docs/CONTRACTS.md`, `prisma/schema.prisma`, `prisma.config.ts`, `docs/seed-plan.md`. Skim `docs/openapi.yaml` (paths, `x-permission`, error schema, `/health`).

### Ground rules

- The folder already holds frozen contracts: `prisma/schema.prisma`, `prisma/sql/constraints.sql`, `prisma.config.ts`, `docs/openapi.yaml`, `docs/auth.md`, `docs/seed-plan.md`. Do not edit them. If one looks wrong or blocks you, stop and tell me.
- Do not overwrite `CLAUDE.md`, `src/modules/*/CLAUDE.md`, `docs/SRS.md` or `docs/TASKS.md`. You may append to `CLAUDE.md` only where a phase says so.
- Make a todo list from the phases. After each phase: run its "Verify" commands, fix until they pass, then commit with the message given. Do not start the next phase with a failing check. If the same check fails three times, stop and show me the error.
- Never skip or weaken a check to get green. Report anything you could not verify.
- Commands must work in PowerShell. npm scripts must be cross-platform (no `rm -rf`, `export`, bash-only syntax; use `rimraf`, `cross-env`).
- Do not push and do not create the GitHub repo. I do that afterwards with `docs/setup/GITHUB-STEPS.md`.
- This is day-0 scaffolding only. Do not build feature tickets (A-01 lockout hooks, login pages, seed users, and so on). Stubs and wiring only, as listed.

### Pinned versions (checked against the npm registry on 2026-12-10)

Install exact versions (`.npmrc` with `save-exact=true`). Before installing, run `npm view <pkg> version` for each; if a newer patch or minor in the same major exists, use it. Never move to a different major than listed.

| Package | Version | Note |
|---|---|---|
| Node.js | 24.x LTS (24.24.0 current) | Node 26 is now Active LTS, but the team installs 24; it is supported to 2028. `.nvmrc` = `24`, `engines.node` = `>=24 <25` |
| next, eslint-config-next | 16.5.1 | Next 16: `middleware.ts` is now `src/proxy.ts`; `next lint` is gone, call ESLint directly |
| react, react-dom | 19.x (19.3.1) | |
| typescript | 6.0.x (6.0.3) | NOT 7.x: `eslint-config-next` and `typescript-eslint` need `<6.1` |
| prisma, @prisma/client, @prisma/adapter-pg | 7.10.1 | NOT 8.x: npm `latest` tag is `8.0.0-rc.42`, a release candidate. Frozen contract is Prisma 7. Always install `@7.10.1` explicitly |
| pg | 8.x | driver for the Prisma adapter |
| better-auth | 1.7.30 | peer range covers Prisma 7 and Next 16 |
| zod | 4.x (4.6.7) | |
| tailwindcss, @tailwindcss/postcss | 4.3.5 | from create-next-app |
| shadcn (CLI, via npx) | 4.24.1 | |
| vitest | 5.1.2 | plus `vite-tsconfig-paths` 6.x |
| @playwright/test | 1.65.2 | |
| @stoplight/prism-cli | 5.16.0 | devDependency, for `npm run mock` |
| openapi-typescript / openapi-fetch | 7.13.0 / 0.17.0 | |
| @faker-js/faker | 10.x | |
| exceljs | 4.4.0 | the Excel library for `src/lib/import/` (do NOT use `xlsx` from npm: 0.18.5 is abandoned there with known vulnerabilities) |
| tsx, dotenv, cross-env, rimraf, prettier | latest stable | |

If a peer-dependency conflict appears, prefer adjusting within the same major. Do not use `--force` or `--legacy-peer-deps` without telling me why.

---

### Phase 0: repo basics

1. `node -v` must be 24.x and `git --version` must work. If not, stop and tell me.
2. `git init -b main`.
3. Create `.gitattributes` (`* text=auto eol=lf`, plus binary rules for images, `.xlsx`), `.editorconfig` (LF, 2 spaces, utf-8), `.nvmrc` (`24`), `.npmrc` (`save-exact=true`, `engine-strict=true`).
4. `.gitignore`: Next.js defaults plus `.env`, `.env.*` except `.env.example`, `src/generated/`, `playwright-report/`, `test-results/`, `coverage/`.

Verify: `git status` shows the files. Commit: `chore: repo basics`.

### Phase 1: Next.js scaffold

The folder is not empty, so scaffold into a temporary folder and move the files up:
1. `npx create-next-app@16.5.1 _scaffold --ts --app --src-dir --tailwind --eslint --import-alias "@/*" --use-npm --no-git --yes` (check `--help` for the current flag names first).
2. Move everything from `_scaffold` into the root except its `.git`, `README.md` and `.gitignore` (merge its ignore rules into ours). Delete `_scaffold`.
3. `tsconfig.json`: keep `strict: true`, add `noUncheckedIndexedAccess: true`. Pin TypeScript to 6.0.x.
4. Prettier: `.prettierrc` (singleQuote, semi, printWidth 100, trailingComma all) and `.prettierignore` (generated files, `docs/openapi.yaml`). Add `eslint-config-prettier`.
5. Replace the starter home page with a minimal page that says "KIT School System" and links to `/login` (page does not exist yet; that is fine).
6. `next.config.ts`: `output: 'standalone'` (for Docker). Leave an empty, commented `async headers()` block marked `// Owner: C (C-09)`.

Verify: `npm run build` passes, `npm run dev` serves http://localhost:3000. Commit: `chore: scaffold Next.js 16 app`.

### Phase 2: install all day-0 dependencies at once

One lockfile change on day 0 avoids weekly `package-lock.json` conflicts. Install the runtime and dev packages from the table above. Remove any `^` or `~` from `package.json`.

Verify: `npm ci` from a clean `node_modules` works; `npm ls --depth=0` shows no missing or invalid peers. Commit: `chore: add day-0 dependencies`.

### Phase 3: Prisma on the frozen schema

1. Database for this laptop: if `.env` already has `DATABASE_URL` and `TEST_DATABASE_URL`, use them. Otherwise create `.env` from `.env.example` (Phase 11 writes it; write it now if needed) pointing at the local Docker Postgres from Phase 11: start `docker compose up -d db` first, with two databases `kit_dev` and `kit_test`.
2. `src/lib/db.ts`: Prisma client singleton using `@prisma/adapter-pg` and the generated client from `src/generated/prisma` (the schema's output). Hot-reload safe (global cache in dev).
3. Add `"postinstall": "prisma generate"` so a fresh clone and CI get the client.
4. Create the first migration without applying: `npx prisma migrate dev --name init --create-only`. Append the full contents of `prisma/sql/constraints.sql` to `prisma/migrations/<ts>_init/migration.sql`. Then apply: `npx prisma migrate dev`.
5. Confirm the constraints exist (for example `\d "ClassSession"` via `npx prisma db execute` or a short tsx script that tries an insert with `startMin = 421` and expects a check violation).

Verify: `npx prisma validate`, `npx prisma migrate status` (up to date), `git diff --exit-code prisma/schema.prisma` (unchanged). Commit: `feat(platform): prisma client and init migration with constraints`.

### Phase 4: Better Auth wiring (not the A-01 features)

1. `src/lib/auth.ts`: Better Auth with the Prisma adapter (`provider: 'postgresql'`) and every setting in `docs/auth.md` section 1 table: `emailAndPassword` (enabled, `disableSignUp: true`, min 8 / max 128), `advanced.database.generateId: false`, `advanced.ipAddress.disableIpTracking: true`, session `expiresIn` 8 h and `updateAge` 1 h, `user.additionalFields` (`role`, `studentCode`, `mustChangePassword`, `isActive`, all `input: false`), `trustedOrigins: [BETTER_AUTH_URL]`, built-in `rateLimit` on. Use the `nextCookies()` plugin. Leave clearly marked `// TODO(A-01)` placeholders for the lockout hooks and inactive-user check.
2. `src/app/api/auth/[...all]/route.ts` using `toNextJsHandler`.
3. `src/lib/auth-client.ts` (`createAuthClient`).
4. Check that the model names Better Auth expects match the frozen schema (`User`, `Session`, `Account`, `Verification`). If Better Auth's CLI wants schema changes, do NOT apply them; tell me what differs.

Verify: `npm run typecheck`; with `npm run dev` running, `GET http://localhost:3000/api/auth/ok` returns `{"ok":true}` (or the current equivalent). Commit: `feat(platform): wire Better Auth`.

### Phase 5: rbac, errors, audit (the contracts everyone imports)

1. `src/lib/rbac.ts`: copy `PERMISSIONS`, `Permission`, `ROLE_PERMISSIONS`, `can()` exactly from `docs/auth.md` section 3. Implement `requireSession(req)` with `auth.api.getSession({ headers })`, returning an `AppSession` (`userId`, `role`, `permissions`, `mustChangePassword`). Implement `requirePermission(req, ...anyOf)`: 401 without session, 403 when no permission matches. Mark the absolute 7-day timeout and inactive check `// TODO(A-02)`. Read `TEACHER_CAN_VIEW_FEEDBACK` at call time so tests can flip it.
2. `src/lib/api/errors.ts` and `src/lib/api/respond.ts`: an `ApiError` class and helpers that produce exactly the openapi shapes: `{ data }`, list `{ data, page, pageSize, total }`, error `{ error: { code, message, details? } }` with codes `VALIDATION, UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, CONFLICT, RATE_LIMITED, INTERNAL`. A `withErrors(handler)` wrapper that turns `ApiError` and `ZodError` into those responses and never echoes request bodies.
3. `src/lib/audit.ts`: `export async function audit(actor, action, target): Promise<void>` as a no-op (`// TODO(PRT-11)`).
4. `src/app/api/health/route.ts`: `GET /api/health` exactly as in openapi (`{ status: 'ok', db: 'ok' }`, 503 if `SELECT 1` fails).
5. Unit tests: `can()` for every role and permission in the table; `TEACHER_CAN_VIEW_FEEDBACK=false` removes `feedback.view_own`; `requirePermission` returns 401 and 403 (mock the session lookup); error helper shapes.

Verify: `npm test` passes. Commit: `feat(platform): rbac, api error helpers, audit stub, health route`.

### Phase 6: shadcn/ui

1. `npx shadcn@4.24.1 init` (defaults, CSS variables on, base color neutral). Components go in `src/components/ui/`.
2. Add the components most screens need now, so nobody adds them in feature PRs: `button card input label textarea select checkbox dialog alert-dialog sheet dropdown-menu table badge skeleton sonner tabs separator form`.
3. Append one line to `CLAUDE.md` under "UI rules": the list of installed shadcn components.

Verify: `npm run build`. Commit: `chore: shadcn/ui init and base components`.

### Phase 7: module skeleton and cross-module stubs

Create `src/modules/{platform,schedule,feedback,portal}/` each with `index.ts`, `service.ts`, `schemas.ts`, `messages.ts`, `nav.ts`. Keep the existing `CLAUDE.md` files in schedule and feedback.

- `nav.ts`: `export const nav: NavItem[]` with `{ href, label (from messages), permission }`. Define the `NavItem` type once in `src/lib/nav.ts`. Fill sensible entries per module (for example schedule: My timetable `timetable.view_own`, Rooms `schedule.manage`).
- `messages.ts`: `export const messages = { ... } as const` with the nav labels.
- `index.ts`: the ONLY public surface. Stub every function from the "Integration points" table in `docs/TASKS.md` with the exact parameter list shown there, explicit exported return types, and fixture data (no DB calls). Each stub gets a `// STUB: owner X replaces body in ticket Y-NN; signature is fixed` comment. Functions: schedule `getCurrentTerm`, `getTodaySessions`, `getUserSectionIds`, `countOpenConflicts`, `checkSessionConflicts`, `createSession`; feedback `getPendingForms`, `getTeacherFeedbackStatus`, `countOpenForms`; portal `getLatestAnnouncements`; platform `countUsers`. Base the return types on Prisma model types or openapi schemas where they exist.
- Add an ESLint rule (`no-restricted-imports` patterns) that forbids importing `@/modules/*/!(index)` from outside that module, so the "index.ts only" rule is enforced.
- Create empty route-group folders with a `.gitkeep` where owners will work: `src/app/(auth)/`, `src/app/(portal)/{dashboard,announcements,schedule,feedback}/`, `src/app/(admin)/admin/`, `src/components/layout/`, `src/components/timetable-grid/`, `src/lib/import/`, `e2e/`, `scripts/{backup,load}/`.

Verify: `npm run lint`, `npm run typecheck`; a deliberate bad import (`@/modules/feedback/service` from schedule) fails lint (then remove it). Commit: `feat: module skeleton and cross-module stubs`.

### Phase 8: tests setup and factories

1. `vitest.config.ts` with two projects: `unit` (`src/**/*.test.ts`, no DB) and `integration` (`src/**/*.int.test.ts`, `tests/**/*.int.test.ts`). The integration setup loads `.env`, sets `DATABASE_URL` to `TEST_DATABASE_URL` for the Prisma client, and throws if `TEST_DATABASE_URL` is missing or equals `DATABASE_URL`. A global setup runs `prisma migrate reset --force` (no seed) on the test database once per run. Tests run serially in the integration project (shared DB).
2. `tests/factories.ts`: `createUser({ role })`, `createTerm`, `createCohort`, `createRoom`, `createCourse`, `createSection({ teacherId })`, `createEnrollment`, `createFeedbackForm`, using `@faker-js/faker` with `faker.seed(2026)`, emails `@kit.example`. Plus `resetDb()` that truncates all tables. Respect the schema's required fields and the CHECK constraints.
3. One integration test proving the factories work against the test DB (`tests/factories.int.test.ts`).
4. `playwright.config.ts` (baseURL http://localhost:3000, `webServer: npm run dev`, chromium only, projects for 1440 px and 375 px) and `e2e/smoke.spec.ts` that loads `/` and checks the heading.

Verify: `npm test` (both projects) and `npm run test:e2e` pass. Commit: `test: vitest projects, factories, playwright smoke`.

### Phase 9: seed orchestrator

- `prisma/seed.ts` calls, in order, `seedCore` (`prisma/seed/core.ts`, A), `seedSchedule` (`seed/schedule.ts`, B), `seedFeedback` (`seed/feedback.ts`, C), `seedPortal` (`seed/portal.ts`, D). Each module file exports `async function seedX(prisma: PrismaClient): Promise<void>` with an empty body and a comment pointing at its ticket (A-03, B-06, C-03, D-04) and at `docs/seed-plan.md`.
- Seed refuses to run when `NODE_ENV=production` unless `SEED_ALLOW_PROD=true`.

Verify: `npm run db:reset` runs migrate reset and then the seed with no errors (check whether Prisma 7 still runs the seed automatically on reset; make `db:reset` run it explicitly exactly once either way). Commit: `feat: seed orchestrator with empty module seeds`.

### Phase 10: API types and mock

- `npm run api:types`: `openapi-typescript docs/openapi.yaml -o src/lib/api/schema.d.ts`. Commit the generated file (CI checks it is current).
- `src/lib/api/client.ts`: an `openapi-fetch` client typed with that schema, base URL from `NEXT_PUBLIC_API_BASE_URL` (defaults to same origin, `http://localhost:4010` when pointing at the mock).
- `npm run mock`: `prism mock docs/openapi.yaml --port 4010 --dynamic`.

Verify: `npm run api:types` produces no diff on a second run; `npm run mock` starts and `GET http://localhost:4010/api/v1/me` returns a mocked body (adjust the path to how the spec's servers are defined). Stop the mock afterwards. Commit: `feat: generated API types, typed client, prism mock`.

### Phase 11: env, Docker (lead only), README

1. `.env.example` with a comment on every variable: `DATABASE_URL`, `TEST_DATABASE_URL` (Neon direct non-pooled URLs, `sslmode=require`; local alternative shown commented), `BETTER_AUTH_SECRET` (how to generate in PowerShell: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`), `BETTER_AUTH_URL=http://localhost:3000`, `TEACHER_CAN_VIEW_FEEDBACK=true`, `NEXT_PUBLIC_API_BASE_URL=` (empty), `SEED_SIZE=demo`.
2. `Dockerfile`: multi-stage, `node:24-alpine` (or `-slim` if Prisma needs it), `npm ci`, `prisma generate`, `next build`, run the standalone server as a non-root user. On start: `prisma migrate deploy` then the server.
3. `docker-compose.yml`: `db` (postgres:17, volume, healthcheck, an init script in `docker/db-init/` that creates `kit_dev` and `kit_test`) and `app` (build ., depends_on db healthy, `restart: unless-stopped`, port 3000, healthcheck on `/api/health`). The lead uses `docker compose up -d db` for local dev and `docker compose up --build` for the showcase.
4. `README.md` for teammates on Windows 11: prerequisites (Node 24, Git, VS Code, Claude Code; no Docker), Neon setup step by step (free project, Singapore region, branches `dev` and `test`, copy the direct connection strings), then `git clone`, `npm ci`, `Copy-Item .env.example .env`, fill URLs and secret, `npm run db:reset`, `npm run dev`, `npm test`. Command table copied from `CLAUDE.md`. Short "Showcase deploy (lead only)" section with the Docker commands. Link `docs/SRS.md`, `docs/TASKS.md`, `CLAUDE.md`.

Verify: `docker compose build` succeeds and `docker compose up -d` serves `/api/health` with `{"status":"ok","db":"ok"}`; then `docker compose down` (keep the db volume). Commit: `chore: env example, docker for showcase, README`.

### Phase 12: GitHub files

1. `.github/workflows/ci.yml` on `pull_request` and push to `main`:
   - job `checks`: ubuntu, Node 24 with npm cache, Postgres 17 service (`kit_test`), `npm ci`, `npm run api:types` then `git diff --exit-code`, `npx prisma migrate deploy` on the test DB, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. Env: `TEST_DATABASE_URL`, a separate `DATABASE_URL` (a second database in the same service), dummy `BETTER_AUTH_SECRET`.
   - job `e2e`: needs `checks`; installs Playwright chromium, runs `npm run test:e2e`, uploads the report on failure.
   - job `secrets`: `gitleaks/gitleaks-action@v2` with full history (`fetch-depth: 0`).
   - Concurrency group per branch with cancel-in-progress. Pin action major versions.
2. `.github/CODEOWNERS` from the ownership table in `CLAUDE.md`. A = `@RasyKy`. B, C, D = `@B-GITHUB-LOGIN`, `@C-GITHUB-LOGIN`, `@D-GITHUB-LOGIN` placeholders with a comment at the top saying to replace them. Order lines so the more specific paths come after general ones (last match wins).
3. `.github/pull_request_template.md`: ticket ID and requirement IDs fields, then the Definition of done checklist from `docs/TASKS.md` as checkboxes, including "I read every AI-written line and can explain it".
4. `.github/ISSUE_TEMPLATE/bug.md` (steps, expected, actual, demo account used, screenshot without real data).
5. Move `SETUP-PROMPT.md` and `GITHUB-STEPS.md` into `docs/setup/`. Keep `scripts/github/create-issues.mjs`.

Verify: `npx --yes @action-validator/cli .github/workflows/ci.yml` or an equivalent YAML/schema check passes. Commit: `ci: workflow, CODEOWNERS, PR and issue templates`.

### Phase 13: final check from a clean state

1. `git clean -xdf -e .env` (ask me first, it deletes `node_modules` and build output), then `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`.
2. `git log --oneline` shows one commit per phase; `git status` is clean; `.env` is not tracked (`git ls-files .env` prints nothing).
3. Append a short "Day-0 status" note to the end of `CLAUDE.md`: what is stubbed and which ticket replaces each stub. Commit: `docs: day-0 status`.

Then report to me:
- a table of every phase with pass/fail and anything skipped or not verified,
- the exact versions installed (`npm ls --depth=0`),
- anything in the contracts that looked wrong,
- the next step: follow `docs/setup/GITHUB-STEPS.md`.
