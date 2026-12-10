# Feedback module (owner: C)

Requirements: FBK-01 to FBK-09, NFR-02. Tickets C-01 to C-08 in `docs/TASKS.md`. Anonymity rules in `docs/auth.md` section 5 are the law here.

- Submit (C-01): in ONE transaction write `FeedbackSubmission` (studentId, formId, submittedDate) and `FeedbackResponse` + `FeedbackAnswer` (answers only). No shared id, no FK to `User`, date only, cuid(2) ids. Never return or log anything that links them.
- Never add a column, index, join, cache key, log line, error message or analytics event that could tie a response to a student, session, IP, user agent or time of day. If a task seems to need one, stop and ask the lead.
- Do not log request bodies on `/api/v1/feedback/**`. No `console.log` of answers, even while debugging.
- Submit allowed only if enrolled in the form's section and `opensAt <= now < closesAt` (else 403); second submit returns 409.
- Results: counts, averages, distribution; text answers shuffled per request. Below `minResponsesToShow` (default 5, min 3) return counts only, UI shows "Not enough responses yet (3 of 5)".
- Teachers (`feedback.view_own`) see only forms where `section.teacherId = me`; admins use `feedback.view`. Check permissions with `requirePermission`, never by role.
- `TEACHER_CAN_VIEW_FEEDBACK=false` removes `feedback.view_own`. Tests must run teacher API cases with the toggle both true and false (FBK-08).
- Keep the FBK-05 schema introspection test green: no column on `FeedbackResponse`/`FeedbackAnswer` matching `/user|student|session|ip|agent|created|updated|time/i`.
- Seed (`prisma/seed/feedback.ts`) must insert exactly like the submit service so seed data also passes FBK-05.
- Exported via `index.ts` (fixed signatures, caller D): `getPendingForms`, `getTeacherFeedbackStatus`, `countOpenForms`.
