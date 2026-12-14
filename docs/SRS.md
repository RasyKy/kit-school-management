<!-- Exported 2026-12-10 from the online doc. The online doc is the master copy until the repo exists; after that, edit this file by PR (lead approves). -->

# KIT School System: Software Requirements Specification

Dec 9, 2026 - @JIM

## 1. Introduction

The team ships one web app, the KIT School System, with three core modules (Class Feedback, Class Schedule, Student Portal) live and demo-ready by the week 6 showcase. Optional modules start only after every core requirement passes its acceptance criteria.

### 1.1 Purpose

This SRS is the single source of truth for scope. Each teammate copies the sections for their module, plus sections 2, 3, 4 and 7, into their AI coding agent as context. If something is not in this document, it is out of scope until the team agrees to add it here.

### 1.2 Client and judging

- **Client:** Kirirom Institute of Technology (KIT), Cambodia. The KIT president and staff are the stakeholders.
- **Judging:** the system KIT finds easiest to introduce and adopt wins. Real usefulness beats feature count.
- **Design rule that follows:** fewer features, each one polished, documented, and deployable by a non-developer with one command.

### 1.3 Scope

| Module | Priority | Summary |
| --- | --- | --- |
| Student Portal | Core (P0) | Login, role-based dashboard, announcements |
| Class Schedule | Core (P0) | Timetable per student, teacher and room; room management; conflict check |
| Class Feedback | Core (P0) | Anonymous per-course feedback; teacher dashboard (own sections) and staff dashboard |
| Attendance | Out | Teacher marks attendance per session; student views own record |
| Grades | Out | Teacher enters grades; student views own grades |
| AI Assistant | Summary P1, chatbot Out | Q&A chatbot over school info; AI summary of feedback comments |

**Out of scope:** real student data, payments, admissions, mobile native apps, email/SMS delivery, integration with any existing KIT system (unless the president asks in week 1 interviews).

### 1.4 Glossary

| Term | Meaning |
| --- | --- |
| Course | A subject in the catalog, e.g. "SE301 Software Engineering" |
| Section | One running instance of a course in a term, taught by a teacher to a group of students |
| Term | An academic semester with start and end dates |
| Cohort | A group of students who share a timetable (e.g. "SE Batch 12"; shown as "Batch" in the app) |
| Session | One scheduled meeting of a section: day, start time, end time, room |
| Feedback form | A set of questions opened for a section during a time window |
| Response | One anonymous submission to a feedback form |
| MVP | Minimum viable product: the smallest version that is useful to KIT |
| P0 / P1 / P2 | Must have for showcase / should have / stretch goal |

### 1.5 MVP feature lock

The MVP is locked at 30 P0 requirements, all of which must work at the showcase. P1 items are built only after every P0 passes the week 5 gate, in the order below. Out items go into HANDOVER.md as extension points. Locked 2026-12-10 by the team lead; later changes need a PR reviewed by the team lead.

**What each role gets (P0)**

| Role | Features |
| --- | --- |
| Student | Log in, forced password change, dashboard (today's classes, latest announcements, pending feedback), weekly timetable, read announcements, anonymous feedback, phone-friendly layout |
| Teacher | Dashboard (today's teaching, announcements, feedback status), own and room timetables, post, edit and delete announcements for own sections, aggregated anonymous feedback for own sections (toggle) |
| Admin | Setup checklist, users with Excel import, terms, rooms, courses, sections and enrollment, timetable Excel import, session editing with conflict check and capacity warning, conflict list, announcements to all, a role or a cohort, open feedback forms per section or whole term, term feedback overview |

**Changes made at lock**

| ID | Was | Now | Reason |
| --- | --- | --- | --- |
| PRT-08 Edit/delete own announcements | P1 | P0 | A typo with no fix is a demo risk; endpoints already in the contract |
| PRT-10 Mobile layout | P1 | P0 | Already required by NFR-10; most students open the portal on a phone |
| PRT-12 Admin setup checklist | new | P0 | Shows "easy to adopt" in the first minute; built from existing dashboard and term data |
| SCH-09 Free-room search | P0 | P1 | Room week view stays P0; the conflict check already stops double booking |
| SCH-10 Conflict report | P1 | P0 | PRT-04 and SCH-06 already point to this list |
| SCH-12 Timetable Excel import | P1 | P0 | Typing about 300 sessions by hand is the biggest adoption barrier; staff already keep timetables in Excel; each row reuses SCH-05 |
| SCH-13 Auto-suggest slot | P2 | Out | Costly; the conflict message already names the clash |
| FBK-01 Template editing | P0 | P1 | The seeded 8-question template is enough to run feedback |
| FBK-13 Profanity flag | P2 | Out | English and Khmer word lists are unreliable; admins read text anyway |
| ATT-01 to 03, GRD-01 to 02 | P2 | Out | Each is a new module with schema and UI; polishing the 3 core modules scores higher |
| AI-01 Feedback summary, AI-03 off switch | P2 | P1 | Named in the brief, one endpoint, strong showcase moment; hidden without an API key |
| AI-02 Q&A chatbot | P2 | Out | Grounding and data-leak testing do not fit 3 build weeks |

**P1 build order:** AI-01 with AI-03, FBK-12 reminder banner, SCH-11 timetable export, FBK-11 results export, PRT-11 audit log, FBK-10 trend, PRT-09 profile, SCH-09 free-room search, FBK-01 template editing.

**Contract impact:** nothing in frozen contracts v1.0 breaks. Every P0 except SCH-12 uses existing endpoints and tables.

- SCH-12 adds `POST /api/v1/sessions/import` (multipart .xlsx or .csv, `dryRun` flag, returns per-row status and errors) and `GET /api/v1/sessions/import/template` (.xlsx). `POST /api/v1/users/import` also accepts .xlsx and gets a template route. Assumption A5 changes to Excel or CSV with `teacherEmail` and `cohort` columns. Ship as contracts v1.1 by end of week 2, once the team lead approves.
- AI-01 adds an `AiSummary` table and `POST /api/v1/feedback/forms/{id}/summary` only when P1 starts (v1.2), so P0 code is not affected.

## 2. Tech stack and architecture

One TypeScript codebase: a Next.js full-stack app with PostgreSQL, started on any machine with `docker compose up`. One language, one repo and one container image keep both the AI agents and future KIT maintainers on a single, very well documented path.

### 2.1 Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Language | TypeScript (strict mode) | One language front and back; types catch AI mistakes at compile time |
| Framework | Next.js (App Router), latest stable | Most popular React full-stack framework; UI and REST API in one app; AI tools know it best |
| UI | Tailwind CSS + shadcn/ui | Fast, consistent, accessible components; no custom design system to maintain |
| Database | PostgreSQL 17 | Free, standard, handles exclusion and unique constraints for conflict checks |
| ORM | Prisma | Schema file doubles as data model documentation; migrations and seed built in |
| Auth | Better Auth (email + password, DB sessions) | Open source, self-hosted, Prisma adapter, role field support; no external service |
| Validation | Zod | One schema validates API input and types the frontend forms |
| Tests | Vitest (unit, API) + Playwright (3 to 5 end-to-end flows) | Standard, fast, run in CI |
| AI (stretch) | Anthropic Claude API via server-side route | Key stays on the server; feature switches off cleanly when no key is set |
| Packaging | Docker + Docker Compose (app + db) | `docker compose up` is the only command KIT staff need |
| CI | GitHub Actions: lint, typecheck, test, build on every PR | Protects main from broken AI-generated code |
| Runtime | Node.js 24 LTS | Long-term support covers KIT's handover period |

Pin exact versions in `package.json` and the Dockerfile in week 2, and record them in the README. Do not upgrade major versions after week 3.

### 2.2 Why not alternatives

- **Separate React SPA + Express/FastAPI backend:** two codebases, two languages or two deploys, and more integration work for a 4-person team.
- **Laravel / Django:** good choices, but the team would split between PHP or Python and a JS frontend. Pick one only if the whole team already knows it better than TypeScript.
- **Firebase / Supabase cloud:** fast, but KIT would depend on an external account and a pricing plan. Self-hosted Postgres keeps data on campus.

### 2.3 Repository layout

```
kit-school-system/
  docker-compose.yml        # app + postgres
  Dockerfile
  .env.example              # every env var, documented
  prisma.config.ts          # Prisma 7 config (DB URL, seed command)
  prisma/
    schema.prisma           # data model (section 4), frozen v1.0
    sql/constraints.sql     # CHECK constraints Prisma cannot express
    seed.ts                 # dummy data only (docs/seed-plan.md)
  src/
    app/
      (auth)/login/
      (portal)/dashboard/
      (portal)/announcements/
      (portal)/schedule/
      (portal)/feedback/
      (admin)/admin/...
      api/auth/[...all]/    # Better Auth handler
      api/v1/...            # REST endpoints (docs/openapi.yaml)
    lib/
      auth.ts  db.ts  rbac.ts  validation/
    modules/
      portal/  schedule/  feedback/   # one folder per module owner
    components/ui/          # shadcn components
  tests/  e2e/
  docs/
    openapi.yaml  auth.md  seed-plan.md   # frozen contracts
    SRS.md  USER_GUIDE.md  HANDOVER.md
  CLAUDE.md                 # rules for AI agents (conventions, commands)
```

Each module owner works mostly inside `src/modules/<module>`, its API folder and its pages. Shared files (`schema.prisma`, `lib/`, `components/ui/`) change only through a PR reviewed by the team lead.

## 3. Roles, permissions and authentication

Three roles cover the MVP: Student, Teacher and Admin (one staff role). Code never checks roles directly; it checks permissions such as `feedback.view`, and each role maps to a set of permissions. Every API route checks on the server; hiding a button in the UI is never the only protection.

### 3.1 Roles

| Role | Who | Main jobs |
| --- | --- | --- |
| STUDENT | Enrolled student | See own timetable, read announcements, submit anonymous feedback |
| TEACHER | Lecturer | See own teaching timetable and room timetables, post announcements to own sections, view aggregated anonymous feedback for own sections (permission `feedback.view_own`, on by default) |
| ADMIN | Academic office staff, management | Manage users, terms, courses, sections, rooms, sessions; open feedback forms; post school-wide announcements; view all feedback reports |

The president and management use ADMIN accounts in the MVP. Narrower staff roles (section 3.4) are future work and need only a new entry in the role map.

### 3.2 Permission matrix

| Action | Student | Teacher | Admin |
| --- | --- | --- | --- |
| Log in, change own password | Yes | Yes | Yes |
| Read announcements targeted at them | Yes | Yes | Yes |
| Post announcement to own sections | No | Yes | Yes |
| Post school-wide announcement | No | No | Yes |
| View own timetable | Yes | Yes | n/a |
| View any timetable (student, teacher, room) | No | Rooms only | Yes |
| Create or edit rooms, courses, sections, sessions | No | No | Yes |
| Submit feedback for own enrolled section | Yes, once per form | No | No |
| View aggregated feedback for own sections | No | Yes, once threshold met (toggle, see 3.4) | n/a |
| View feedback for any section, term overview, export | No | No | Yes, once threshold met |
| See who submitted a response | Nobody, ever | Nobody, ever | Nobody, ever |
| Create or open feedback forms | No | No | Yes |
| Manage users and roles | No | No | Yes |

### 3.3 Authentication model

- **Method:** email + password through Better Auth. Admin creates accounts (no self sign-up). Seed data provides one demo account per role.
- **Passwords:** hashed by the library (scrypt or argon2). Minimum 8 characters. First login forces a password change for admin-created accounts.
- **Sessions:** server-side session stored in Postgres, sent as an `HttpOnly`, `Secure`, `SameSite=Lax` cookie. Idle timeout 8 hours; absolute timeout 7 days.
- **Authorization:** one helper, `requirePermission(session, 'feedback.view')` in `src/lib/rbac.ts`, called at the top of every API handler and server action. It returns 401 with no session and 403 when the user's role lacks the permission. No handler compares `role === 'ADMIN'` directly.
- **Row-level rules:** handlers also check ownership (teacher owns the section, student is enrolled). Put these checks in the module's service layer, not in the page.
- **Rate limiting:** login is limited to 5 failed attempts per email per 15 minutes.
- **Future:** Google Workspace or Microsoft SSO if KIT uses one. Better Auth supports both, so this is a handover extension point, not MVP work.

### 3.4 Permission map and future roles

Permissions are a fixed list in code; roles are a map from role to permissions in `src/lib/rbac.ts`. Adding a role means adding one map entry and a value to the `Role` enum, with no change to handlers.

| Permission | Student | Teacher | Admin |
| --- | --- | --- | --- |
| announcements.read | Yes | Yes | Yes |
| announcements.post\_section | No | Yes | Yes |
| announcements.post\_all | No | No | Yes |
| timetable.view\_own | Yes | Yes | Yes |
| timetable.view\_rooms | No | Yes | Yes |
| timetable.view\_all | No | No | Yes |
| schedule.manage | No | No | Yes |
| feedback.submit | Yes | No | No |
| feedback.view\_own (aggregates for own sections) | No | Yes (toggle) | n/a |
| feedback.manage (template, open forms) | No | No | Yes |
| feedback.view (all sections, overview, export) | No | No | Yes |
| users.manage | No | No | Yes |
| audit.view | No | No | Yes |

**Teacher feedback toggle:** whether teachers get `feedback.view_own` is set by one env var, `TEACHER_CAN_VIEW_FEEDBACK=true` (default), read when the role map is built. Setting it to `false` removes the teacher feedback page, menu item and API access with no code change. The president's answer to open question 6 decides the default for KIT.

Future roles (not in MVP, listed so the design stays ready for them):

| Future role | Likely permissions |
| --- | --- |
| Teaching Assistant | timetable.view\_own, timetable.view\_rooms, announcements.post\_section, attendance.take |
| Controller of Exams | grades.view\_published, grades.publish, timetable.view\_all |
| Management viewer (read-only) | feedback.view, timetable.view\_all, reports read-only |
| Academic office clerk | schedule.manage, announcements.post\_all, without users.manage |

When permissions need to change without a deploy, move the map into a `RolePermission` table. That is a handover extension point.

## 4. Data model

Fifteen core tables, plus FeedbackTemplate, FeedbackTemplateQuestion, AuditLog, LoginThrottle and Better Auth's Session, Account and Verification, defined once in `prisma/schema.prisma` (frozen v1.0 on 2026-12-09). Feedback anonymity is enforced by the schema itself: the table that records *who submitted* has no link to the table that stores *what they said*.

### 4.1 Entities

| Entity | Key fields | Notes |
| --- | --- | --- |
| User | id, email (unique), name, role, studentCode?, mustChangePassword, isActive | Better Auth adds Session and Account tables |
| Term | id, name, startDate, endDate, isCurrent | Only one isCurrent = true |
| Cohort | id, name, programme, year | e.g. "SE Batch 12" |
| CohortMember | cohortId, userId | Student belongs to one cohort per term |
| Course | id, code (unique), title, credits | Catalog entry |
| Section | id, courseId, termId, teacherId, cohortId?, capacity, label | One class run in a term |
| Enrollment | sectionId, studentId | Unique pair |
| Room | id, code (unique), building, capacity, type, isActive | type: LECTURE, LAB, OTHER |
| ClassSession | id, sectionId, roomId, dayOfWeek (1 to 7), startMin, endMin (minutes since midnight; API uses HH:mm), validFrom, validTo | Recurring weekly slot |
| Announcement | id, authorId, title, body, audience, sectionId?, cohortId?, publishedAt, expiresAt?, pinned | audience: ALL, ROLE\_STUDENT, ROLE\_TEACHER, COHORT, SECTION |
| FeedbackForm | id, sectionId, termId, title, opensAt, closesAt, minResponsesToShow (default 5), createdById | Built from a template |
| FeedbackQuestion | id, formId, order, type, text, required | type: RATING\_1\_5, TEXT, YES\_NO |
| FeedbackSubmission | id, formId, studentId, submittedDate | **Receipt only.** Unique (formId, studentId). Proves a student submitted; holds no answers |
| FeedbackResponse | id, formId, submittedDate | **Answers container.** No studentId, no timestamp finer than the date |
| FeedbackAnswer | id, responseId, questionId, ratingValue?, boolValue?, textValue? | Belongs to a response, never to a user |

Stretch tables (add only when the module starts): `AttendanceRecord (sessionId, studentId, date, status)`, `Grade (sectionId, studentId, component, score, maxScore)`, `AiSummary (formId, summaryText, generatedAt, model)`.

### 4.2 Anonymity rules for feedback

1. Write the Submission row and the Response row in **one transaction**, but with no foreign key or shared id between them.
2. Store only the date (no time) on both, so rows cannot be matched by timestamp. IDs on these tables use cuid(2), which has no embedded timestamp.
3. Do not log request bodies for feedback routes. Do not store IP address or user agent with responses.
4. Results for a form are hidden until it has at least `minResponsesToShow` responses (default 5).
5. Text answers are shown in random order, never sorted by submission.

### 4.3 Schema excerpt (core)

```prisma
enum Role { STUDENT TEACHER ADMIN }
enum RoomType { LECTURE LAB OTHER }
enum AnnouncementAudience { ALL ROLE_STUDENT ROLE_TEACHER COHORT SECTION }
enum QuestionType { RATING_1_5 TEXT YES_NO }

model User {                      // Better Auth core fields + KIT fields
  id                 String   @id @default(cuid())
  name               String
  email              String   @unique
  emailVerified      Boolean  @default(false)
  role               Role     @default(STUDENT)
  studentCode        String?  @unique
  mustChangePassword Boolean  @default(true)
  isActive           Boolean  @default(true)
  createdAt          DateTime @default(now())
  updatedAt          DateTime @updatedAt
}

model ClassSession {
  id        String   @id @default(cuid())
  sectionId String
  roomId    String
  dayOfWeek Int      // 1 = Monday ... 7 = Sunday
  startMin  Int      // minutes since midnight, 15-min grid, 420 (07:00) to 1260 (21:00)
  endMin    Int      // API exposes both as "HH:mm"
  validFrom DateTime @db.Date
  validTo   DateTime @db.Date
  @@index([roomId, dayOfWeek])
}

model FeedbackSubmission {        // WHO submitted (receipt)
  id            String   @id @default(cuid(2))   // cuid2: no embedded timestamp
  formId        String
  studentId     String
  submittedDate DateTime @db.Date
  @@unique([formId, studentId])
}

model FeedbackResponse {          // WHAT was said (no user link, no time of day)
  id            String   @id @default(cuid(2))
  formId        String
  submittedDate DateTime @db.Date
  answers       FeedbackAnswer[]
}
```

The full schema was frozen on 2026-12-09 as v1.0 (prisma/schema.prisma, with prisma/sql/constraints.sql). Later changes need a migration PR that the whole team sees.

## 5. Functional requirements

Each requirement has an ID (module prefix + number), a priority and acceptance criteria written as checks a tester or an AI-generated test can run. P0 = must work at the showcase, P1 = should have, Out = not built in the MVP, listed in HANDOVER.md as an extension point.

### 5.1 Platform and Student Portal (PRT)

| ID | Pri | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| PRT-01 | P0 | Users log in with email and password | Valid credentials open the role dashboard. Wrong password shows a generic error. 6th failed try in 15 min is blocked |
| PRT-02 | P0 | Users log out | Session row deleted; back button does not show protected pages |
| PRT-03 | P0 | Forced password change on first login | User with mustChangePassword = true is redirected to /change-password until done |
| PRT-04 | P0 | Role-based dashboard | Student sees: today's classes, latest 5 announcements, open feedback forms. Teacher sees: today's teaching, latest announcements, feedback status per own section (if permitted). Admin sees: counts (users, rooms, sections), conflicts, open forms |
| PRT-05 | P0 | Admin manages users | Create, edit, deactivate users; set role; reset password. Deactivated user cannot log in. Import users from Excel (.xlsx) or CSV (name, email, role, studentCode, cohort) using a downloadable Excel template, with a row-by-row preview of errors before saving |
| PRT-06 | P0 | Post announcements | Admin can target ALL, a role, or a cohort. Teacher can target only own sections. Title 1 to 120 chars, body up to 5,000 chars (Markdown) |
| PRT-07 | P0 | Read announcements | Users see only announcements whose audience includes them, pinned first, then newest. Expired ones hidden |
| PRT-08 | P0 | Edit and delete own announcements | Author or admin can edit/delete; others get 403 |
| PRT-09 | P1 | Profile page | User sees name, email, role, cohort, enrolled sections; can change password |
| PRT-10 | P0 | Mobile-friendly layout | All P0 pages usable at 375 px width with no horizontal scroll |
| PRT-11 | P1 | Admin audit log | Admin actions (user, room, section, form changes) recorded with actor, action, target, time. Feedback content is never logged |
| PRT-12 | P0 | Admin setup checklist | Admin dashboard shows 5 steps (current term, users, rooms and courses, timetable, feedback forms), each ticked from live counts with a link to the page that does it; hidden once all are done. Uses existing /dashboard and /terms data |
| PRT-13 | P1 | Unread announcements | An announcement is read once the user opens it; their own posts are always read. The list, the dashboard and the menu show which are new, with a count. Editing does not make it unread again |

### 5.2 Class Schedule (SCH)

| ID | Pri | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| SCH-01 | P0 | Admin manages terms | Create/edit a term with dates; exactly one current term |
| SCH-02 | P0 | Admin manages rooms | CRUD rooms with code, building, capacity, type; deactivate instead of delete when sessions exist |
| SCH-03 | P0 | Admin manages courses and sections | CRUD courses; create sections with course, term, teacher, cohort, capacity; enroll students individually or by cohort |
| SCH-04 | P0 | Admin schedules sessions | Add weekly session (day, start, end, room) to a section. Times on a 15-minute grid between 07:00 and 21:00; end after start |
| SCH-05 | P0 | Conflict check on save | Saving a session is rejected with HTTP 409 and a readable message when any of these overlap on the same day and dates: (a) same room, (b) same teacher, (c) same cohort or any shared enrolled student. Message names the clashing section, time and room |
| SCH-06 | P0 | Capacity warning | If enrolled count > room capacity, save succeeds but shows a warning and appears in the admin conflict list |
| SCH-07 | P0 | Student timetable | Weekly grid (Mon to Sat, 07:00 to 21:00) of the student's enrolled sessions for the current term, with course code, title, room, teacher |
| SCH-08 | P0 | Teacher timetable | Same grid for sections the teacher teaches |
| SCH-09 | P0 | Room timetable and availability | Admin and teachers pick a room and see its week. Free-room search (day, time range, minimum capacity) is P1 |
| SCH-10 | P0 | Conflict report | Admin page lists every current conflict and capacity warning across the term; empty list shows "No conflicts" |
| SCH-11 | P1 | Export timetable | Download the viewed timetable as .ics (calendar) and print-friendly page |
| SCH-12 | P0 | Timetable spreadsheet import | Upload an Excel file (.xlsx, first sheet) or CSV with columns Course code, Section, Teacher email, Cohort, Day, Start, End, Room. Downloadable Excel template with column headers, an example row and a dropdown for Day. Creates the section if missing; courses, rooms, teachers and cohorts must exist. A preview lists every row as OK or error with the reason (bad value, unknown room, conflict per SCH-05 against the database and earlier rows) before anything is saved; Confirm saves the OK rows. Accepts Excel time cells and text like 08:00 |
| SCH-13 | Out | Auto-suggest free slot | When a conflict occurs, suggest up to 3 free slots for the same room or another room of enough capacity |

### 5.3 Class Feedback (FBK)

| ID | Pri | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| FBK-01 | P0 | Default question template | Seeded template: 6 RATING\_1\_5 questions (clarity, pace, materials, engagement, fairness, overall) + 2 TEXT (what went well, what to improve). Template editing by admin is P1 |
| FBK-02 | P0 | Admin opens feedback forms | Open a form for one section or all sections of a term in one action, with opensAt and closesAt |
| FBK-03 | P0 | Student sees pending forms | Dashboard lists open forms for the student's enrolled sections not yet submitted |
| FBK-04 | P0 | Student submits anonymously | Submit validates required questions; creates Submission receipt and Response in one transaction with no link between them. Second submit returns 409 "Already submitted" |
| FBK-05 | P0 | Anonymity guarantee | Given DB access, no query can join a FeedbackResponse to a User. Automated test asserts FeedbackResponse and FeedbackAnswer have no user, session, IP or time-of-day columns |
| FBK-06 | P0 | Only enrolled students, only while open | Non-enrolled student or submit outside the window returns 403 |
| FBK-07 | P0 | Teacher dashboard (own sections only) | With `feedback.view_own`: for each own section, response count / enrolled count, average and distribution per rating question, text answers in random order. Hidden with "Not enough responses yet (n of 5)" until threshold met. Another teacher's section returns 403 |
| FBK-08 | P0 | Teacher toggle works | With `TEACHER_CAN_VIEW_FEEDBACK=false`, every teacher feedback endpoint returns 403 and no feedback page or menu item appears for teachers. API test covers both settings |
| FBK-09 | P0 | Staff section report and term overview | Admin opens any section with the same view as FBK-07, plus a term table: section, course, teacher, response rate, overall average; sortable, filterable by teacher and course |
| FBK-10 | P1 | Trend view | Admin (any section or teacher) and teacher (own sections, if permitted) see overall average across terms as a line chart |
| FBK-11 | P1 | Export results | Admin downloads aggregated results as CSV (no per-response rows; nothing for forms below threshold) |
| FBK-12 | P1 | Reminder banner | Students with unsubmitted open forms see a banner on every page until closesAt |
| FBK-13 | Out | Profanity flag | Text answers matching a word list are hidden from teachers and flagged for admin review |

### 5.4 Stretch modules (start only when all P0 pass)

| ID | Pri | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| ATT-01 | Out | Teacher takes attendance | For a session date, list enrolled students with Present / Late / Absent / Excused; saves in under 2 seconds for 60 students |
| ATT-02 | Out | Student views own attendance | Per section: sessions held, attended, percentage |
| ATT-03 | Out | Admin attendance report | Students below a set percentage (default 80%) per section |
| GRD-01 | Out | Teacher enters grades | Define components with weights summing to 100%; enter scores; draft until published |
| GRD-02 | Out | Student views published grades | Only own grades, only after publish |
| AI-01 | P1 | AI summary of feedback | Admin, or a teacher for an own section, clicks "Summarize" on a form that met the threshold; server sends only text answers (no names, no IDs) to the Claude API; returns themes, strengths, improvements; summary is saved and labelled "AI-generated" |
| AI-02 | Out | Q&A chatbot | Logged-in user asks questions; answers are grounded only in announcements, the user's timetable and an admin-editable FAQ; replies "I don't know" when no source matches; never reveals other users' data |
| AI-03 | P1 | AI off switch | With no `ANTHROPIC_API_KEY` set, AI buttons are hidden and the app works normally |

## 6. API contract

All endpoints live under `/api/v1`, take and return JSON, and validate input with Zod. Pages may call services directly as server components, but every action a page performs must also exist as an endpoint below, so modules stay testable and swappable. The frozen contract is docs/openapi.yaml (OpenAPI 3.1, v1.0); where this section and that file differ, the file wins.

### 6.1 Conventions

- **Auth:** session cookie. 401 = not logged in, 403 = wrong role or not owner.
- **Success:** `200` with `{ "data": ... }`, `201` on create. Lists return `{ "data": [...], "page": 1, "pageSize": 20, "total": 134 }`.
- **Errors:** `{ "error": { "code": "CONFLICT", "message": "Room B201 is booked by SE301-A, Mon 09:00-10:30", "details": {...} } }`. Codes: VALIDATION (400), UNAUTHENTICATED (401), FORBIDDEN (403), NOT\_FOUND (404), CONFLICT (409), RATE\_LIMITED (429), INTERNAL (500).
- **Dates and times:** dates `YYYY-MM-DD`, times `HH:mm`, timestamps ISO 8601 UTC. UI shows Asia/Phnom\_Penh time.
- **IDs:** cuid strings. **Naming:** camelCase JSON, plural nouns in paths.
- Each module owner adds request/response examples for their endpoints to `docs/openapi.yaml` before writing the handler. Auth rules are in `docs/auth.md`.

### 6.2 Auth and users

| Method | Path | Role | Body / query | Returns |
| --- | --- | --- | --- | --- |
| POST | /api/auth/sign-in/email | Public | `{ email, password }` | Session cookie + `{ user }` (handled by Better Auth) |
| POST | /api/auth/sign-out | Any | none | 204 |
| POST | /me/password | Any | `{ currentPassword, newPassword }` | 204 |
| GET | /me | Any | none | `{ id, name, email, role, permissions, cohort, mustChangePassword }` |
| GET | /users | Admin | `?role=&q=&page=` | Paged users |
| POST | /users | Admin | `{ name, email, role, studentCode?, cohortId? }` | 201 user + temporary password |
| PATCH | /users/:id | Admin | any of `{ name, role, isActive, cohortId }` | user |
| POST | /users/import | Admin | multipart CSV | `{ created, skipped, errors: [{ row, message }] }` |

### 6.3 Announcements

| Method | Path | Role | Body / query | Returns |
| --- | --- | --- | --- | --- |
| GET | /announcements | Any | `?page=` | Paged list visible to caller, pinned first |
| GET | /announcements/:id | Any (if in audience) | none | announcement |
| POST | /announcements | Teacher, Admin | `{ title, body, audience, cohortId?, sectionId?, pinned?, expiresAt? }` | 201 announcement |
| PATCH | /announcements/:id | Author, Admin | partial of above | announcement |
| DELETE | /announcements/:id | Author, Admin | none | 204 |

### 6.4 Schedule

| Method | Path | Role | Body / query | Returns |
| --- | --- | --- | --- | --- |
| GET, POST | /terms | Admin (GET: Any) | `{ name, startDate, endDate, isCurrent }` | term(s) |
| GET, POST | /rooms | Admin (GET: Teacher, Admin) | `{ code, building, capacity, type }` | room(s) |
| PATCH | /rooms/:id | Admin | partial | room |
| GET | /rooms/available | Admin | `?day=1&start=09:00&end=10:30&minCapacity=40` | free rooms |
| GET, POST | /courses | Admin (GET: Any) | `{ code, title, credits }` | course(s) |
| GET, POST | /sections | Admin (GET: Teacher, Admin) | `{ courseId, termId, teacherId, cohortId?, capacity, label }` | section(s) |
| POST | /sections/:id/enrollments | Admin | `{ studentIds: [] }` or `{ cohortId }` | `{ added, skipped }` |
| POST | /sections/:id/sessions | Admin | `{ roomId, dayOfWeek, startTime, endTime, validFrom?, validTo? }` | 201 session + `warnings[]`, or 409 CONFLICT with `details.conflicts[]` |
| PATCH, DELETE | /sessions/:id | Admin | partial | session (re-checked for conflicts) |
| POST | /sessions/check | Admin | same as create | `{ conflicts: [], warnings: [] }` (dry run for the form) |
| GET | /timetable/me | Student, Teacher | `?termId=` | `{ sessions: [{ day, start, end, course, section, room, teacher }] }` |
| GET | /timetable/rooms/:id | Teacher, Admin | `?termId=` | same shape |
| GET | /timetable/users/:id | Admin | `?termId=` | same shape |
| GET | /conflicts | Admin | `?termId=` | `{ conflicts: [{ type, sessionA, sessionB }], capacityWarnings: [] }` |

Conflict object: `{ "type": "ROOM" | "TEACHER" | "COHORT" | "STUDENT", "withSessionId": "...", "section": "SE301-A", "day": 1, "start": "09:00", "end": "10:30", "room": "B201" }`. Two sessions overlap when `startA < endB && startB < endA` on the same day and their date ranges overlap.

### 6.5 Feedback

| Method | Path | Permission | Body / query | Returns |
| --- | --- | --- | --- | --- |
| GET, PUT | /feedback/template | feedback.manage | `{ questions: [{ type, text, required }] }` | template |
| POST | /feedback/forms | feedback.manage | `{ sectionIds: [] or "ALL", termId, opensAt, closesAt, minResponsesToShow? }` | `{ created: n }` |
| GET | /feedback/forms/pending | feedback.submit | none | open, unsubmitted forms for caller |
| GET | /feedback/forms/mine | feedback.view\_own | `?termId=` | caller's sections with form status and response counts |
| GET | /feedback/forms/:id | feedback.submit (enrolled), feedback.view\_own (owner) or feedback.manage | none | form + questions |
| POST | /feedback/forms/:id/responses | feedback.submit (enrolled) | `{ answers: [{ questionId, ratingValue?, textValue? }] }` | 201 `{ ok: true }` (no response id returned) or 409 |
| GET | /feedback/forms/:id/results | feedback.view\_own (owner) or feedback.view | none | `{ responseCount, enrolledCount, visible, questions: [{ id, text, type, average?, distribution?, texts? }] }` |
| GET | /feedback/overview | feedback.view | `?termId=&teacherId=&courseId=` | `[{ sectionId, course, teacher, responseRate, overallAvg }]` |
| GET | /feedback/export | feedback.view | `?termId=` | CSV of aggregates |

When `visible` is false, `questions` carries no averages, distributions or texts.

### 6.6 Stretch endpoints (outline)

- `GET/PUT /sessions/:id/attendance?date=` (Teacher owner), `GET /attendance/me` (Student)
- `GET/POST /sections/:id/grades`, `POST /sections/:id/grades/publish` (Teacher owner), `GET /grades/me` (Student)
- `POST /ai/feedback-summary { formId }` (feedback.view, or feedback.view\_own for owner), `POST /ai/chat { message, history[] }` (Any)

## 7. Non-functional requirements

Adoption is judged on how easily KIT can run and trust the system, so these requirements carry as much weight as features.

| ID | Area | Requirement | How it is checked |
| --- | --- | --- | --- |
| NFR-01 | Privacy | Only dummy data, generated by `prisma/seed.ts` (fake names, `@kit.example` emails). No real student data in the repo, demo or screenshots | Code review; grep of seed data |
| NFR-02 | Privacy | Feedback anonymity as defined in 4.2 | FBK-05 test; review of feedback routes and logs |
| NFR-03 | Privacy | Users only see data they are allowed to see (3.2) | API tests for each role on every endpoint (401/403 cases) |
| NFR-04 | Security | OWASP Top 10 basics: parameterised queries (Prisma), input validation (Zod), output escaping (React), CSRF protection on cookie auth, security headers (CSP, X-Frame-Options, HSTS behind HTTPS) | Checklist in PR template; `npm audit` with no high or critical issues |
| NFR-05 | Security | Secrets only in `.env` (never committed); `.env.example` lists every variable | Repo scan in CI |
| NFR-06 | Security | Passwords hashed; login rate-limited; sessions expire (3.3) | Tests |
| NFR-07 | Performance | Pages load in under 2 s and API calls answer in under 500 ms (p95) with seed data of 1,000 students, 60 teachers, 40 rooms, 300 sections on a 2 vCPU / 4 GB server | Simple load script in week 6 |
| NFR-08 | Performance | Conflict check for one session returns in under 300 ms | Unit test with timing |
| NFR-09 | Usability | A new student finds today's classes in under 10 seconds without help; feedback form takes under 3 minutes | 3 to 5 classmates test it in week 6 |
| NFR-10 | Usability | Responsive at 375 px; WCAG 2.1 AA basics (labels, contrast, keyboard navigation) | Lighthouse accessibility score of 90 or more |
| NFR-11 | Language | UI in English; all strings in one file per module so Khmer can be added later | Code review |
| NFR-12 | Deployability | Fresh clone to running app with `cp .env.example .env` then `docker compose up`, migrations and seed run automatically, in under 10 minutes | Team lead follows only the README on a clean Windows 11 machine or VM with Docker Desktop (teammates develop without Docker) |
| NFR-13 | Maintainability | TypeScript strict, ESLint + Prettier, no `any` without a comment; each module has a README section; `CLAUDE.md` documents conventions | CI blocks merge on lint, typecheck or test failure |
| NFR-14 | Reliability | Nightly `pg_dump` backup script documented; app restarts automatically (`restart: unless-stopped`) | Handover notes include restore steps tested once |
| NFR-15 | Quality | Every AI-generated change is read by its author and reviewed by one teammate before merge; P0 requirements each have at least one test | PR template checkbox; coverage report |
| NFR-16 | Observability | Structured server logs (no personal data, no feedback text); `/api/health` returns DB status | Health check used by Docker |

## 8. Team plan and open questions

Each person owns one vertical slice (database to UI) so agents rarely edit the same files. The team lead owns the shared foundation and merges.

### 8.1 Module ownership

| Person | Owns (P0/P1) | Requirement IDs | If ahead (P1) |
| --- | --- | --- | --- |
| A: Team lead, Platform | Repo, Docker, CI, Prisma schema, seed data, auth, RBAC, user admin, dashboard shell, code review, HANDOVER.md | PRT-01 to 05, PRT-11, PRT-12, NFR-05, 12 to 16 | AI-03 off switch, PRT-11 audit log |
| B: Schedule | Terms, rooms, courses, sections, enrollment, sessions, conflict engine, timetables, room search | SCH-01 to 12 | SCH-11 export, SCH-09 free-room search |
| C: Feedback | Template, forms, anonymous submit, teacher and staff dashboards, teacher toggle, export | FBK-01 to 12, NFR-02 | AI-01 summary, FBK-10 to 12, FBK-01 editing |
| D: Portal, UX and QA | Announcements, profile, layout and navigation, responsive and accessibility pass, Playwright E2E suite, USER\_GUIDE.md | PRT-06 to 10, NFR-09 to 11 | PRT-09 profile, help with B's E2E tests |

The conflict engine (B) and the anonymity design (C) are the two highest-risk parts. Review them as a whole team in week 3.

### 8.2 Milestones

_(Chart "6-week plan - 3 phases, 3 gates" lives in the online doc.)_

Week 3 and 4 contain Christmas and New Year. Agree in week 1 who is available on which days and plan lighter goals for those weeks if needed.

Gate criteria:

1. **End of week 2 (design gate):** this SRS approved by the team (and shown to staff if possible), `schema.prisma` and `docs/openapi.yaml` merged, every teammate logs in with seed accounts using the no-Docker dev setup (own Neon or local PostgreSQL database, `npm run db:reset`, `npm run dev`), and `docker compose up` does the same on the team lead's machine.
2. **End of week 5 (feature gate):** every P0 requirement passes its acceptance criteria and has a test; CI green on main. Stretch work starts only after this, or earlier for an owner whose P0 items are all done.
3. **Showcase:** demo script rehearsed twice, README, user guide and handover notes complete, deployment tested on a clean machine.

### 8.3 Team working rules

- **main is always deployable.** One branch per requirement ID (e.g. `feat/SCH-05-conflict-check`), PR into main, one teammate reviews, CI must pass.
- **Reference IDs everywhere:** branch names, commit messages, PR titles and tests mention the requirement ID, so progress is traceable in the commit history the judges will see.
- **AI context pack:** each agent session gets `CLAUDE.md`, sections 2, 3, 4, 6.1 and 7 of this SRS, plus the owner's module sections. The agent must not change shared files outside its slice without a separate PR.
- **Schema changes** go through the team lead only.
- **Standup:** 15 minutes, 3 times a week. Track work as GitHub Issues (one per requirement ID) on a GitHub Projects board.

### 8.4 Open questions for the president and staff

Staff interviews are skipped. The contracts freeze answered these questions with defaults (assumptions A1 to A13 in the contracts README); revisit them only if staff give different answers.

| # | Question | Ask | Why it matters |
| --- | --- | --- | --- |
| 1 | How is "ease of introduction" scored, and who scores it? | President, Mr. Samman | Decides where to spend polish time |
| 2 | What is the exact showcase date and format (live demo, slides, time limit)? | Mr. Samman | Fixes the week 6 plan |
| 3 | How are timetables made today (Excel, paper, software)? Can we see a sample file? | Academic office | Shapes CSV import columns (SCH-12) |
| 4 | Which conflicts matter most: rooms, teachers, cohorts? Any rules like lunch breaks or max hours per day? | Academic office | Scope of SCH-05 |
| 5 | How is class feedback collected now, and which questions do staff want? | President, academic office | Default template (FBK-01) |
| 6 | Should teachers see their own aggregated feedback, or only staff? If yes, written comments too or ratings only? | President | Default of TEACHER\_CAN\_VIEW\_FEEDBACK (FBK-07, FBK-08) |
| 7 | What is the minimum number of responses before results show (we propose 5)? | President | Anonymity threshold |
| 8 | Does KIT use Google Workspace or Microsoft 365 accounts for students? | IT staff | Future SSO; email format in seed data |
| 9 | Where would the system be hosted (campus server, cloud VM) and who maintains it? | IT staff | Deployment and handover notes |
| 10 | Any required security standards, data protection policy or approved framework? | President, IT staff | NFR scope; confirms stack is acceptable |
| 11 | Is English UI enough, or is Khmer needed at launch? | President | NFR-11 |
| 12 | Which optional module would staff value most: Attendance, Grades or AI Assistant? | President, staff | Order of stretch work |

Sources: the brief "Building the KIT School System with AI" (KIT capstone slides) and the team's kickoff meeting notes, as shared on 9 Dec 2026.
