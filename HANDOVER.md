# Handover notes (operations)

Notes for whoever runs this system after the capstone. Kept short and updated with each ticket. The complete handover (A-11) will build on this file. Decisions and known gaps are in [docs/DECISIONS.md](docs/DECISIONS.md).

## Run it

- Production-like deploy: `docker compose up -d --build` (app + PostgreSQL 17). Set `BETTER_AUTH_SECRET` in `.env` first; compose refuses to start without it. Health check: `GET /api/health` returns `{"status":"ok","db":"ok"}`.
- The container runs `prisma migrate deploy` on every start, then the app. Migrations are in `prisma/migrations`.
- Variables are documented in `.env.example`. Never commit `.env`.

## Sign-in and sessions

- Email and password only. Admins create accounts (self sign-up is off).
- Lockout: the 6th failed sign-in for the same email within 15 minutes is refused (HTTP 429) until the window passes. State is in the `LoginThrottle` table; to unlock someone early delete their row (key = lower-cased email).
- Sessions: 8 hours idle timeout (sliding) and 7 days absolute. Deactivating a user ends their access on the next request.
- Passwords: accounts created or reset by an admin must change the password at first sign-in (every page redirects to `/change-password`, every API route answers 403 `PASSWORD_CHANGE_REQUIRED` until done). Changing a password signs out the user's other devices.
- Known limit: the per-IP limiter of the auth library is inactive because IP addresses are deliberately not stored. If KIT wants per-IP limiting, put it at the reverse proxy.

## Settings that change behaviour

- `TEACHER_CAN_VIEW_FEEDBACK=false` removes teachers' access to their own feedback results. It is read when the request is handled; restart the container after changing it.

## Demo data

- `npm run db:reset` rebuilds the database from the migrations and loads demo data. **It deletes everything in the target database.** `npm run db:seed` alone also empties all tables first. Both refuse to run with `NODE_ENV=production` unless `SEED_ALLOW_PROD=true`.
- `SEED_SIZE=demo` (default, about 134 users) or `SEED_SIZE=load` (about 1,060 users, for the load test).
- Demo logins (all dummy): `admin@kit.example`, `teacher@kit.example`, `student@kit.example` with `Demo1234!`; `newuser@kit.example` with `Temp1234!` (must change it on first sign-in); `inactive@kit.example` is deactivated and cannot sign in. Remove or change these before real use.
