# KIT School System: frozen contracts v1.0

Frozen 2026-12-09. Copy these into the repo as-is when it is created. Every teammate's AI agent codes against them. Changes go through a PR reviewed by the team lead.

| File | What | Checked with |
|---|---|---|
| `prisma/schema.prisma` | Data model (Prisma 7, PostgreSQL) | `prisma validate` passes; migration SQL applied cleanly to PostgreSQL 16 |
| `prisma.config.ts` | Prisma 7 config (DB URL, seed command) | |
| `prisma/sql/constraints.sql` | CHECK constraints and partial unique index Prisma cannot express. Append to the first migration | Applied cleanly to PostgreSQL 16 |
| `docs/openapi.yaml` | REST contract, OpenAPI 3.1, `/api/v1` | `redocly lint`: valid, 1 warning (health check has no 4xx, intended) |
| `docs/auth.md` | Better Auth setup, roles, permission map, row-level rules, anonymity, required tests | |
| `docs/seed-plan.md` | Dummy seed data and demo accounts | |

`docs/openapi.yaml` replaces the `docs/api.md` named in the SRS. Each operation carries `x-permission` and `x-requirements` (SRS IDs) so agents and tests can trace it.

## Assumptions (made instead of staff interviews)

| # | Assumption | SRS open question |
|---|---|---|
| A1 | Scoring of "ease of introduction" unknown: optimise for one-command deploy, clean demo, good docs | Q1 |
| A2 | Feedback threshold is 5 responses (min allowed 3) | Q7 |
| A3 | Teachers see their own sections' aggregated ratings and text answers (`TEACHER_CAN_VIEW_FEEDBACK=true`) | Q6 |
| A4 | Conflicts checked: room, teacher, cohort, shared student. No lunch-break or max-hours rules | Q4 |
| A5 | Timetables arrive as Excel (.xlsx) or CSV with columns courseCode, sectionLabel, day, start, end, roomCode, teacherEmail, plus optional cohort and capacity (changed from CSV-only in v1.1) | Q3 |
| A6 | Default feedback template is the 6 rating + 2 text set in FBK-01 | Q5 |
| A7 | Email/password only; no SSO in MVP. Emails use `@kit.example` (reserved domain) | Q8 |
| A8 | Hosted on one campus server or VM with Docker; single app container | Q9 |
| A9 | No special security standard beyond OWASP Top 10 basics in NFR-04 | Q10 |
| A10 | English UI only, strings per module for later Khmer | Q11 |
| A11 | Classes run Mon to Sat, 07:00 to 21:00, 15-minute grid; times stored as minutes since midnight | |
| A12 | A student belongs to exactly one cohort at a time | |
| A13 | Timestamps in UTC, UI shows Asia/Phnom_Penh | |

## Changes vs SRS v1 (SRS updated to match)

1. Tables: added `FeedbackTemplate`, `FeedbackTemplateQuestion` (forms copy the template), `AuditLog` (PRT-11), `LoginThrottle` (per-email lockout), plus Better Auth's `Session`, `Account`, `Verification`.
2. `ClassSession` stores `startMin` / `endMin` (Int). API still uses `HH:mm`.
3. `FeedbackForm` gets `termId` and `createdById`; `FeedbackAnswer` gets `boolValue` for YES_NO.
4. Anonymous tables use `cuid(2)` IDs, which carry no timestamp (cuid v1 does).
5. Auth routes are Better Auth's native `/api/auth/sign-in/email` and `/api/auth/sign-out`, not `/api/v1/auth/*`.
6. New endpoints: `GET /dashboard`, `GET|POST /cohorts`, `PATCH /cohorts/{id}`, `PATCH /terms/{id}`, `PATCH /courses/{id}`, `GET|PATCH /sections/{id}`, `DELETE /sections/{id}/enrollments/{studentId}`, `GET /users/{id}`, `POST /users/{id}/reset-password`, `GET /feedback/forms`, `PATCH /feedback/forms/{id}`, `GET /feedback/trend`, `GET /audit-log`. Timetables take `?format=ics`.
7. `GET /me` also returns `permissions`.
8. Seed emails `@kit.example` instead of `@example.kit.edu` (`kit.edu` is a real university domain).

## v1.1 (2026-12-11, ticket A-06, approved by the lead)

Additive only: nothing a v1.0 client could rely on changes. Source: SRS section 1 "Contract impact".

| Change | Detail |
|---|---|
| `POST /users/import` | Also accepts `.xlsx` (and still `.csv`). New `dryRun` form field. Response is `ImportResult`: the old `ImportReport` (`created`, `skipped`, `errors`) plus `dryRun`, `total` and per-row `rows` (`ok` or `error` with messages). |
| `GET /users/import/template` | New. The Excel template (header, example row, instructions). |
| `POST /sessions/import` | New. Timetable import from `.xlsx` or `.csv` with `dryRun` and optional `termId`. Each row is checked with the same conflict rules as saving a session, against the database and earlier rows. Saves only `ok` rows. |
| `GET /sessions/import/template` | New. The Excel template for the timetable. |
| Schemas | New `ImportRowResult` and `ImportResult` (`allOf` `ImportReport`). `info.version` is 1.1.0. |

`tests/openapi-contract.test.ts` checks that every operation has `x-permission` and `x-requirements`, that permissions match `src/lib/rbac.ts`, that every `$ref` resolves, and that the v1.1 additions are present without changing `ImportReport`.
