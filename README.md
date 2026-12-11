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

## Showcase deploy (lead only)

Docker is for the lead's showcase and the KIT handover. Teammates never need it.

```powershell
docker compose up -d db        # local Postgres for development (databases kit_dev and kit_test)
docker compose up --build      # whole app + database, http://localhost:3000
docker compose down            # stop; the database volume is kept
```

`BETTER_AUTH_SECRET` must be set in `.env`: compose refuses to start without it. If port 5432 is already
taken on your machine, set `DB_PORT=5433` in `.env` and use the same port in your local database URLs.
The container applies pending migrations, then serves the app. Check it at
<http://localhost:3000/api/health>, which should answer `{"status":"ok","db":"ok"}`.
