# KIT School System

Student portal, class schedule and anonymous class feedback for Kirirom Institute of Technology (KIT).
Built by four students, each owning one module. Simple, boring, well-documented code wins: the goal is
that KIT can adopt and run it easily.

- Requirements: [docs/SRS.md](docs/SRS.md)
- Tickets, owners and the definition of done: [docs/TASKS.md](docs/TASKS.md)
- Rules for people and for Claude Code (read this first): [CLAUDE.md](CLAUDE.md)

## Prerequisites (Windows 11)

You do not need Docker. Install:

| Tool        | Version | Check            |
| ----------- | ------- | ---------------- |
| Node.js     | 24 LTS  | `node -v` (v24.x) |
| Git         | any     | `git --version`  |
| VS Code     | any     |                  |
| Claude Code | current | `claude --version` |

Install Node 24 from <https://nodejs.org/en/download/archive/v24> or with
`winget install OpenJS.NodeJS.24`. Close and reopen VS Code afterwards so it sees the new PATH.
The repo refuses to install on any other Node major (`engine-strict`).

## Your own database (Neon, free)

Every developer has their own database. Never point at a teammate's.

1. Sign up at <https://neon.com> and create a project. Choose the **Singapore** region.
2. In the project, create two branches: `dev` and `test`.
3. For each branch open **Connect** and copy the **direct** connection string. Turn the
   **Connection pooling** switch off, so the host name has no `-pooler` in it. Keep `sslmode=require`.
4. Keep both strings for the `.env` step below. `dev` becomes `DATABASE_URL`, `test` becomes
   `TEST_DATABASE_URL`.

Prefer working offline? Install PostgreSQL 17 natively, create two databases (`kit_dev`, `kit_test`)
and use `postgresql://USER:PASSWORD@localhost:5432/kit_dev` style URLs instead.

## First run

In PowerShell:

```powershell
git clone <repo-url>
cd <repo-folder>
npm ci
Copy-Item .env.example .env
```

Open `.env` and fill in:

- `DATABASE_URL`: your Neon `dev` direct URL.
- `TEST_DATABASE_URL`: your Neon `test` direct URL. It must be a different database. The tests wipe it
  on every run and refuse to start if both URLs are the same.
- `BETTER_AUTH_SECRET`: generate one with
  `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.

Then:

```powershell
npm run db:reset   # applies migrations and runs the seed on DATABASE_URL
npm run dev        # http://localhost:3000
npm test           # unit tests, then integration tests on TEST_DATABASE_URL
```

Demo logins after `npm run db:reset` (dummy data, password `Demo1234!`): `admin@kit.example`,
`teacher@kit.example`, `student@kit.example`. Two more show the edge cases: `newuser@kit.example`
(password `Temp1234!`, must change it) and `inactive@kit.example` (deactivated, cannot sign in).

## Commands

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

Also available: `npm run test:unit` (no database), `npm run test:integration`, `npm run db:seed`,
`npm run format`.

The mock serves paths at its root (for example `http://localhost:4010/me`, not `/api/v1/me`) and
answers 401 unless the request carries a `better-auth.session_token` cookie. To build a page against it,
set `NEXT_PUBLIC_API_BASE_URL=http://localhost:4010` in `.env`.

## How the repo is organised

Each person owns whole folders (ownership table in [CLAUDE.md](CLAUDE.md)); `CODEOWNERS` asks the right
reviewer automatically. Modules talk only through `src/modules/<name>/index.ts`; ESLint enforces it.
The contracts (`prisma/schema.prisma`, `docs/openapi.yaml`, `docs/auth.md`, `docs/seed-plan.md`) are frozen:
change them only through a contract PR approved by the lead.

## Deploy with Docker (KIT IT, the lead, a showcase)

This runs the whole system (the app and its PostgreSQL database) with one command. Teammates do not need it for development. Allow about 10 minutes the first time; most of it is the first build.

**You need:** Windows 11, macOS or Linux with [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine with Compose v2) running, and Git. About 3 GB of free disk space.

**1. Get the code and the settings file** (PowerShell):

```powershell
git clone <repo-url>
cd <repo-folder>
Copy-Item .env.example .env
```

**2. Fill in `.env`** (open it in any text editor). Three things matter:

| Setting | What to put |
| --- | --- |
| `BETTER_AUTH_SECRET` | A long random secret. Generate one: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` (or any 32+ character random text). Compose refuses to start without it. |
| `BETTER_AUTH_URL` | The address people type to open the system: `http://localhost:3000` on one machine, or the public address (for example `https://school.example`) behind HTTPS. Sign-in only works from this address. |
| `FIRST_ADMIN_EMAIL` **or** `SEED_DEMO=true` | How the first administrator appears. **Real deployment:** put the administrator's email in `FIRST_ADMIN_EMAIL`. **Showcase or trial:** set `SEED_DEMO=true` to load dummy demo people and data instead. |

If port 5432 is already used on this machine (for example by another PostgreSQL), also set `DB_PORT=5433`.

**3. Start it:**

```powershell
docker compose up -d --build
```

The first run builds the app (a few minutes). Check it is ready: `docker compose ps` shows the app as `healthy`, and <http://localhost:3000/api/health> answers `{"status":"ok","db":"ok"}`.

**4. Sign in.**

- With `FIRST_ADMIN_EMAIL`: the first administrator's temporary password is printed once in the log. Run `docker compose logs app` and look for the box that says **FIRST ADMINISTRATOR CREATED**. Open <http://localhost:3000/login>, sign in with that email and password, and choose a new password when asked.
- With `SEED_DEMO=true`: sign in as `admin@kit.example` with `Demo1234!` (all demo logins are listed above). Never use demo data with real people.

The first-admin and demo steps run **only while the database has no users**, so restarting, updating or running `docker compose up` again never changes or wipes your data.

**Everyday commands**

| Task | Command |
| --- | --- |
| See what is running | `docker compose ps` |
| Read the app log | `docker compose logs app` (add `-f` to follow) |
| Stop (data is kept) | `docker compose down` |
| Start again | `docker compose up -d` |
| Update to a newer version | `git pull`, then `docker compose up -d --build` (database changes apply automatically) |
| Back up the database | `docker compose exec -T db pg_dump -U kit kit_dev > backup.sql` |
| Delete everything, including all data | `docker compose down -v` (cannot be undone) |

**If something goes wrong**

- *"Set BETTER_AUTH_SECRET in .env"*: step 2 was skipped. Fill in the secret and run the command again.
- *"port is already allocated"*: another program uses port 3000 or 5432. Stop it, or set `DB_PORT` in `.env` for the database (the app port 3000 must be free).
- *The app is `unhealthy` or keeps restarting*: read `docker compose logs app`. A wrong `FIRST_ADMIN_EMAIL` stops the start with a clear message; fix it and run `docker compose up -d`.
- *Sign-in fails with the right password*: `BETTER_AUTH_URL` must exactly match the address in the browser (including `http` or `https`).
- *Nobody can sign in and there is no other admin*: see "Lost the only administrator" in [HANDOVER.md](HANDOVER.md).

More for whoever runs the system afterwards (settings, backups, security, known limits): [HANDOVER.md](HANDOVER.md).
