# How to review a pull request

For the lead (A) and any teammate who reviews. Goal (ticket A-12, NFR-15): **every pull request gets a first review within 24 hours**, in about 30 minutes a day. A first review does not have to be a full approval: a quick "needs changes, because X" is better than silence.

GitHub requests the owner of the changed files automatically (`.github/CODEOWNERS`). A workflow adds the label `review-overdue` and tags the lead when a PR has waited 24 hours with no review; the label disappears when a review is submitted.

## The daily routine

```powershell
gh pr list --search "review:required"        # what is waiting, oldest first is the one to do first
gh pr checks <number>                         # CI: checks, e2e, secrets (and docker) must be green
gh pr diff <number>                           # read it; or open "Files changed" on GitHub
gh pr checkout <number>                       # run it locally when the change is UI or data
```

## What to check, in this order

1. **CI is green** (`checks`, `e2e`, `secrets`, `docker`). A red PR gets a one-line comment, not a full review.
2. **It is one ticket.** The title starts with the ticket ID, the body lists requirement IDs and says `Closes #N`, and the diff is under about 400 lines (tests do not count).
3. **Scope.** Every changed file is inside the author's folders (table in `CLAUDE.md`). Anything in another owner's folder, or in `package.json`, `prisma/`, `docs/*.yaml` or `.github/`, needs that owner's approval and usually its own PR.
4. **Frozen contracts are untouched** (`prisma/schema.prisma`, `prisma/sql/constraints.sql`, `prisma.config.ts`, `docs/openapi.yaml`, `docs/auth.md`, `docs/seed-plan.md`), unless the PR is an approved contract PR.
5. **Tests.** At least one test per requirement ID with the ID in its name; every new API route has a 401 test and a 403 test for each role that lacks its permission; nothing skipped, deleted or weakened to get green.
6. **Definition of done**: tick through the PR template. Ask the author to explain one non-trivial block in their own words (NFR-15: "I read every AI-written line").

## Red flags: stop and ask

- **Anonymity (feedback):** any column, id, join, cache key, log line or error message that could link a feedback answer to a student, session, IP, user agent or time of day. Feedback bodies must never be logged.
- **Authorisation:** `role === 'ADMIN'` (or any role name) outside `src/lib/rbac.ts`; a route that does not start with `requirePermission`; a row-level rule (own sections, enrolled, author) only enforced in a page, not in the service.
- **Secrets and data:** anything that looks like a key or password; real names, emails, photos or IDs (dummy data only, `@kit.example`); `.env` or generated files committed.
- **Dependencies:** a new package inside a feature PR (it must be its own tiny PR).
- **Shell and SQL:** string-built SQL, `dangerouslySetInnerHTML`, user text put into a command, a redirect to a URL taken from the request.
- **Error handling:** raw server or database messages shown to users or returned in API errors.

## UI changes

Open the screenshots (375 px and 1440 px, dummy data) or run it. Check `docs/design/DESIGN.md`: tokens only (no hex colours or arbitrary Tailwind values), one primary action, the three states (loading, empty, error), strings from `messages.ts`, labels and visible focus, keyboard only works, no horizontal scroll on a phone.

## How to respond

- **Approve** when it meets the list above. Small nits go in comments marked "nit"; do not hold the merge for them.
- **Request changes** with specific, small, answerable comments. The ruleset requires every conversation to be resolved before the merge.
- **Comment** (no verdict) when you only have a question; still counts as the first review for the 24 hour target.
- Keep it kind and concrete: say what to change and why, not "this is wrong".

## Merging

- Squash merge only, with the PR title as the commit message. The branch is deleted after the merge.
- One approval and green CI are required. Nobody, including the lead, pushes to `main`.
- The lead's own PRs also need a teammate's approval. The lead may use the admin bypass (`gh pr merge <n> --squash --admin --delete-branch`) only when no teammate can review in time and CI is green; say so in the PR.
- After a merge, everyone rebases on `main` the next morning.
