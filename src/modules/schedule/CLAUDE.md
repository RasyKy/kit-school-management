# Schedule module (owner: B)

Requirements: SCH-01 to SCH-10, SCH-12, NFR-08. Tickets B-01 to B-10 in `docs/TASKS.md`.

- Times are stored as minutes since midnight (`startMin`, `endMin`, Int). API and UI use `HH:mm`. Convert only at the edge (Zod schema / response mapper), with one shared helper.
- Grid: Mon to Sat in the UI, `dayOfWeek` ISO 1 = Monday. 07:00 to 21:00 (420 to 1260), 15-minute steps. The DB CHECK constraints enforce this; validate first for friendly errors.
- Intervals are half-open `[start, end)`: a class ending 10:00 and one starting 10:00 do NOT clash.
- Conflict engine (B-01) is pure functions with no Prisma import: room, teacher, cohort, shared-student overlap, plus capacity warning (warning saves, clash returns 409). Keep it pure so `/sessions/check`, session save and Excel import reuse it.
- 409 uses `ScheduleConflictError` from openapi: `details.conflicts` names the clashing section, time and room.
- Only one current term (partial unique index). A room with sessions is deactivated, never deleted.
- Without `timetable.view_all`, `/sections` returns only sections the user teaches.
- Exported via `index.ts` (fixed signatures, callers C and D): `getCurrentTerm`, `getTodaySessions`, `getUserSectionIds`, `countOpenConflicts`.
- Week views use D's `src/components/timetable-grid/` (pass data by props). Do not fork it; ask D for changes.
- Excel/CSV import uses `src/lib/import/` (owned by A). Dry run shows OK/error per row, including clashes with the DB and with earlier rows; confirm saves only OK rows.
- Performance: one conflict check under 300 ms (NFR-08); add a test.
