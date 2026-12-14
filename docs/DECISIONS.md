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

## A-03

- [A-03] Seed users are created with Better Auth's own password hasher (`better-auth/crypto`) and inserted with Prisma. `auth.api.createUser` needs the admin plugin, which is not enabled; the hashes still match what sign-in checks.
- [A-03] The orchestrator (`prisma/seed.ts`) empties every table first (`prisma/seed/wipe.ts`), so module seeds can assume empty tables. The five demo accounts count towards the totals (134 users on demo size).
- [A-03] Bulk fake users get password `Temp1234!` with `mustChangePassword = true`, like admin-created accounts; one hash is computed per password and reused, so the `load` size seeds in seconds.
- [A-03] The seed uses `@faker-js/faker` and `tsx` (dev dependencies), so it runs from a source checkout, not inside the production image.
- [A-03] GAP: the 10 sample AuditLog rows in docs/seed-plan.md are not seeded; PRT-11 (P1) owns the audit log.

## A-04

- [A-04] "Is this session usable?" lives in one place, `src/lib/session.ts` (`getValidSession`), used by `requireSession`, the proxy and the login and change-password pages, so they cannot disagree (a disagreement is a redirect loop for deactivated users).
- [A-04] The proxy now validates the session against the database (it runs on Node), not just the cookie, so the forced password change and deactivation are enforced on pages. Cost: one session lookup per page request, fine at KIT's size.
- [A-04] `requireSession(req, { allowPasswordChangePending })` answers 403 `PASSWORD_CHANGE_REQUIRED` by default, so every route is blocked until the password is changed; only `GET /me` and `POST /me/password` opt out. `requirePermission` keeps its signature and inherits the block.
- [A-04] `POST /me/password` returns 204 and forwards Better Auth's fresh session cookie (other sessions are revoked); the new password must differ from the current one; a wrong current password is 400 with `fieldErrors.currentPassword`.
- [A-04] Changing the password starts a new session, so it also restarts the 7-day absolute timer.
- [A-04] Fixed an earlier deviation: validation errors now return `details: { fieldErrors, formErrors }` as `openapi.yaml` says (was `details.issues`).
- [A-04] GAP: only sign-in has the failed-attempt lockout; guessing the current password on `POST /me/password` needs an already valid session and is not counted.

## A-05

- [A-05] Brand is a blue primary on neutral greys (KIT's real brand colours were not available); shadcn token names are kept so every component works unchanged. Only `src/app/globals.css` defines colours, and only A changes them.
- [A-05] Contrast is enforced by `tests/design-contrast.test.ts` (text 4.5:1, focus ring and input borders 3:1, plus the tinted button and badge states), in both themes. It caught two real failures while tuning (primary hover, dark destructive hover).
- [A-05] `input` border is darker than `border` so empty fields are visible (WCAG 1.4.11); `border` stays light and decorative.
- [A-05] Added semantic `success`, `warning` and `info` tokens (text and 10% tint) for open, over-capacity and scheduled states; `chart-1..5` are fills only, never behind text.
- [A-05] The app is light only. Dark tokens exist and are tested, but there is no theme provider or toggle, and the toaster is pinned to `theme="light"` so it does not follow the OS setting.
- [A-05] Shared `PageHeader`, `LoadingState`, `EmptyState`, `ErrorState` live in `src/components/patterns/` (not in D's `layout/` folder) so every module uses the same three states from day one.
- [A-05] GAP: "review D's first two pages as golden pages" cannot happen yet because D has not delivered them. `/login` and `/change-password` are the golden form pages; the shell and list golden pages get added to DESIGN.md section 10 when D's PRs arrive.

## A-06

- [A-06] This is the one sanctioned edit of a frozen contract: the SRS (section 1, "Contract impact") plans contracts v1.1 for the Excel imports and the lead assigned the ticket. It is strictly additive, recorded in `docs/CONTRACTS.md`, and `info.version` is now 1.1.0.
- [A-06] Dry run and confirm are the same call: upload the file with `dryRun=true` to preview, then again with `dryRun=false` to save. No server-side upload storage or preview ids; confirm re-validates, so it reports the truth if the data changed in between.
- [A-06] `ImportResult` extends `ImportReport` with `allOf`, so anything written against v1.0 (`created`, `skipped`, `errors`) still works; `skipped` counts rows with status `error`.
- [A-06] Imported users get random temporary passwords, returned once in each created row (`temporaryPassword`) of the non-dry-run response, because there is no email delivery. Never on a dry run, never in `values`.
- [A-06] Timetable import columns: `courseCode`, `sectionLabel`, `day`, `start`, `end`, `roomCode`, `teacherEmail`, optional `cohort` and `capacity` (SRS assumption A5 as amended). The course and room must already exist; only a missing section is created. Its capacity is `capacity`, else the cohort's student count, else the room capacity, because `Section.capacity` is required and the SRS names no default.
- [A-06] Limits: 5 MB and 2,000 data rows for both imports. File-level problems (wrong headers, too many rows, unsupported type) are 400 `VALIDATION` with `details.fieldErrors.file`.
- [A-06] `tests/openapi-contract.test.ts` now guards the contract (every operation has `x-permission` and `x-requirements`, permissions match `rbac.ts`, refs resolve), parsing the YAML line by line so no dependency is added.

## A-07

- [A-07] One import library for both imports (`src/lib/import/`): `readTable` (xlsx and csv), `buildTemplate`, cell parsers, and row-result builders typed from the generated API types. A-09 and A-10 only add their own column lists and row rules.
- [A-07] Files are recognised by content first (a zip is Excel, even if renamed), then by extension. Old `.xls` and any other type get a clear message; they are not read.
- [A-07] CSV is parsed by a small RFC 4180 reader instead of exceljs's CSV support: it handles the semicolon delimiter Excel uses in many locales, the UTF-8 byte order mark, and falls back to Windows-1252 for older exports, and it is fully covered by tests.
- [A-07] Headers match ignoring case, spaces and punctuation ("Course Code", "course_code"), plus per-column aliases. Extra columns are ignored and reported; a missing required column, a repeated column, or no recognisable header is a whole-file error naming what to fix.
- [A-07] Row numbers match the sheet: row 1 is the first line under the header and blank lines still count, so "row 7" in a message is row 7 under the header in Excel. Blank and whitespace-only rows are skipped.
- [A-07] Times are accepted as Excel time cells, a fraction of a day, "08:00", "8:00", "08:00:00" and "8:00 AM"; they are rounded to the nearest minute so Excel's float noise cannot turn 08:00 into 07:59. Days accept Mon to Sat, full names, or 1 to 6; Sunday is refused with a message, as the contract says.
- [A-07] The template keeps examples on the Instructions sheet, not as a row in the data sheet, so an unedited template can never create sample records (header notes and dropdowns show the format in place). DEVIATION: the contract's description of the template routes says "one example row"; that wording is non-normative and is left as is until the next contract PR.
- [A-07] GAP: an `.xlsx` is a zip, and exceljs loads the whole workbook into memory, so a small upload (limit 5 MB) can expand a lot. Only admins can upload (`users.manage`, `schedule.manage`), and the row cap stops reading early; a streaming reader is the fix if this ever matters.

## A-08

- [A-08] Creating a user generates a 12 character temporary password (OS random source, no look-alike characters), stores only its Better Auth hash, sets `mustChangePassword`, and returns it once with `Cache-Control: no-store`. Reset does the same, deletes all the user's sessions and clears any sign-in lockout, so the new password works at once.
- [A-08] Emails are stored lower-case and are unique case-insensitively; they cannot be edited (`UserUpdate` has no email field). A duplicate email or student code is 409 with the message under the field (`details.fieldErrors`), the same shape as a validation error.
- [A-08] Student rules: a student needs a student code (upper-cased); only students have a student code or a cohort. Changing a student into another role clears both; changing someone into a student requires a code.
- [A-08] Safety rules not in the contract: an admin cannot deactivate, demote or reset their own account (409). That also guarantees one active admin remains, since only an active admin can make the call, so there is no separate "last admin" rule. A teacher who still teaches sections cannot change role (409); reassigning sections is the schedule module's job.
- [A-08] GAP: two admins deactivating each other at the same moment could still leave no active admin; recovery is `npm run db:seed` on a fresh install or editing the database. Accepted for MVP.
- [A-08] `platform.countUsers()` is real and counts active users only; a deactivated person is not a user for the dashboard or the setup checklist.
- [A-08] The admin page (`/admin/users`) reads and writes through the typed API client, like any other client of the contract. The cohort dropdown reads cohorts straight from the database (read-only) because the cohorts API belongs to B and does not exist yet.
- [A-08] Row actions are plain buttons (Edit, Reset password, Deactivate or Reactivate), not a dropdown: fewer clicks and simpler for keyboard and screen readers. Deactivate and reset ask for confirmation naming the person.
- [A-08] The temporary password dialog only closes with its Done button (Escape and outside clicks are ignored), because the password is shown once. This was caught in browser testing: the stock alert dialog closed on Escape.
- [A-08] Audit calls (`user.create`, `user.update`, `user.deactivate`, `user.reactivate`, `user.reset_password`) are in place and record field names only; they start recording when PRT-11 fills in `audit()`.
- [A-08] GAP: no E2E spec for the page (`e2e/` belongs to D, D-09); it was checked in a real browser at 1440 px and 375 px instead.

## A-09

- [A-09] The preview and the real import are the same call with and without `dryRun` (the contract's design), and the file is validated again on confirm, so a row that became invalid in between (someone created that email) is reported as an error instead of being saved wrongly.
- [A-09] Every problem of a row is reported at once, in plain sentences: bad email, unknown role, missing or not-allowed student code, unknown cohort name (matched ignoring case), and duplicates against existing users and against earlier valid rows of the same file ("already on row 1"). Row numbers match the sheet; blank rows are skipped but counted.
- [A-09] The same schema as `POST /users` (`createUserSchema`) has the last word on every row, so the two paths cannot disagree about what a valid user is.
- [A-09] Saving runs as one batch transaction (fast: no per-row round trips), falling back to one row at a time if anything in the batch fails, so one bad row cannot stop the others and the failing row gets its own message. Hashing (about 22 ms per user in parallel on Node's thread pool) dominates: about 45 seconds for the 2,000 row maximum, 2 to 11 seconds for the typical 100 to 500.
- [A-09] Every created user has their own random temporary password, returned once in the confirm response (`temporaryPassword`, never in `values`, never on a dry run, `Cache-Control: no-store`). The dialog shows them with a "Download passwords (CSV)" button and can only be closed with Close, because the passwords cannot be shown again.
- [A-09] The passwords CSV neutralises spreadsheet formulas (a name or email starting with `=`, `+`, `-` or `@` gets a leading apostrophe) and has a byte order mark so Excel reads accents correctly. `src/lib/csv-export.ts` is tested.
- [A-09] Fixed a design-rule slip from A-08: the filter row used an arbitrary Tailwind grid value; it now uses the standard 4 column grid.
- [A-09] GAP: the extra columns of an uploaded file are ignored without telling the admin (the contract has no field for it). GAP: no committed E2E spec (`e2e/` is D's); the flow was checked in a real browser at 1440 px and 375 px.

## A-10

- [A-10] The timetable import is built against the schedule module's fixed day-0 signatures (`checkSessionConflicts(draft, extraDrafts)`, `createSession(input)`) and calls only `@/modules/schedule` (its `index.ts`). Clash rules and saving belong to B; A owns the file reading, the data checks, the draft building and the reporting.
- [A-10] Courses, rooms, teachers, cohorts, terms and existing sections are only read straight from the database (allowed for shared tables); nothing of the schedule module's tables is written by the import.
- [A-10] Row checks owned here: the course and the room exist and the room is active; the teacher is an active TEACHER; the cohort exists; day Mon to Sat; times inside 07:00 to 21:00 on the 15 minute grid with the end after the start; capacity a whole number 1 to 1000; the section label is upper-cased. A section that exists must have the same teacher, and so must earlier rows of the file that name it; the exact same session twice is reported as such.
- [A-10] Preview and save run the same check, passing the earlier valid rows as `extraDrafts` (a copy, not the live list), so what the admin sees in the preview is what the import does. Rows that already have errors are never sent to the schedule module.
- [A-10] The term comes from an optional `termId` field and defaults to the current term (404 if neither exists). Clash and capacity answers from the schedule module become one plain sentence each (room, teacher, cohort, shared students; "Room B201 holds 30 but 35 students are enrolled" is a warning on an OK row).
- [A-10] `capacity` from the file is passed in the draft as an extra optional field (`SessionDraft & { capacity }`) because `SessionDraft` has no such field and B's folder is not edited here. NOTE FOR B (B-07): honour `draft.capacity` when creating a missing section (else cohort size, else room capacity); until then the column is ignored by the stub.
- [A-10] GAP, until B-07 lands: `checkSessionConflicts` is a stub that reports no clash and `createSession` saves nothing. The preview therefore cannot find clashes with the existing timetable yet, and confirming is refused: when `createSession` returns a stub session the import stops with "The timetable cannot be saved yet ... Nothing was saved" (500) instead of claiming sessions were saved. Tests use a fake schedule engine; the whole flow becomes real when B replaces the stubs, with no change here.
- [A-10] The row preview list is a shared pattern (`ImportRowList`) used by both imports; the users import dialog was switched to it.
- [A-10] Fixed a flaky test from A-03 (it looked for `1234` inside a random password hash); it now checks the hash format.
- [A-10] The ESLint ownership map lists `src/app/api/v1/sessions/**` for the schedule module, so `sessions/import/**` (platform's) has its own override that wins.
- [A-10] GAP: with the real engine each row costs one conflict check (B targets under 300 ms), so a very large file takes proportionally longer to preview and to save; no committed E2E spec (`e2e/` is D's).

## A-11

- [A-11] A fresh container had no users, so nobody could sign in after `docker compose up`. A start-up step (`scripts/bootstrap.ts`, run after the migrations) now acts only when the database has **no users at all**: `SEED_DEMO=true` loads the demo data (showcase), else `FIRST_ADMIN_EMAIL` creates one admin whose temporary password is printed once in the container log. With users present it does nothing, so restarts and updates can never wipe or overwrite data; a deactivated lone user still counts as "has users".
- [A-11] `tsx` and `@faker-js/faker` moved from dev to runtime dependencies (the start-up step and the demo seed run inside the image). Image size grows slightly; the image is about 1.6 GB mainly because `prisma migrate deploy` needs the full Prisma tooling.
- [A-11] `scripts/reset-admin.ts` is the way back in when the only administrator's password is lost: `docker compose exec app npx tsx scripts/reset-admin.ts <email>`. It works only for an existing ADMIN, reactivates it, issues a one-time password, signs it out everywhere and clears a lockout. Whoever can run it already controls the server and database.
- [A-11] The clean-clone test found that the Docker image had not been buildable since A-02: `.dockerignore` excluded `tests/` and `e2e/` while `next build` type-checks the test files that import them. Fixed (they stay in the build context, never in the final image) and CI now builds the image on every PR (job `docker`, not a required check).
- [A-11] Clean-machine test, done on a fresh `git clone` with no `node_modules` and no `.env`, an emptied build cache and its own compose project and ports, following only the README: cold build and start 368 s (about 6 min), healthy 13 s after start; first admin from the log, forced password change, restart safe; second run with `SEED_DEMO=true`: healthy in 27 s, 134 users, every demo login behaves as listed, an edit survives a restart. LIMITS OF THE TEST: it ran on the lead's machine (base images already downloaded, so a truly fresh machine adds the one-off download of about 0.6 GB), not on a separate Windows 11 machine or VM.
- [A-11] The deployed database is still called `kit_dev` (the name the compose file and the init script already use); renaming it would not match volumes that already exist. Noted in HANDOVER.
- [A-11] GAP: backups are a documented `pg_dump` one-liner until C-09 delivers a tested script; HTTPS is left to a reverse proxy (documented); the first-admin password stays in the container log until the container is recreated.

## A-12

- [A-12] A-12 is a daily habit, not a feature, so what was built is what makes "no PR waits more than 24 hours" checkable: `CODEOWNERS` now lists the three teammates, so GitHub asks the right reviewer by itself; a scheduled workflow (every 6 hours) labels a PR `review-overdue` and tags the lead when it has no review after 24 hours, and removes the label when a review is submitted; `docs/REVIEW.md` is the checklist and routine.
- [A-12] The CODEOWNERS logins were matched to the owners by the names on the GitHub profiles (Chhan Sophanyrauth = `Sophanyrauth` for B, Lim Hokan = `limhokan24-glitch` for C, Sok Sophorn = `Sophorn-Sok` for D) and checked for write access; fix a line if a login is wrong. The last matching line wins, so the lead's `sessions/import` path comes after B's `sessions/` folder.
- [A-12] The 24 hours count from when the PR was opened, only for non-draft PRs with no review at all; any review (even "changes requested" or a comment) counts as the first review. The reminder comment contains only fixed words and numbers, never the PR title, so a PR cannot inject text into the workflow or the comment.
- [A-12] The lead's own PRs: the ruleset needs one approval, so a teammate reviews them; the admin bypass is for when no teammate can review in time, and the PR should say so (written in docs/REVIEW.md). A-01 to A-11 were merged by the lead with the admin bypass, and no teammate reviewed them; from now on the teammates review each other and the lead.
- [A-12] GAP: the workflow can only be run after it is merged to `main` (scheduled and manual triggers use the default branch), so its first real run is after this PR; the script logic is unit-tested and the script was run in dry-run mode against the real repository.
- UI wording: "Student code" is shown as "Student ID" and "Cohort" as "Batch" (KIT says Batch 12, 13). Only the visible text changed; API fields, DB columns and the import template column headers (`studentCode`, `cohort`) keep their frozen names. Seed batches are named "SE Batch 12" to "SE Batch 15" and "TM Batch 12" to "TM Batch 15" (Year 4 = Batch 12 down to Year 1 = Batch 15), TM replaces IT in the demo programmes; `docs/seed-plan.md` and the SRS examples were updated at the lead's request. Batch numbers go up every intake, so the names are not renamed each year.
- The "under about 400 changed lines" PR size guideline is removed (CLAUDE.md, docs/REVIEW.md, docs/TASKS.md) at the lead's request; PR size is no longer a review point. One ticket per PR still applies.
- Dialog, alert dialog and sheet backdrops blur the page behind much more (`backdrop-blur-xs` to `backdrop-blur-xl`) so text behind a dialog is not half readable and distracting. Edited in `src/components/ui/` in its own PR, as CLAUDE.md requires.
- Users table: row actions moved into one "..." menu (Edit, Reset password, Deactivate in red) and the name opens Edit; status is a dot and a word, "Waiting for first sign-in" (was the "Must change password" badge) is quiet grey text; deactivated users are greyed out; empty cells show a dash. Fewer things competing for attention on every row. This is the pattern for other admin tables.
- The plan is now three weeks, not six (lead's decision, 14 Dec 2026): week 1 ends 18 Dec, week 2 24 Dec, week 3 29 Dec. GitHub milestones Week 4 to 6 are closed and all open tickets were moved into weeks 1 to 3 by dependency; the Week column and week-by-week plan in docs/TASKS.md match. Risk: about 28 tickets for three people in 15 days including the holidays, so expect the usability test and hardening to slip first.
- CLAUDE.md now tells every Claude Code session to, before planning, fetch and update `main`, read the ticket's GitHub issue with its comments, and check for an open PR or branch on the same ticket (and to ask for the ticket if none is named). It also allows the lead to take over a teammate's ticket after commenting on the issue and assigning it to themselves; the folder owner still reviews. Requested by the lead on 14 Dec 2026 to finish the three-week plan. Gap: this only works on laptops where `gh` is installed and logged in (docs/setup), and a session that ignores CLAUDE.md can skip it.
- Owners confirmed by the lead on 14 Dec 2026: B Chhan Sophanyrauth (@Sophanyrauth), C Lim Hokan (@limhokan24-glitch), D Sok Sophorn (@Sophorn-Sok). The "placeholder" notes were removed from docs/TASKS.md, CLAUDE.md and .github/CODEOWNERS.
- [D-01] Taken over by the lead from Sok Sophorn (issue comment, 14 Dec 2026). The app shell is `src/components/layout/` plus a `layout.tsx` in each of `(admin)` and `(portal)`. The menu is every module's `nav.ts` joined and filtered with `can(role, permission)` on the server (not a `GET /me` call from the browser: same permissions, one request fewer). ESLint now lets any file read `@/modules/*/nav` (static menu entries only) and treats `src/components/{layout,timetable-grid}` as portal-module folders.
- [D-01] The skip link targets a `div#main-content` around the page, not the `main` element, because existing pages (A, C) already render their own `main`; two `main` landmarks would be invalid. GAP: with 15 links for an admin the menu is long; group it into sections once the schedule pages exist. No E2E spec here (D-09).
- [D-02] Taken over by the lead from Sok Sophorn (issue comment, 14 Dec 2026). `TimetableGrid` (`src/components/timetable-grid/`) takes `entries` (the `TimetableEntry` type from openapi) and draws Mon to Sat, 07:00 to 21:00, one 1.5 rem row per 15 minutes. B-08 imports it from `@/components/timetable-grid`; for a room timetable pass `hide={["room"]}`, for a teacher timetable `hide={["teacher"]}`.
- [D-02] Overlapping classes (a clash or a shared student) are drawn side by side in lanes, so none hides another; lane width is per day, not per overlap group (simple over clever). Classes on a Sunday or outside 07:00 to 21:00 are not drawn but counted in a visible note, never dropped silently. Phone: a day picker (buttons with aria-pressed) shows one day; from md all six days show. Colours come from the chart tokens, chosen by course code.
- [D-02] The demo page is `/dashboard/timetable-demo` (example data only, any signed-in user). It sits in D's dashboard folder; delete it when the real timetable pages exist if nobody wants it.
- [D-03] Taken over by the lead from Sok Sophorn (issue comment, 14 Dec 2026). Announcements API: `GET` list, `GET {id}` and `POST`; `PATCH` and `DELETE` come with D-06. Visible to a viewer: ALL, their role (ROLE_STUDENT / ROLE_TEACHER), their batch, a class they are enrolled in or teach, and anything they wrote themselves. Whoever has `announcements.post_all` sees and manages every announcement (this stands in for "admin", so no role name is compared outside rbac.ts).
- [D-03] Expired announcements are hidden from the list for everyone; `GET {id}` of an expired one is 404 for a reader and still opens for its author and for `announcements.post_all`, so they can edit or delete it. A hidden and a missing announcement give the identical 404 body. A class or batch that does not exist is a 400 on that field; a teacher posting to a class they do not teach is a 403 on `sectionId`.
- [D-03] `portal.getLatestAnnouncements` is real now (same rules; unknown or deactivated user gets an empty list). Body Markdown is stored as sent and sanitised when drawn (D-05), as the contract says. `audit()` is called on create (no-op until PRT-11).
- [D-04] The portal seed makes 6 announcements now and 8 once the schedule seed (B-06) has created classes, because the 2 SECTION ones need a class taught by the demo teacher. It skips them with a log line until then. Load size tops up to 30.
- [D-05] No Markdown package (no new dependencies in a feature PR): `src/modules/portal/markdown.ts` reads paragraphs, lists, bold, italic and http(s) links into plain data and React draws it, so HTML in a body is only ever text. Lists show a plain preview; the post form offers a teacher only their own classes.
- [D-06] Edit sends only the fields that changed, so fixing a typo is not re-checked against the class. A batch or class can only be sent together with `audience` (changing it clears the old target). Anyone who can read an announcement but did not write it gets 403 on edit/delete; one they cannot read is 404. The form's date-time field is read as Cambodian time (UTC+7).
- [D-07] The dashboard (`/dashboard`, `GET /api/v1/dashboard`) is picked from permissions: users.manage or schedule.manage = admin, feedback.submit = student, otherwise teacher. Classes, forms and conflict counts come only from the other modules' `index.ts`, so they show example data until B-07 and C-05 land; rooms and class counts read the shared tables. Dates use Cambodian time. The setup checklist is D-08.
- [A] KIT brand theme from the school logo (green `#025E51` primary, gold `#D6B544` accent, ivory page), Fraunces for headings, logo in `public/kit-logo.png` used in the shell, login and dashboard. New tokens `brand`, `brand-foreground`, `brand-muted-foreground`, `gold`, `gold-foreground`, all contrast-tested. DESIGN.md updated (fonts, shadows, motion).
- [A] Typography: one font, Inter (replaces Geist and Fraunces; Atkinson Hyperlegible was tried and dropped because of its slashed zero). The gold line under headings is removed. Scale raised (13 px minimum, 15 px UI text) with line height 1.5 or more, reading width capped at 65ch, no all-caps labels, muted text a little darker. Rules and sources in DESIGN.md "Typography".
- [A] UI polish: white sidebar with icons and an Administration group, account menu (change password, sign out), green as the only accent (gold only in the logo), dashboard sections share one card layout with equal heights and the "View ..." link in the header. Menu labels shortened (Home, Timetable, Room schedules, Feedback, Feedback results), including in schedule and feedback messages.ts; owners review via CODEOWNERS.
- [A] Dashboard sections: headings on the page, only content boxed (no box inside a box), boxes fit their content; page width max-w-5xl (Notion-style restraint).
- [A] Menu labels are one word each (Home, Announcements, Timetable, Rooms, Feedback, Results, Users, Terms, Cohorts, Rooms, Courses, Sections, Import, Conflicts, Forms, Reports); the Administration heading gives the context.
