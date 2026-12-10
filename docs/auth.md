# Auth and authorization contract

FROZEN CONTRACT v1.0 (2026-12-09). Implements SRS section 3. Owner: team lead (A). Changes need a PR reviewed by the team lead.

## 1. Authentication (Better Auth)

| Setting | Value |
|---|---|
| Library | Better Auth, latest stable 1.x, exact version pinned in week 2. Prisma adapter, provider `postgresql` |
| Method | Email + password only. `emailAndPassword.disableSignUp: true` (admins create accounts) |
| Routes | Better Auth handler at `/api/auth/[...all]`. Used: `POST /api/auth/sign-in/email`, `POST /api/auth/sign-out`. Everything else is under `/api/v1` |
| Password | Min 8, max 128 chars. Hashed by Better Auth (scrypt default). Temporary passwords: 12 random chars, shown once |
| IDs | `advanced.database.generateId: false` so Prisma `@default(cuid())` applies |
| IP tracking | `advanced.ipAddress.disableIpTracking: true` (Session.ipAddress stays null) |
| Cookie | `better-auth.session_token`, HttpOnly, SameSite=Lax, Secure in production (`__Secure-` prefix over HTTPS) |
| Idle timeout | 8 h: `session.expiresIn = 60*60*8`, `session.updateAge = 60*60` (sliding) |
| Absolute timeout | 7 days: `requireSession()` deletes the session and returns 401 when `now - session.createdAt > 7d` |
| Extra user fields | `user.additionalFields`: `role`, `studentCode`, `mustChangePassword`, `isActive`, all `input: false` |
| Env | `BETTER_AUTH_SECRET` (32+ random bytes), `BETTER_AUTH_URL`, `DATABASE_URL`, `TEACHER_CAN_VIEW_FEEDBACK` |

### Sign-in rules (PRT-01)
1. `hooks.before` on `/sign-in/email`: look up `LoginThrottle` by lower-cased email. If `failedCount >= 5` and `windowStart` is within 15 min, return 429 `RATE_LIMITED`. Window older than 15 min resets.
2. `hooks.after` on `/sign-in/email`: on failure increment `failedCount` (start a new window if expired); on success delete the row.
3. `databaseHooks.session.create.before`: if `user.isActive === false`, refuse (generic "Invalid email or password").
4. Error text is always generic. Never reveal whether the email exists.
5. Better Auth's built-in per-IP `rateLimit` stays on (memory storage, single container).

### Forced password change (PRT-03)
- Admin-created and admin-reset users get `mustChangePassword = true`.
- `src/middleware.ts` (or the `(app)` layout) redirects any page except `/change-password` and `/api/auth/*` to `/change-password` while the flag is true. API routes return 403 `FORBIDDEN` with `details.reason = "PASSWORD_CHANGE_REQUIRED"`, except `GET /me` and `POST /me/password`.
- `POST /api/v1/me/password` calls `auth.api.changePassword({ revokeOtherSessions: true })`, then sets the flag false.

### Deactivation and reset
- `PATCH /users/:id { isActive: false }` and `POST /users/:id/reset-password` delete all of that user's `Session` rows.

### CSRF
- Better Auth checks `Origin` on its own routes (`trustedOrigins = [BETTER_AUTH_URL]`).
- `src/middleware.ts` rejects `POST/PUT/PATCH/DELETE` to `/api/v1/*` whose `Origin` header is missing or not `BETTER_AUTH_URL` (403). SameSite=Lax is the second layer.

## 2. Roles

`enum Role { STUDENT TEACHER ADMIN }` in Prisma. The president and management use ADMIN in the MVP.

## 3. Permissions

Code never compares role names. Every API handler and server action starts with:

```ts
const session = await requirePermission(req, 'feedback.view'); // 401 no session, 403 lacks permission
```

`src/lib/rbac.ts` (the only place roles appear):

```ts
export const PERMISSIONS = [
  'announcements.read', 'announcements.post_section', 'announcements.post_all',
  'timetable.view_own', 'timetable.view_rooms', 'timetable.view_all',
  'schedule.manage',
  'feedback.submit', 'feedback.view_own', 'feedback.manage', 'feedback.view',
  'users.manage', 'audit.view',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const teacherCanViewFeedback = process.env.TEACHER_CAN_VIEW_FEEDBACK !== 'false'; // default true

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  STUDENT: ['announcements.read', 'timetable.view_own', 'feedback.submit'],
  TEACHER: [
    'announcements.read', 'announcements.post_section',
    'timetable.view_own', 'timetable.view_rooms',
    ...(teacherCanViewFeedback ? (['feedback.view_own'] as const) : []),
  ],
  ADMIN: [
    'announcements.read', 'announcements.post_section', 'announcements.post_all',
    'timetable.view_own', 'timetable.view_rooms', 'timetable.view_all',
    'schedule.manage', 'feedback.manage', 'feedback.view', 'users.manage', 'audit.view',
  ],
};

export function can(role: Role, p: Permission): boolean
export async function requireSession(req): Promise<AppSession>              // 401, absolute timeout, inactive check
export async function requirePermission(req, ...anyOf: Permission[]): Promise<AppSession> // 403 if none match
```

Notes
- ADMIN has no `feedback.submit` and no `feedback.view_own` (it has `feedback.view`, which is wider).
- `GET /me` returns `permissions` so the UI can hide menus. Hiding is cosmetic; the server always checks.
- Permission strings are mirrored in `docs/openapi.yaml` (`components.schemas.Permission`) and in each operation's `x-permission`.

### Teacher feedback toggle (FBK-07, FBK-08)
- `TEACHER_CAN_VIEW_FEEDBACK=true` (default): teachers get `feedback.view_own`.
- `false`: the permission is absent, so `/feedback/forms/mine`, `/feedback/forms/:id/results` and `/feedback/trend` return 403 for teachers, and the menu item disappears (driven by `me.permissions`). No code change, restart only.
- Teachers see ratings AND text answers (assumption A3), only for sections they teach, only once `responseCount >= minResponsesToShow` (default 5).

## 4. Row-level rules (service layer, not pages)

| Rule | Where |
|---|---|
| Teacher may post SECTION announcements only to sections where `section.teacherId = me` (unless `announcements.post_all`) | announcements service |
| Author or `announcements.post_all` may edit/delete an announcement | announcements service |
| Announcement read: audience ALL; ROLE_STUDENT/ROLE_TEACHER match role; COHORT matches my cohort; SECTION: I am enrolled or teach it. Admin sees all. Not visible = 404 | announcements service |
| `feedback.view_own` only for forms whose `section.teacherId = me` | feedback service |
| `feedback.submit` only if enrolled in the form's section and `opensAt <= now < closesAt` (else 403); once per form (else 409) | feedback service |
| `/sections`, `/sections/:id` without `timetable.view_all`: only sections I teach | schedule service |
| `/timetable/me`: student = enrolled sections, teacher = taught sections | schedule service |

## 5. Anonymity (feedback)

- Submit route writes `FeedbackSubmission` and `FeedbackResponse` + `FeedbackAnswer` rows in one transaction with no shared id; both store `submittedDate` (date only).
- Feedback routes never log request bodies, IPs or user agents. The logger redacts `/api/v1/feedback/forms/*/responses`.
- Results below threshold return counts only. Text answers are shuffled per request.
- Residual risk (accepted for MVP, documented in handover): someone with raw DB access could try to match rows by physical insert order on the same day. Mitigation if needed later: insert responses from a batch job in random order.
- FBK-05 test: introspect the DB and assert `FeedbackResponse`/`FeedbackAnswer` have no column matching `/user|student|session|ip|agent|created|updated|time/i` and no FK to `User`.

## 6. Future roles (no handler changes)

Add a value to `enum Role` (migration) and one entry in `ROLE_PERMISSIONS`. New permissions (`attendance.take`, `grades.publish`, `grades.view_published`) are added to `PERMISSIONS` when their module starts.

| Future role | Permissions |
|---|---|
| TEACHING_ASSISTANT | timetable.view_own, timetable.view_rooms, announcements.read, announcements.post_section, attendance.take |
| EXAMS_CONTROLLER | announcements.read, timetable.view_all, grades.view_published, grades.publish |
| VIEWER (management, read-only) | announcements.read, timetable.view_all, feedback.view |
| CLERK (academic office) | announcements.read, announcements.post_all, timetable.view_all, schedule.manage |

When KIT needs to change permissions without a deploy, move `ROLE_PERMISSIONS` into a `RolePermission` table (handover extension point). SSO (Google Workspace / Microsoft) is a Better Auth plugin away, also a handover item.

## 7. Required tests

- Every endpoint: 401 without session; 403 for each role lacking its `x-permission`.
- Sign-in: 6th failure within 15 min returns 429; inactive user cannot sign in.
- `mustChangePassword` redirect and API block.
- FBK-08 runs the teacher feedback API tests with the toggle both `true` and `false`.
- FBK-05 schema introspection test (above).
