# KIT School System: handover

For whoever runs and looks after this system after the capstone: KIT IT, the next student team, a maintainer. Plain language first; the technical detail is linked. How to deploy step by step is in [README.md](README.md) ("Deploy with Docker"). Why things were decided as they were, and what is still missing, is in [docs/DECISIONS.md](docs/DECISIONS.md).

## 1. What this is

A web system for KIT with three parts:

- **Portal:** sign-in, a dashboard for each role, announcements.
- **Schedule:** terms, rooms, courses, sections, weekly timetables, clash checking, timetable import from Excel.
- **Class feedback:** anonymous feedback forms per class, results for teachers and staff.

Everything runs as one web application plus one PostgreSQL database, started with Docker. Roles: **Student**, **Teacher**, **Admin** (the president and management use Admin for now). All people in the demo data are made up.

> Status when this was written: the platform part is finished (sign-in, users, imports, design system, deployment). The schedule, feedback and portal parts are built by the other team members; check [docs/TASKS.md](docs/TASKS.md) and the pull requests for what has landed. Parts that depend on unfinished work say so below.

## 2. Install and update

- Install: follow [README.md](README.md), "Deploy with Docker". About 10 minutes the first time (a cold build and start took 6 minutes in the test run, plus a one-off download of the base images).
- Update to a newer version: `git pull`, then `docker compose up -d --build`. Database changes apply automatically at start-up and your data is kept.
- Stop: `docker compose down` (data kept). Start: `docker compose up -d`.
- Check it is alive: open `http://<your address>/api/health`. It answers `{"status":"ok","db":"ok"}`. Docker also checks this every 15 seconds.

## 3. Settings

All settings live in the `.env` file next to `docker-compose.yml` (copy `.env.example`; never share or commit `.env`). Change one, then `docker compose up -d`.

| Setting | What it does |
| --- | --- |
| `BETTER_AUTH_SECRET` | Secret that protects sign-in sessions. Required. Long and random. If you change it, everyone is signed out. |
| `BETTER_AUTH_URL` | The address people use, for example `https://school.example`. Sign-in only works from this exact address. |
| `FIRST_ADMIN_EMAIL`, `FIRST_ADMIN_NAME` | Creates the first administrator, but only while the database has no users (section 4). |
| `SEED_DEMO` | `true` loads dummy demo data, but only while the database has no users. Never for real use. |
| `TEACHER_CAN_VIEW_FEEDBACK` | `true` (default): teachers see the feedback results of their own classes. `false`: they do not. Takes effect after a restart. |
| `DB_PORT` | Host port of the database if 5432 is taken. Not needed for the app itself. |

## 4. The first administrator, and getting back in

- **First start:** set `FIRST_ADMIN_EMAIL` and start. The administrator's temporary password is printed once in the log: `docker compose logs app`, look for the box "FIRST ADMINISTRATOR CREATED". Sign in and choose a new password. This only happens while the database has no users, so a restart never creates or changes accounts.
- The log keeps that line. Once the password has been changed it is useless; if you want it gone, `docker compose down` and `docker compose up -d` start the container with a fresh log.
- **Lost the only administrator's password** (or the account was deactivated): on the server run
  `docker compose exec app npx tsx scripts/reset-admin.ts admin@school.example`
  It prints a new one-time password, signs that admin out everywhere and clears any sign-in lockout. It only works for an existing administrator and touches nobody else.
- **A forgotten password of anyone else:** an administrator opens Users, chooses Reset password, and gives the new temporary password to the person. There is no "forgot password" email: the system sends no email.

## 5. Everyday administration

- **People:** Users page (`/admin/users`): create, edit, deactivate or reactivate, reset password, search and filter. There is no delete: deactivating keeps the history and signs the person out at once. A new or reset account gets a temporary password shown **once**; if it is lost, reset it again. The person must change it at first sign-in.
- **Safety rules:** you cannot deactivate, demote or reset your own account (ask another admin). A teacher who still teaches sections cannot change role until those sections are reassigned.
- **Many people at once:** "Import from Excel" on the Users page. Download the template, fill in one person per row, choose the file, Check file. Every row shows OK or Error with the reasons, and nothing is saved until you press Import. Download the passwords file straight away: it cannot be produced again. 2,000 people take about a minute.
- **Timetable import** (`/admin/timetable-import`): same idea for class sessions. Pick the term, download the template, check, import. The course and the room must exist already; a missing section is created. **Until ticket B-07 is merged the clash check is a placeholder and saving is switched off**; the page then says nothing was saved.
- Excel details the importer already copes with: times typed as `8:00` or `8:00 AM`, real Excel time cells, headers in any capitals, semicolon CSV files, UTF-8 files. Limits: `.xlsx` or `.csv`, 5 MB, 2,000 rows; old `.xls` must be saved as `.xlsx` first. Row numbers in messages match the sheet.

## 6. Who can do what

Permissions are checked on the server on every request; hiding a menu is only decoration. The table is `ROLE_PERMISSIONS` in `src/lib/rbac.ts` (the only place roles appear in the code).

| Permission | Student | Teacher | Admin |
| --- | :-: | :-: | :-: |
| Read announcements (`announcements.read`) | yes | yes | yes |
| Post announcements to own sections (`announcements.post_section`) | | yes | yes |
| Post announcements to everyone (`announcements.post_all`) | | | yes |
| Own timetable (`timetable.view_own`) | yes | yes | yes |
| Room timetables (`timetable.view_rooms`) | | yes | yes |
| Every timetable (`timetable.view_all`) | | | yes |
| Manage the schedule, imports (`schedule.manage`) | | | yes |
| Give feedback (`feedback.submit`) | yes | | |
| See feedback of own classes (`feedback.view_own`) | | yes (can be switched off) | |
| Manage feedback forms (`feedback.manage`), see all results (`feedback.view`) | | | yes |
| Manage users (`users.manage`), audit log (`audit.view`) | | | yes |

## 7. Security and privacy, in short

- **Sign-in:** email and password only; accounts are created by admins (no self sign-up). After five wrong passwords for the same email within 15 minutes, the sixth attempt and every later one is refused (HTTP 429) until the 15 minutes are over, even with the right password. To unlock someone early, delete their row in table `LoginThrottle` (or reset their password, which also clears it). Someone who knows a person's email can therefore lock that person out for 15 minutes; this is a known trade-off of the rule.
- **Sessions:** 8 hours without activity, and at most 7 days in total. Deactivating a user ends their access on the next request. First sign-in, and every reset, forces a new password before anything else works.
- **Passwords** are stored only as one-way hashes. Temporary passwords are random, shown once, and never logged except the one first-administrator line described above.
- **No IP addresses** are stored (a privacy choice). Because of that the sign-in library's per-IP rate limit has nothing to work with and is inactive; the per-email lock is the only login limit, so one machine can still try many different emails. If KIT wants per-IP limiting, add it in the reverse proxy in front of the system.
- **Feedback is anonymous by design:** the record that a student submitted and the answers they gave are stored with no link between them, only a date (no time), and nothing about feedback is logged. Someone with raw database access could still try to match rows by insert order on the same day; this is a known, accepted limit.
- **HTTPS:** the container speaks plain HTTP. Put a reverse proxy that handles HTTPS (for example Caddy or nginx) in front, and set `BETTER_AUTH_URL` to the `https://` address.
- Never commit `.env`. The repository contains only dummy data.

## 8. Data and backups

- Data lives in the Docker volume `kit-db-data` (project name prefix applies). `docker compose down` keeps it; `docker compose down -v` **deletes it for good**.
- The database inside is named `kit_dev` (a name from development; it is the real database in a deployment).
- **Back up** (do this regularly, and before every update): `docker compose exec -T db pg_dump -U kit kit_dev > backup.sql`. Restore into an empty database: `docker compose exec -T db psql -U kit kit_dev < backup.sql`. A tested backup and restore script is ticket C-09; until it exists, restore at least once on a spare machine to be sure.
- Demo data (`npm run db:reset`, `SEED_DEMO`): **deletes everything** in the database it is pointed at, and refuses to run with `NODE_ENV=production` unless `SEED_ALLOW_PROD=true`. Never use it on real data. Demo logins (dummy): `admin@kit.example`, `teacher@kit.example`, `student@kit.example` with `Demo1234!`; `newuser@kit.example` with `Temp1234!`; `inactive@kit.example` is deactivated.

## 9. Known limits and gaps

Details and reasons are in [docs/DECISIONS.md](docs/DECISIONS.md). The ones an operator should know:

- No email: no "forgot password" link, no notifications. Admins reset passwords.
- No single sign-on. Email and password only.
- The audit log table exists but nothing is written to it yet (ticket PRT-11, optional).
- Timetable import saving depends on ticket B-07 (see section 5).
- Backups are manual until ticket C-09 delivers the script; security headers and the cross-site request check are also part of C-09.
- An uploaded `.xlsx` is unpacked in memory; only admins can upload, and files are limited to 5 MB.
- Two admins deactivating each other at the very same second could leave no active administrator; section 4 shows the way back.
- The Docker image is large (about 1.6 GB) because the database tool for migrations is included.
- The system is light-themed only, and English only (strings are kept per module so Khmer can be added).

## 10. Where things are, for the next developer

- `README.md`: setup, commands, deploy. `CLAUDE.md`: the rules every contributor and AI assistant follows. `docs/`: requirements (`SRS.md`), tickets (`TASKS.md`), the REST contract (`openapi.yaml`), auth rules (`auth.md`), design rules (`design/DESIGN.md`), decisions (`DECISIONS.md`).
- `src/modules/<platform|schedule|feedback|portal>/`: one folder per part; other parts may only use its `index.ts`. `src/lib/`: shared code (sessions, permissions, imports, errors). `prisma/`: database model, migrations, demo data. `scripts/`: start-up and rescue scripts. `tests/` and `e2e/`: tests.
- The database model and the REST contract are frozen: change them only through a reviewed "contract" pull request. API types are generated: `npm run api:types`.
- Extension points: add a role by adding one value to `Role` in `prisma/schema.prisma` (a migration) and one entry in `ROLE_PERMISSIONS` in `src/lib/rbac.ts`; later, the role table can move into the database. Single sign-on is a Better Auth plugin away.
- Run the checks before any change: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`. CI runs them, plus a secret scan and a Docker build, on every pull request.

## 11. If something goes wrong

| Symptom | What to do |
| --- | --- |
| The page does not load | `docker compose ps`, then `docker compose logs app`. Both services should be `healthy`. |
| "Set BETTER_AUTH_SECRET in .env" | The `.env` file is missing or the secret is empty. |
| Cannot sign in with the right password | `BETTER_AUTH_URL` must match the address in the browser exactly. Or the account is locked for 15 minutes (section 7), or deactivated. |
| Everyone was signed out | `BETTER_AUTH_SECRET` changed, or the app was restarted after a long stop. Sign in again. |
| The app keeps restarting | `docker compose logs app`: a wrong `FIRST_ADMIN_EMAIL` or a database that is not reachable shows a clear message. |
| After an update the app does not start | Read `docker compose logs app`; restore the backup taken before the update if needed. |
