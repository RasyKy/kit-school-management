<!-- Exported 2026-12-10 from the online doc. The online doc is the master copy until the repo exists; after that, edit this file by PR (lead approves). -->

# KIT School System: Team Task Breakdown

2026-12-10 - Ky Rasy (JIM)

## Roles and ownership

Each person owns whole folders, so all four can push on the same day without editing each other's files. The frozen contracts (`prisma/schema.prisma`, `docs/openapi.yaml`, `docs/auth.md`, `docs/seed-plan.md`) are the interface between modules: code against them, never against a teammate's unfinished code. Hand teammates the [SRS](https://claude.ai/artifact/Vj1MexDGbH4e5FS8jezMF1) together with this doc; the SRS says what to build, this doc says who builds what and when.

Names for B, C and D are placeholders. Swap them in this table once team strengths are known.

| Role | Person | Owns (P0 requirement IDs) | Folders owned |
|---|---|---|---|
| A: Lead, platform, design system, imports | Ky Rasy (JIM) | PRT-01, 02, 03, 05; SCH-12 (timetable import); NFR-05, 06, 12, 13, 15; Excel import library; design tokens | `prisma/` (except `seed/` module files), `src/lib/` (except `logger.ts`), `src/app/(auth)/`, `src/app/(admin)/admin/{users,timetable-import}/`, `src/app/api/auth/`, `src/app/api/v1/{me,users,health,sessions/import}/`, `src/modules/platform/`, `docs/design/`, `.github/`, Docker files, `CLAUDE.md` |
| B: Schedule | Chhan Sophanyrauth (placeholder) | SCH-01 to 10, NFR-08 | `src/modules/schedule/`, `src/app/(portal)/schedule/`, `src/app/(admin)/admin/{terms,cohorts,rooms,courses,sections,conflicts}/`, `src/app/api/v1/{terms,cohorts,rooms,courses,sections,sessions,timetable,conflicts}/` (except `sessions/import`), `prisma/seed/schedule.ts` |
| C: Feedback, security, ops | Lim Hokan (placeholder) | FBK-01 to 09; NFR-02, 04, 07, 14, 16 | `src/modules/feedback/`, `src/app/(portal)/feedback/`, `src/app/(admin)/admin/feedback/`, `src/app/api/v1/feedback/`, `prisma/seed/feedback.ts`, `src/lib/logger.ts`, `scripts/{backup,load}/`, the `headers()` block in `next.config.ts` |
| D: Portal, UX, QA | Sok Sophorn (placeholder) | PRT-04, 06, 07, 08, 10, 12; NFR-09 to 11; E2E suite | `src/modules/portal/`, `src/app/(portal)/{dashboard,announcements}/`, `src/app/api/v1/{announcements,dashboard}/`, `src/components/layout/`, `src/components/timetable-grid/`, `e2e/`, `prisma/seed/portal.ts`, `docs/USER_GUIDE.md` |

Four changes from the SRS split (section 8.1) balance the load:

1.  A takes the timetable Excel import (SCH-12) from B. A already builds the import library and the user import, so one person owns both imports and B keeps only the core schedule work.

2.  C takes security hardening, logging, backups (NFR-04, 14, 16) and the load test (NFR-07) from A. C already owns the strictest privacy rule (no feedback text in logs), and these tasks need nothing from other modules.

3.  D takes the role dashboard (PRT-04) and setup checklist (PRT-12) from A, and builds the shared timetable grid that B's timetable pages use.

4.  A adds the design system (theme, `docs/design/DESIGN.md`) because JIM owns UI direction.

Effort scale used below: S = half a day, M = 1 to 2 days, L = 3 to 4 days, for one person working with Claude Code.

**Workload after rebalancing** (S = 0.5, M = 1.5, L = 3.5 days; A's total includes about 2 days of day-0 setup and 2 days of PR review):

| Person | Tickets | Effort before | Effort after | Note |
|---|---|---|---|---|
| A | 12 + setup + review | 17 days | 18.5 days | Lead; most work lands in weeks 1, 2 and 4 to 5 |
| B | 9 | 14 days | 10.5 days | Hardest logic (conflict engine) and on the critical path, so the slack is deliberate; picks up P1 SCH-11 early |
| C | 10 | 11 days | 13 days | Hardening runs in week 5, load test in week 6 |
| D | 11 | 15.5 days | 15.5 days | Unchanged; E2E suite is the big item |

## Day-0 setup (target: Sun Dec 13)

A does the repo setup in one or two days so that B, C and D never wait. Everything below lands on `main` before anyone writes feature code. While A works on this, B, C and D do their own setup and read the SRS sections for their module.

**A: repository and guardrails**

- Create the GitHub repo, invite the 3 teammates. Protect `main`: PR required, 1 approval, CI must pass, no force push, squash merge only.

- Add `CODEOWNERS` mapping each folder in the ownership table to its owner, so GitHub asks the right reviewer automatically.

- Scaffold Next.js (App Router, TypeScript strict), Tailwind, shadcn/ui init, ESLint, Prettier, Vitest, Playwright.

- Install every dependency the plan needs now (Better Auth, Prisma 7, Zod, an Excel library, `@faker-js/faker`, `openapi-typescript`, `openapi-fetch`, Prism mock server). One lockfile change on day 0 avoids weekly `package-lock.json` merge conflicts.

- Copy `/contracts` in as-is: `prisma/schema.prisma`, `prisma.config.ts`, `prisma/sql/constraints.sql` appended to the first migration, `docs/openapi.yaml`, `docs/auth.md`, `docs/seed-plan.md`.

- `.env.example` with every variable, including `DATABASE_URL` and `TEST_DATABASE_URL`. Scripts: `npm run db:reset` (migrate reset + seed) and `npm test` (uses `TEST_DATABASE_URL`). They work against any PostgreSQL 17: Neon, a native install, or Docker. CI runs tests against a Postgres service container in GitHub Actions.

- `Dockerfile` and `docker-compose.yml` (Postgres + app, `restart: unless-stopped`) for A's showcase deploy and the KIT handover only. Teammates never need Docker.

- CI workflow: lint, typecheck, unit tests, secret scan on every PR (NFR-05, NFR-13).

- PR template with the definition-of-done checklist (below) and an "AI code read by author" checkbox (NFR-15).

- `CLAUDE.md`: stack, commands, folder ownership, "never edit files outside your folders; ask in the PR instead", link to `docs/design/DESIGN.md`.

**A: stubs that unblock everyone**

- Folder skeleton for all four modules, each with `index.ts` (the only file other modules may import), `messages.ts` (UI strings, NFR-11) and `nav.ts` (menu entries the shell reads).

- Cross-module function stubs in each `index.ts`, returning fixture data, with signatures fixed now (list in Integration). Owners replace the bodies later; callers never change.

- `src/lib/rbac.ts`: `PERMISSIONS`, `ROLE_PERMISSIONS`, `requirePermission(req, perm)` with the exact signature from `docs/auth.md`. A real Better Auth session follows by Dec 13; the signature does not change.

- `src/lib/audit.ts`: `audit(actor, action, target)` as a no-op, so modules call it from day 1 and PRT-11 (P1) is a one-file change later.

- `tests/factories.ts`: helpers that create a user, term, cohort, section, enrollment and form in the test database. B and C write tests with these instead of waiting for seed data.

- Seed orchestrator `prisma/seed.ts` calling `seed/core.ts` (A), `seed/schedule.ts` (B), `seed/feedback.ts` (C), `seed/portal.ts` (D) in that order. Each module file starts empty.

- `npm run api:types` generates `src/lib/api/schema.d.ts` from `openapi.yaml`; `npm run mock` starts a Prism mock of the whole API on port 4010. UI work points at the mock until the real route exists.

- GitHub Project board with every ticket below as an issue, labelled by owner and requirement ID.

**Everyone (Dec 10 to 13)**

- Install Node 24 LTS, Git and Claude Code. Docker is not needed: only A uses it, for the showcase deploy.

- Get your own dev database. Default: a free [Neon](https://neon.com/faqs/free-plan-limits-and-quotas) project per person (Singapore region) with two branches, `dev` and `test`. Own projects keep quotas separate (each free project has 1 GB storage and 100 compute hours a month) and nobody overwrites anyone's data. Put the direct (non-pooled) connection strings in `.env` as `DATABASE_URL` and `TEST_DATABASE_URL`. Prefer working offline? Install PostgreSQL 17 natively from the Windows installer and create two databases instead.

- Clone, `npm ci`, `cp .env.example .env`, fill in your two database URLs, `npm run db:reset`, `npm run dev`. Log in as `admin@kit.example` once A's auth lands.

- Read the SRS sections for your module and every `x-requirements` operation you own in `openapi.yaml`.

- Tell the team which days you are away in weeks 3 and 4 (Christmas, New Year), so the week plan can be adjusted.

## Tickets per person

Work top to bottom within your list. "Needs" names the ticket that must merge first; when it says "stub", start now against the day-0 stub or the Prism mock. "Done when" adds to the SRS acceptance criteria for the listed IDs; it never replaces them.

### A: Ky Rasy (lead, platform, design system)

| \# | Ticket | Req IDs | Week | Effort | Needs | Done when |
|---|---|---|---|---|---|---|
| A-01 | Better Auth email and password, login and logout pages, lockout | PRT-01, PRT-02, NFR-06 | 1 | M | Day 0 | Seed admin logs in; 6th failed try in 15 min blocked; back button after logout shows no protected page |
| A-02 | Real session in `requirePermission`; teacher toggle env | NFR-03 | 1 | S | A-01 | 401 and 403 helper tests; `TEACHER_CAN_VIEW_FEEDBACK=false` removes `feedback.view_own` |
| A-03 | Seed core: demo accounts, users, terms, cohorts | NFR-01 | 1 | S | Day 0 | All 5 demo accounts in `seed-plan.md` behave as listed |
| A-04 | Forced password change, `GET /me`, `POST /me/password` | PRT-03 | 2 | S | A-01 | `newuser@kit.example` is sent to /change-password until done |
| A-05 | Design system: theme tokens, `docs/design/DESIGN.md`, review D's first two pages as golden pages | NFR-10 | 1 to 2 | M | Day 0 | Merged and linked from `CLAUDE.md` by Dec 16; text contrast passes AA |
| A-06 | Contract v1.1: Excel-first import endpoints and template routes in `openapi.yaml` | PRT-05, SCH-12 | 2 | S | none | Approved and merged by Dec 17 |
| A-07 | Import library `src/lib/import/`: read .xlsx and .csv, build template, row preview types | PRT-05, SCH-12 | 2 | M | A-06 | Unit tests cover Excel time cells, text like 08:00, wrong headers, blank rows |
| A-08 | User admin: list, create, edit, deactivate, reset password | PRT-05 | 3 | M | A-02 | Deactivated user cannot log in; reset forces a password change |
| A-09 | User import from Excel template with row preview | PRT-05 | 4 | M | A-07, A-08 | Every row shows OK or an error before anything saves |
| A-10 | Timetable Excel import: template download, dry-run preview, confirm (moved from B) | SCH-12 | 4 to 5 | L | A-07; B-07 (conflict check and create-session functions in `schedule/index.ts`) | Each row OK or error with reason, including clashes with the database and earlier rows; Confirm saves only OK rows; creates the section if missing |
| A-11 | Clean-machine deploy test with Docker, README, HANDOVER.md | NFR-12 | 6 | M | all | A gets a running app with Docker on a clean Windows 11 machine or VM in under 10 min, following only the README |
| A-12 | Review PRs every day | NFR-15 | 1 to 6 | 30 min a day | none | No PR waits more than 24 hours |

If ahead (P1): AI-03 off switch, PRT-11 audit log (fill in `audit.ts`).

### B: Schedule

| \# | Ticket | Req IDs | Week | Effort | Needs | Done when |
|---|---|---|---|---|---|---|
| B-01 | Conflict engine as pure functions: room, teacher, cohort, shared student overlap; capacity warning | SCH-05, SCH-06, NFR-08 | 1 | M | none (no database) | Unit test per conflict type, including back-to-back classes (10:00 end, 10:00 start) not clashing; one check under 300 ms |
| B-02 | Terms API and admin page; real `getCurrentTerm()` | SCH-01 | 2 | S | A-02 (stub) | A second current term is rejected |
| B-03 | Cohorts and rooms API and pages | SCH-02, SCH-03 | 2 | M | A-02 (stub) | A room with sessions is deactivated, not deleted |
| B-04 | Courses, sections, enrollment (single student and whole cohort) | SCH-03 | 2 to 3 | M | B-03 | Enrolling a cohort adds every member |
| B-05 | Sessions API and form on the 15-minute grid, `/sessions/check`, 409 on clash | SCH-04, SCH-05, SCH-06 | 3 | M | B-01, B-04 | 409 message names the clashing section, time and room; over-capacity saves with a warning |
| B-06 | Seed schedule: rooms, courses, sections, sessions via greedy slot finder | NFR-01 | 3 | M | A-03, B-01 | Zero conflicts, one deliberate capacity warning, demo student and teacher have classes every weekday |
| B-07 | Real functions in `schedule/index.ts`: `getTodaySessions`, `getUserSectionIds`, `countOpenConflicts`, plus `checkSessionConflicts` and `createSession` for A's timetable import | PRT-04, SCH-12 | 3 | S | B-04, B-05 | D's dashboard shows real classes; A-10 can save sessions without touching schedule internals |
| B-08 | Student, teacher and room week timetables using D's grid | SCH-07, SCH-08, SCH-09 | 4 | M | D-02 | Mon to Sat, 07:00 to 21:00, with code, title, room, teacher |
| B-09 | Conflict report page | SCH-10 | 4 | S | B-01 | Empty list shows "No conflicts" |

If ahead (P1): SCH-11 export (.ics, print), SCH-09 free-room search.

### C: Feedback

| \# | Ticket | Req IDs | Week | Effort | Needs | Done when |
|---|---|---|---|---|---|---|
| C-01 | Submit service: receipt and response in one transaction, no link between them, 409 on second submit | FBK-04, FBK-05, NFR-02 | 1 | M | Day 0 factories | Schema test proves FeedbackResponse and FeedbackAnswer have no user, session, IP or time-of-day column |
| C-02 | Open forms for one section or a whole term; list and edit forms (admin) | FBK-02 | 2 | M | A-02 (stub), B-02 (stub) | One action opens every section of a term |
| C-03 | Seed feedback: template, forms, responses per `seed-plan.md` | FBK-01, NFR-01 | 2 to 3 | M | A-03, B-06 | Teacher demo has a 7-response and a 3-response form; seed passes the C-01 test |
| C-04 | Student pending list and submit page | FBK-03, FBK-06 | 3 | M | C-01 | Not enrolled or outside the window returns 403; a form takes under 3 minutes |
| C-05 | Real `getPendingForms`, `getTeacherFeedbackStatus`, `countOpenForms` in `feedback/index.ts` | PRT-04 | 3 | S | C-04 | D's dashboard shows real forms |
| C-06 | Results aggregation: counts, averages, distribution, text in random order, threshold 5 | FBK-07 | 3 to 4 | M | C-01 | Below threshold shows "Not enough responses yet (3 of 5)"; another teacher's section returns 403 |
| C-07 | Teacher feedback pages and toggle test with both settings | FBK-07, FBK-08 | 4 | M | C-06, A-02 | API test passes with the toggle true and false; menu item disappears when false |
| C-08 | Staff section report and term overview, sortable, filter by teacher and course | FBK-09 | 5 | M | C-06 | Admin opens any section in the same view as teachers |
| C-09 | Hardening: security headers, CSRF check, structured logger with no personal data or feedback text, health check, backup and restore script (moved from A) | NFR-04, NFR-14, NFR-16 | 5 | M | none | no high findings from `npm audit --omit=dev`; restore tested once; logs never contain feedback text |
| C-10 | Load seed size and load script (moved from A) | NFR-07 | 6 | S | B-06 | p95 API under 500 ms with `SEED_SIZE=load` |

If ahead (P1, in this order): AI-01 + AI-03 feedback summary (needs contract v1.2), FBK-12 reminder banner, FBK-11 export, FBK-10 trend, FBK-01 template editing.

### D: Portal, UX, QA

| \# | Ticket | Req IDs | Week | Effort | Needs | Done when |
|---|---|---|---|---|---|---|
| D-01 | App shell: navigation built from each module's `nav.ts`, menu filtered by `me.permissions`, mobile drawer | PRT-10, NFR-10 | 1 | M | A-05 (start on shadcn defaults) | Usable at 375 px and by keyboard |
| D-02 | Timetable grid component, data in by props, demo page with fixtures | SCH-07 to SCH-09 (UI) | 1 to 2 | M | none | Mon to Sat, 07:00 to 21:00, 15-minute rows; one day at a time on a phone; merged by Dec 22 |
| D-03 | Announcements API: audience rules, filtered list, pinned first, expired hidden | PRT-06, PRT-07 | 2 | M | A-02 (stub) | A teacher can target only own sections (reads `Section.teacherId`) |
| D-04 | Seed portal: 8 announcements per `seed-plan.md` | NFR-01 | 2 | S | A-03 | Every audience type appears once or more |
| D-05 | Announcement pages: list, detail, post form with Markdown | PRT-06, PRT-07 | 2 to 3 | M | D-03 | Title 1 to 120 chars, body up to 5,000 |
| D-06 | Edit and delete own announcements | PRT-08 | 3 | S | D-03 | Non-author, non-admin gets 403 |
| D-07 | `GET /dashboard` and the three role dashboards, built only from module `index.ts` functions | PRT-04 | 3 to 4 | M | Day-0 stubs; B-07 and C-05 by Jan 2 | Each role shows the SRS items with seed data |
| D-08 | Admin setup checklist | PRT-12 | 4 | S | D-07 | Ticks from live counts; hidden when all 5 are done |
| D-09 | Playwright E2E: one happy path per P0 page using demo accounts, run in CI | NFR-15 | 4 to 5 | L | pages merging | Green in CI on `main` |
| D-10 | Responsive, accessibility and strings pass on every P0 page | PRT-10, NFR-10, NFR-11 | 5 | M | all P0 pages | Lighthouse accessibility 90 or more; no horizontal scroll at 375 px |
| D-11 | Usability test with 3 to 5 classmates; `docs/USER_GUIDE.md` | NFR-09 | 6 | M | all | New student finds today's classes in under 10 seconds |

If ahead (P1): PRT-09 profile page; help C with the FBK-12 banner (it sits in D's shell).

## Hidden dependencies: who unblocks whom

A unblocks everyone in week 1; after that the chain runs B to A, C and D, and D to B. Each row below has an early workaround, so nobody sits idle while waiting. If a "Needed by" date slips, the provider says so in the team chat the same day.

| What | Provider | Consumers | Needed by | Work on meanwhile with |
|---|---|---|---|---|
| `requirePermission` and sessions | A (A-01, A-02) | B, C, D (every API route) | Sun Dec 13 | Day-0 stub with the final signature; unit-test services directly |
| Test factories | A (day 0) | B, C | Sun Dec 13 | Nothing else needed; this is the workaround for missing seed data |
| Design tokens and `DESIGN.md` | A (A-05) | D first, then all pages | Wed Dec 16 | shadcn default theme; restyling later is cheap |
| App shell and `nav.ts` registry | D (D-01) | B, C, A pages | Wed Dec 16 | Pages render standalone at their own route |
| `getCurrentTerm()` | B (B-02) | C (open forms), D (dashboard) | Sat Dec 19 | Day-0 stub returns the seeded current term |
| Contract v1.1 (Excel import) | A (A-06), JIM approves | A | Thu Dec 17 | Only A's own import tickets depend on it now |
| Timetable grid component | D (D-02) | B (B-08) | Tue Dec 22 | B lists sessions in a plain table until the grid lands |
| Sections, enrollments, sessions seed | B (B-06) | C (C-03, C-10), D (dashboard demo) | Sat Dec 26 | C and D tests build their own sections with factories |
| `checkSessionConflicts` and `createSession` in `schedule/index.ts` | B (B-07) | A (A-10 timetable import) | Sat Dec 26 | A builds file parsing, template and preview against the day-0 stub |
| Dashboard functions in `schedule/index.ts`, `feedback/index.ts` | B (B-07), C (C-05) | D (D-07) | Sat Jan 2 | Day-0 stubs return fixtures; D builds all three dashboards on them |
| Teacher's own sections | Schema (`Section.teacherId`) | C (FBK-07), D (PRT-06) | Now | Read the table with Prisma; no API call to B needed |
| Stable demo accounts and `data-testid`s | A (seed), every page owner | D (D-09 E2E) | Sat Jan 2 | Every page owner adds `data-testid` on main actions from the start |
| `audit()` calls | A (P1, PRT-11) | All admin actions | After week-5 gate | Day-0 no-op; call it now, it starts recording later |

B is still on the critical path: C's seed data, D's dashboard and A's timetable import all wait on B's sections, sessions and conflict engine. That is why B's list is the shortest. If B falls behind by week 3, D takes B-08 (timetable pages, since D built the grid) and A takes B-09 (conflict report).

## Week-by-week plan

The design gate falls on Tue Dec 22 and the feature gate on Tue Jan 12; the holiday weeks between them carry the smaller tickets.

_(Chart "6-week plan - 4 lanes, 2 gates" lives in the online doc.)_

Each week ends with these checks at the Friday integration call (week 2 and 5 checks are the SRS gates):

1.  **Week 1 (Dec 15):** all four laptops run the app and log in with seed accounts; conflict engine and submit service merged with tests; app shell visible.

2.  **Week 2 (Dec 22), design gate:** SRS approved by the team; contract v1.1 merged; import library and timetable grid merged; terms, rooms, courses and announcement screens work.

3.  **Week 3 (Dec 29):** sessions save with 409 on clashes; students submit feedback; announcements complete; full seed for schedule.

4.  **Week 4 (Jan 5):** timetables and conflict page live; feedback results respect the threshold; dashboards run on real data; user admin done.

5.  **Week 5 (Jan 12), feature gate:** all 30 P0 requirements pass with tests; E2E suite green in CI; both Excel imports work.

6.  **Week 6 (Jan 19):** usability test done; clean-machine deploy passes; README, user guide and handover notes complete; demo rehearsed twice.

## Integration points and merge order

Modules talk to each other only through `src/modules/<name>/index.ts`. A day-0 stub exists for every function below, returning fixtures, so callers build against it from the start. Changing a signature needs a PR approved by every caller.

| Function | Owner | Called by | Returns |
|---|---|---|---|
| `schedule.getCurrentTerm()` | B | C, D | The current term, or null |
| `schedule.getTodaySessions(userId, date)` | B | D (dashboard) | Today's classes with course code, title, room, time |
| `schedule.getUserSectionIds(userId, termId)` | B | C, D | Sections the user teaches or is enrolled in |
| `schedule.countOpenConflicts(termId)` | B | D (dashboard, checklist) | Conflicts plus capacity warnings |
| `schedule.checkSessionConflicts(draft, extraDrafts)` | B | A (timetable import) | Clashes for one proposed session against the database and earlier import rows |
| `schedule.createSession(input)` | B | A (timetable import) | The saved session; creates the section if missing |
| `feedback.getPendingForms(userId)` | C | D (dashboard) | Open forms the student has not submitted |
| `feedback.getTeacherFeedbackStatus(teacherId)` | C | D (dashboard) | Per own section: responses, enrolled, results visible or not |
| `feedback.countOpenForms(termId)` | C | D (dashboard, checklist) | Number of open forms |
| `portal.getLatestAnnouncements(userId, limit)` | D | D (dashboard) | Announcements visible to that user |
| `platform.countUsers()` | A | D (checklist) | User counts by role |

**Shared files (one owner edits; others ask in their PR)**

- `prisma/schema.prisma` and `docs/*.yaml|md`: A only. A contract change is a PR approved by JIM and announced in the team chat.

- `src/lib/rbac.ts`: A only. A new permission is a one-line PR to A.

- `package.json` and the lockfile: a new dependency goes in its own tiny PR; everyone runs `npm ci` after it merges.

- `src/components/ui/` (shadcn): add a component with `npx shadcn add` in its own PR; never edit generated files, wrap them inside your module instead.

- `prisma/seed.ts`, `CLAUDE.md`, `.github/`: A only.

**Merge order**

1.  Day 0 (A): scaffold, contracts, CI, stubs, factories. By Sun Dec 13.

2.  A-01 to A-03: real auth, permissions, seed core. By Sun Dec 13.

3.  D-01 app shell and A-05 design tokens. By Wed Dec 16.

4.  Week 2 onward: module PRs in any order, since they touch separate folders. Contract v1.1 by Thu Dec 17.

5.  Seeds in order core, schedule, then feedback and portal. By Sat Dec 26.

6.  B-07 and C-05 replace the dashboard stubs by Sat Jan 2; D-07 needs no change when they do.

7.  Feature gate Tue Jan 12: after it, only bug fixes and P1 work merge.

**Working rules**

- Branch names carry owner and requirement: `b/sch-05-conflict-409`.

- Keep PRs under about 400 changed lines; rebase on `main` every morning.

- Friday integration check (30 min, all four): pull `main`, `npm run db:reset`, `npm run dev`, click through all demo accounts, log bugs as issues. A also runs `docker compose up` on a clean checkout so the deploy path never breaks.

## Definition of done

A ticket is done only when its PR merges with every box below ticked. The same list goes in the PR template.

1.  Meets the SRS acceptance criteria for every requirement ID in the ticket, plus the "Done when" column above.

2.  At least one automated test per requirement ID, with the ID in the test name (`it('SCH-05 rejects a room clash with 409')`).

3.  Every new API route has a 401 test (no session) and a 403 test for each role that lacks its `x-permission`.

4.  Request bodies validated with Zod; responses match `openapi.yaml` (types generated, no hand-written copies).

5.  UI strings live in the module's `messages.ts`; the page works at 375 px and by keyboard, and main actions have a `data-testid`.

6.  Lint, typecheck, unit tests and E2E are green in CI.

7.  The author read every AI-written line and can explain it; one teammate reviewed and approved.

8.  No real personal data anywhere; no secrets outside `.env`.

9.  Module README section updated if setup, env vars or behaviour changed.

## Starter prompts for Claude Code

Paste your prompt as the first message of a new Claude Code session in the repo, after day-0 setup has merged. Start each later ticket with "Next ticket: \<ID\>. Plan first, then build."

**A (Ky Rasy)**

``` text
You are working on the KIT School System repo. I am A: lead, platform, design system and imports.
Read CLAUDE.md, docs/auth.md, docs/openapi.yaml, docs/seed-plan.md and prisma/schema.prisma first.
I own prisma/, src/lib/ (except logger.ts), src/app/(auth)/, the users admin and timetable import pages and routes, src/modules/platform/, docs/design/, .github/ and Docker files.
My tickets: A-01 to A-12 (Better Auth login with lockout, requirePermission, seed core, forced password change, design tokens and DESIGN.md, Excel import library, user admin, user import, timetable import, deploy docs, reviews).
Rules: never change the frozen contracts without saying so; keep the requirePermission signature from auth.md; the timetable import calls only functions exported from src/modules/schedule/index.ts; every route gets 401 and 403 tests; test names start with the requirement ID.
Start with A-01. Show me a plan before writing code.
```

**B (Schedule)**

``` text
You are working on the KIT School System repo. I am B: the Schedule module.
Read CLAUDE.md, SRS section 5.2, docs/openapi.yaml (operations with SCH- in x-requirements), docs/auth.md and prisma/schema.prisma.
I own src/modules/schedule/, the schedule pages and API routes listed in CLAUDE.md, and prisma/seed/schedule.ts. Do not edit files outside these; if something else must change, tell me and I will ask the owner.
Times are minutes since midnight in the database and HH:mm in the API. Classes run Mon to Sat, 07:00 to 21:00, on a 15-minute grid.
Start with B-01: the conflict engine as pure TypeScript functions with Vitest tests, no database. Cover room, teacher, cohort and shared-student clashes, back-to-back classes, and the capacity warning. Show me a plan first.
```

**C (Feedback)**

``` text
You are working on the KIT School System repo. I am C: the Feedback module, plus security hardening and ops.
Read CLAUDE.md, SRS sections 4.2, 5.3 and 7, docs/openapi.yaml (operations with FBK- in x-requirements), docs/auth.md section 5 (anonymity) and prisma/schema.prisma.
I own src/modules/feedback/, the feedback pages and API routes listed in CLAUDE.md, prisma/seed/feedback.ts, src/lib/logger.ts, scripts/backup/, scripts/load/ and the headers() block in next.config.ts. Do not edit files outside these.
Anonymity is the top rule: a FeedbackResponse must never be linkable to a user. Submission and Response are written in one transaction with no shared key, dates only, nothing logged.
Start with C-01: the submit service plus a schema test that fails if FeedbackResponse or FeedbackAnswer ever gains a user, session, IP or time-of-day column. Use tests/factories.ts for data. Show me a plan first.
```

**D (Portal, UX, QA)**

``` text
You are working on the KIT School System repo. I am D: portal, UX and QA.
Read CLAUDE.md, docs/design/DESIGN.md, SRS sections 5.1 and 7, and docs/openapi.yaml (announcements and dashboard operations).
I own src/modules/portal/, src/components/layout/, src/components/timetable-grid/, the dashboard and announcement pages and routes, e2e/ and docs/USER_GUIDE.md. Do not edit files outside these.
Every page must work at 375 px and by keyboard, keep UI strings in messages.ts, and put data-testid on main actions.
Start with D-01: the app shell, building the menu from each module's nav.ts and hiding items by me.permissions, with a mobile drawer. Use shadcn components. Show me a plan first, then check the result in Playwright at 1440 px and 375 px.
```
