# KIT School System

Web app for Kirirom Institute of Technology: student portal, class schedule, anonymous class feedback.
Capstone built by 4 students, each running their own Claude Code on a separate module in parallel.
Winning criterion is "easiest for KIT to adopt": favour simple, boring, well-documented code over clever code.

## Source of truth (read before planning)
- `docs/SRS.md`: requirements with IDs (PRT-, SCH-, FBK-, NFR-, AI-). Acceptance criteria live here.
- `docs/openapi.yaml`: REST contract. Every operation has `x-permission` and `x-requirements`.
- `docs/auth.md`: auth, permission map, row-level rules, anonymity, required tests.
- `docs/seed-plan.md`: dummy data and demo accounts.
- `prisma/schema.prisma` + `prisma/sql/constraints.sql`: data model.
- `docs/TASKS.md`: tickets (A-01, B-05, ...), owners, dependencies, definition of done.
- `docs/design/DESIGN.md`: UI rules and tokens (done in A-05). Read it before any UI work.
If code and these docs disagree, the docs win. If a doc looks wrong, stop and tell the developer; do not "fix" it in code.

## Frozen contracts
`prisma/schema.prisma`, `prisma/sql/constraints.sql`, `prisma.config.ts`, `docs/openapi.yaml`, `docs/auth.md`, `docs/seed-plan.md` are FROZEN.
- Never edit them as part of a feature. A change is its own "contract PR", approved by the lead (Ky Rasy), announced in the team chat.
- Code against the contract, never against a teammate's unfinished code. Use the day-0 stubs or the Prism mock until the real thing lands.
- API types come from `npm run api:types` (`src/lib/api/schema.d.ts`). Never hand-write copies of API types.

## Stack (pinned, do not add alternatives)
- Node 24 LTS, npm (lockfile committed, use `npm ci`).
- Next.js App Router, TypeScript `strict`. Route handlers under `src/app/api/v1/**/route.ts`.
- PostgreSQL 17, Prisma 7 (`prisma-client` generator, output `src/generated/prisma`, URL in `prisma.config.ts`).
- Better Auth (email + password, DB sessions). Handler at `/api/auth/[...all]`.
- Zod for every request body, query and form. Unknown fields rejected (`.strict()`).
- Tailwind + shadcn/ui. Vitest (unit/integration), Playwright (E2E).
- Excel/CSV import only through `src/lib/import/` (done in A-07: `readTable`, `buildTemplate`, cell parsers, `okRow` / `errorRow` / `buildImportResult`; see its `index.ts` header).
- Do not add a dependency inside a feature PR. New packages go in their own tiny PR; everyone runs `npm ci` after it merges.
- Exact versions are pinned in `package.json` (no `^`). Do not upgrade a major version (for example Prisma 8, TypeScript 7) without a lead-approved PR.

## Folder layout and ownership
Each person owns whole folders. Only edit files inside the current developer's folders.
Need a change elsewhere? Stop, explain what is needed, and let the developer ask the owner (issue or PR comment). CODEOWNERS enforces this.
Exception, taking over a ticket: the lead (Ky Rasy) may do a teammate's ticket to speed things up. Before starting, the lead comments on the ticket's GitHub issue ("A is taking this over") and assigns it to themselves, and tells the owner in the team chat. The ticket's folders are then fair game for that one PR, and CODEOWNERS still asks the folder owner to review it. Nobody else takes over a ticket this way.

| Owner | Module | Folders |
|---|---|---|
| A: Ky Rasy (lead) | platform, design system, imports | `prisma/` (except other modules' seed files), `src/lib/` (except `logger.ts`), `src/app/(auth)/`, `src/app/(admin)/admin/{users,timetable-import}/`, `src/app/api/auth/`, `src/app/api/health/`, `src/app/api/v1/{me,users,sessions/import}/`, `src/modules/platform/`, `docs/` (except `docs/USER_GUIDE.md`), `.github/`, `tests/`, Docker files, `CLAUDE.md`, `package.json` |
| B: Chhan Sophanyrauth | schedule | `src/modules/schedule/`, `src/app/(portal)/schedule/`, `src/app/(admin)/admin/{terms,cohorts,rooms,courses,sections,conflicts}/`, `src/app/api/v1/{terms,cohorts,rooms,courses,sections,sessions,timetable,conflicts}/` (except `sessions/import/`), `prisma/seed/schedule.ts` |
| C: Lim Hokan | feedback, security, ops | `src/modules/feedback/`, `src/app/(portal)/feedback/`, `src/app/(admin)/admin/feedback/`, `src/app/api/v1/feedback/`, `prisma/seed/feedback.ts`, `src/lib/logger.ts`, `scripts/{backup,load}/`, the `headers()` block in `next.config.ts` |
| D: Sok Sophorn | portal, UX, QA | `src/modules/portal/`, `src/app/(portal)/{dashboard,announcements}/`, `src/app/api/v1/{announcements,dashboard}/`, `src/components/layout/`, `src/components/timetable-grid/`, `e2e/`, `prisma/seed/portal.ts`, `docs/USER_GUIDE.md` |

(Names confirmed by the lead on 14 Dec 2026. If the ownership table in `docs/TASKS.md` ever differs, it wins.)

Inside a module (`src/modules/<name>/`):
- `index.ts`: the ONLY file other modules may import. Its exported signatures are fixed; changing one needs approval from every caller.
- `service.ts` (or `services/*.ts`): business logic and row-level checks. Takes plain inputs, returns plain data.
- `schemas.ts`: Zod schemas. `messages.ts`: all UI strings (later Khmer). `nav.ts`: menu entries the app shell reads.
- `*.test.ts` next to the code.

Rules:
- Route handlers and server actions stay thin: `requirePermission` → Zod parse → service call → response.
- Never import another module's internals (`@/modules/feedback/service` from schedule is forbidden). Use its `index.ts`.
- Reading shared tables with Prisma is fine (e.g. `Section.teacherId`); writing another module's tables is not.
- `src/components/ui/` is shadcn-generated: add with `npx shadcn add <name>` in its own PR, never edit; wrap inside your module.

## Authorization (never compare role names)
Every API handler and server action starts with:
```ts
const session = await requirePermission(req, 'feedback.view_own'); // 401 no session, 403 lacks permission
```
- Use the operation's `x-permission` from `docs/openapi.yaml`. Permissions live in `src/lib/rbac.ts` (lead only).
- Never write `role === 'ADMIN'` or similar anywhere outside `rbac.ts`. Need a new permission? One-line PR to the lead.
- Row-level rules (own sections, enrolment, author) are enforced in the service layer, not in pages. See `docs/auth.md` section 4.
- Hiding menus via `me.permissions` is cosmetic; the server always checks.
- Not visible to the user = 404, lacks permission = 403.

## API conventions (from openapi.yaml)
- Success `{ data }`, 201 on create; lists add `page`, `pageSize`, `total`.
- Errors `{ error: { code, message, details? } }`, code one of `VALIDATION, UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, CONFLICT, RATE_LIMITED, INTERNAL`. Use the shared helpers in `src/lib/`.
- camelCase JSON, dates `YYYY-MM-DD`, times `HH:mm`, timestamps ISO UTC. UI shows `Asia/Phnom_Penh`.
- State-changing admin actions call `audit(actor, action, target)` from `src/lib/audit.ts`.

## Feedback anonymity (non-negotiable)
- `FeedbackSubmission` (who submitted) and `FeedbackResponse`/`FeedbackAnswer` (what they said) are written in one transaction with NO shared id, NO user/session/IP/time-of-day column, date only.
- Never log request bodies, IPs or user agents on feedback routes. Never add analytics or tracing there.
- Results below `minResponsesToShow` (default 5) return counts only. Text answers shuffled per request.
- Never add a column, join, cache key or log line that could link a response to a student. If a task seems to need it, stop and ask.

## Data and secrets
- Dummy data only. Fake names via `@faker-js/faker` (`faker.seed(2026)`), emails `@kit.example`, student codes `KIT26001...`. No real people, photos or IDs anywhere: code, tests, seed, screenshots.
- Secrets only in `.env` (never committed). Every new variable goes in `.env.example` with a comment.
- Demo logins (seed): `admin@kit.example`, `teacher@kit.example`, `student@kit.example`, password `Demo1234!`.

## How to work a ticket
1. One ticket (and its requirement IDs) per session and per PR. The developer starts with: "Next ticket: B-05. Plan first, then build." If the request names no ticket, ask which one before writing any code.
2. **Get up to date first, before reading or planning anything** (do these in order, and tell the developer what you found):
   - `git fetch origin`, then check that `main` is not behind `origin/main` and that the working tree is clean. If it is behind, pull it before creating the branch (`git checkout main && git pull`). Never start a ticket branch from an old `main`.
   - Read the ticket's GitHub issue, including its comments and milestone: `gh issue view <number> --comments` (the issue number is in the ticket list of `docs/TASKS.md`; the issue title starts with the ticket ID). The issue and its comments win over an older copy of the ticket text.
   - Check that nobody else is on it: `gh pr list --state open` and `git branch -r` for a PR or branch with the same ticket ID or the same files. If someone is, stop and tell the developer.
   - If the ticket needs another ticket that is not merged yet, check the issue state of that ticket and use its stub (see Day-0 status).
3. Plan mode: read the ticket in `docs/TASKS.md`, the SRS requirements, and the matching openapi operations. Propose a plan listing files to touch (all inside the owner's folders) and tests to write. Wait for approval.
4. Build in small steps. Write or update tests alongside the code.
5. Run lint, typecheck and tests before saying it is done. Report what passed and anything skipped.
6. Do not mark anything done that is not verified. If blocked by another module, use its stub and note it in the PR.
7. Put `Closes #<issue number>` in the PR body so the issue closes when the PR merges.

## Tests (required)
- At least one test per requirement ID, with the ID in the name: `it('SCH-05 rejects a room clash with 409')`.
- Every new API route: a 401 test (no session) and a 403 test for each role lacking its `x-permission`.
- Build test data with `tests/factories.ts`, never by depending on seed data.
- Integration tests use `TEST_DATABASE_URL`, never `DATABASE_URL`.
- Never skip, delete or weaken a test to get green. Fix the code or ask.

## Definition of done (same list as the PR template)
- Meets SRS acceptance criteria for every ID in the ticket plus its "Done when".
- Tests above exist and pass; lint, typecheck, unit and E2E green in CI.
- Bodies validated with Zod; responses match `openapi.yaml` (generated types).
- UI strings in `messages.ts`; works at 375 px and by keyboard; main actions have `data-testid`.
- Author read every AI-written line and can explain it; one teammate approved.
- No real personal data, no secrets outside `.env`. Docs/README updated if setup or env changed.

## UI rules
- Follow `docs/design/DESIGN.md` and copy patterns from the golden pages it lists. Do not invent new layouts.
- shadcn/ui components only. Theme tokens only (`bg-primary`, `text-muted-foreground`, ...): no hex colours, no arbitrary Tailwind values like `w-[437px]`.
- One primary action per screen. Destructive actions use a confirm dialog.
- Every page has loading, empty and error states. Mobile first: 375 px with no horizontal scroll, then 1440 px.
- Accessible: labels on every input, visible focus, AA contrast, keyboard-only works.
- Strings from `messages.ts`, never inline.
- Shared page patterns in `src/components/patterns/`: `PageHeader` (title row with the one primary action), `LoadingState`, `EmptyState`, `ErrorState`. Colour rules and the accessibility checklist are in `docs/design/DESIGN.md`; text contrast is tested (`tests/design-contrast.test.ts`), so change colours only in `src/app/globals.css` and only through A.
- Installed shadcn components (`src/components/ui/`, style base-nova on Base UI): alert-dialog, badge, button, card, checkbox, dialog, dropdown-menu, field (replaces the old `form`, which is empty in this style), input, label, select, separator, sheet, skeleton, sonner, table, tabs, textarea.

## Commands (no Docker needed; developers are on Windows 11)
```bash
npm ci                 # install exact lockfile
npm run dev            # http://localhost:3000
npm run db:reset       # migrate reset + seed on DATABASE_URL (your own Neon dev branch or local Postgres)
npm run db:migrate     # apply migrations (lead creates new ones only via contract PR)
npm run lint           # ESLint + Prettier check
npm run typecheck      # tsc --noEmit
npm test               # Vitest, uses TEST_DATABASE_URL
npm test -- schedule   # run one module's tests
npm run test:e2e       # Playwright
npm run api:types      # regenerate API types from docs/openapi.yaml
npm run mock           # Prism mock of the whole API on :4010
```
- Each developer has their own database (free Neon project with `dev` and `test` branches, direct non-pooled URLs, or native PostgreSQL 17). Never point at a teammate's database.
- Docker (`docker compose up`) is only for the lead's showcase deploy and handover. Do not add Docker steps to dev workflows.
- Windows: write npm scripts cross-platform (no `rm -rf`, `export`, `&&` chains that assume bash; use `rimraf`, `cross-env`). Paths in code via `path.join`. Line endings LF (enforced by `.gitattributes`).

## Git and PRs
- Never commit to `main`. Branch per ticket: `<owner letter>/<req-id>-<slug>`, e.g. `b/sch-05-conflict-409`.
- Commits: `feat(schedule): SCH-05 reject room clash`. Types: feat, fix, test, docs, refactor, chore.
- PR title starts with the ticket ID: `B-05: sessions API with conflict check`. Body links the ticket and lists requirement IDs.
- One ticket per PR. Rebase on `main` every morning.
- 1 approval + green CI required; squash merge only; no force push to shared branches.
- Reviews: first review within 24 hours. `.github/CODEOWNERS` requests the right reviewer; a PR with no review after 24 hours gets the label `review-overdue` and the lead is tagged. Checklist and routine: `docs/REVIEW.md`.
- Never commit `.env`, generated Prisma client, or files outside the owner's folders.

## Day-0 status

Scaffolding is done; no feature ticket is built. Each stub below returns fixture data, has a `// STUB: owner X replaces body in ticket Y-NN; signature is fixed` comment, and is replaced by its owner without changing the signature.

| Stub (public `index.ts`)                                                                  | Replaced in |
| ----------------------------------------------------------------------------------------- | ----------- |
| `schedule.getCurrentTerm`                                                                 | B-02        |
| `schedule.getTodaySessions`, `getUserSectionIds`, `countOpenConflicts`                    | B-07        |
| `schedule.checkSessionConflicts`, `createSession` (used by the timetable import, A-10)    | B-07        |
| `feedback.getPendingForms`, `getTeacherFeedbackStatus`, `countOpenForms`                  | C-05        |
| `portal.getLatestAnnouncements`                                                           | D-03        |

Other placeholders to replace (search for `TODO(`):

- `src/lib/auth.ts`: done in A-01 (per-email lockout, inactive users get the generic 401, `/api/auth` errors reshaped to the openapi body). Heads-up: with `disableIpTracking` Better Auth's built-in per-IP rate limiter has no IP to key on and does nothing, so the per-email lockout is the only login rate limit.
- `src/lib/rbac.ts`: absolute 7-day session timeout and inactive check (`TODO(A-02)`). Permissions, `can()`, `requireSession`, `requirePermission` are real and tested.
- `src/lib/audit.ts`: no-op until PRT-11. Call it from admin handlers now.
- `prisma/seed/core.ts` is done (A-03: demo accounts, users, terms, cohorts; `npm run db:reset` logs in as `admin@kit.example` / `Demo1234!`). `prisma/seed/{schedule,feedback,portal}.ts` are still empty, tickets B-06, C-03, D-04.
- Done in A-12: `.github/CODEOWNERS` names the three teammates (matched by their GitHub profile names); `.github/workflows/review-reminder.yml` labels and tags the lead when a PR waits 24 hours; `docs/REVIEW.md` is the reviewer checklist.
- Done in A-11: Docker deploy tested from a clean clone (README "Deploy with Docker"); on an empty database the container creates the first admin (`FIRST_ADMIN_EMAIL`) or loads demo data (`SEED_DEMO=true`) via `scripts/bootstrap.ts`; `scripts/reset-admin.ts` is the rescue; CI builds the image. HANDOVER.md is the operator handbook.
- Done in A-10 (needs B-07 to be fully live): **Timetable import** at `/admin/timetable-import` (`POST /api/v1/sessions/import`, `GET /api/v1/sessions/import/template`) in `src/modules/platform/timetable-import.ts`; it calls only `checkSessionConflicts` and `createSession` from `@/modules/schedule`. While those are the day-0 stubs, confirming is refused with an honest message. B-07 should honour the optional `capacity` on the draft.
- Done in A-09: **Import from Excel** on `/admin/users` (`POST /api/v1/users/import` with `dryRun`, `GET /api/v1/users/import/template`), built on `src/lib/import/`; the timetable import (A-10) follows the same pattern in `src/modules/platform/user-import.ts`.
- Done in A-08: `/admin/users` (list, create, edit, deactivate, reset password) with `GET|POST /api/v1/users`, `GET|PATCH /api/v1/users/{id}`, `POST /api/v1/users/{id}/reset-password`; `platform.countUsers()` is real (active users only).
- Done in A-01 and A-04: `/login`, `/logout`, `/change-password`, `GET /api/v1/me`, `POST /api/v1/me/password` and `src/proxy.ts` (signed-out visitors go to `/login`, a user who must change the password goes to `/change-password`, protected pages are `no-store`). `requireSession` / `requirePermission` answer 403 `PASSWORD_CHANGE_REQUIRED` until the password is changed. `src/proxy.ts` still carries `TODO(C-09)` (CSRF Origin check).
- Not created yet: app shell (D-01), the `headers()` block in `next.config.ts` (C-09), `src/lib/logger.ts` (C-09).
- Each module's `service.ts` and `schemas.ts` are empty files; `nav.ts` and `messages.ts` hold the first menu entries.

Things to know:

- Next 16 renamed `middleware.ts` to `src/proxy.ts`; the CSRF Origin check and forced password change belong there (`docs/auth.md` now says so).
- `npm run typecheck` runs `next typegen` first, because route types (`LayoutProps`, `PageProps`) are generated and do not exist on a fresh clone.
- `npm ci` runs `scripts/postinstall.mjs` (`prisma generate`) and works without a `.env`.
- Run `npm run db:reset` and `npm test` in your own terminal. Prisma refuses `migrate reset` when it detects an AI agent and asks for explicit user consent, so Claude Code cannot run them for you unprompted.
- The mock (`npm run mock`) serves paths without the `/api/v1` prefix and answers 401 unless a `better-auth.session_token` cookie is sent.
