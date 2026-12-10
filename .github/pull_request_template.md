## Ticket

- Ticket ID: <!-- e.g. B-05 (the PR title also starts with it) -->
- Requirement IDs: <!-- e.g. SCH-04, SCH-05, SCH-06 -->
- Closes #<!-- issue number -->

## What changed and why

<!-- A few lines. Mention any stub you used because another module is not ready. -->

## How I checked it

<!-- Commands you ran and what you saw: npm run lint, typecheck, npm test, npm run test:e2e. Say what you skipped. -->

## Definition of done

- [ ] Meets the SRS acceptance criteria for every requirement ID in the ticket, plus its "Done when" in `docs/TASKS.md`
- [ ] At least one automated test per requirement ID, with the ID in the test name (`it('SCH-05 rejects a room clash with 409')`)
- [ ] Every new API route has a 401 test (no session) and a 403 test for each role that lacks its `x-permission`
- [ ] Request bodies validated with Zod; responses match `openapi.yaml` (generated types, no hand-written copies)
- [ ] UI strings live in the module's `messages.ts`; the page works at 375 px and by keyboard, and main actions have a `data-testid`
- [ ] Lint, typecheck, unit tests and E2E are green in CI
- [ ] I read every AI-written line and can explain it; one teammate reviewed and approved
- [ ] No real personal data anywhere; no secrets outside `.env`
- [ ] Module README section and `.env.example` updated if setup, env vars or behaviour changed

## Scope check

- [ ] I only changed files inside my own folders (see the ownership table in `CLAUDE.md`)
- [ ] No frozen contract was edited (`prisma/schema.prisma`, `docs/openapi.yaml`, `docs/auth.md`, `docs/seed-plan.md`), unless this is an approved contract PR
