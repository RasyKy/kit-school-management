# KIT School System: design rules

Read this before any UI work. It is short on purpose: copy the golden pages, use the tokens, use the shared patterns, and do not invent new layouts. If something you need is not here, ask the lead (A) instead of improvising; if a rule here blocks you, say so in the PR.

Owner: A. Requirement: NFR-10 (usable, accessible, consistent). The values live in [src/app/globals.css](../../src/app/globals.css); this file explains how to use them.

## 1. Principles

1. **Boring and consistent beats clever.** KIT staff and students use this a few times a day. Same layout, same words, same place for the main button on every page.
2. **Phone first.** Design at 375 px, then check 1440 px. Nothing scrolls sideways.
3. **One primary action per screen.** One filled button. Everything else is outline or ghost.
4. **Every state is designed.** Every page and panel has a loading, an empty and an error state (section 6).
5. **Keyboard and screen reader first-class.** Every control has a visible label and a visible focus ring.
6. **Never trust colour alone.** A status is colour plus text (and an icon where useful).

## 2. Tokens

Use theme tokens only: `bg-primary`, `text-muted-foreground`, `border-input`. Never a hex colour, never an arbitrary value such as `w-[437px]` or `text-[13px]`. All tokens are defined in `globals.css` for the light theme and (tested, but not switched on) the dark theme.

| Token (Tailwind class) | Use it for |
| --- | --- |
| `background` / `foreground` | Page background and body text |
| `card` / `card-foreground` | Cards, panels, table containers |
| `popover` / `popover-foreground` | Menus, dialogs, select lists |
| `primary` / `primary-foreground` | THE primary action, links (`text-primary`), selected state |
| `secondary` / `secondary-foreground` | Secondary buttons and quiet backgrounds |
| `muted` / `muted-foreground` | Helper text, captions, table headers, skeletons |
| `accent` / `accent-foreground` | Hover and selected rows in menus and lists |
| `destructive` | Errors, delete actions, schedule conflicts (text, icon, 10% tint) |
| `success` | Open, saved, ok (text, icon, tint) |
| `warning` | Warnings that still save, for example a room over capacity |
| `info` | Neutral notices, scheduled items |
| `border` | Decorative lines and dividers |
| `input` | Borders of inputs and selects (darker than `border` so the control is visible, 3:1) |
| `ring` | Focus ring (3:1 against the page) |
| `sidebar*` | The app shell navigation (D-01): deep KIT green, the current page in gold |
| `brand` / `brand-foreground` / `brand-muted-foreground` | Deep KIT green surfaces: the dashboard welcome band, the login panel, the phone top bar |
| `gold` / `gold-foreground` | KIT gold accents: pinned badges, avatar, big numbers on `brand`. Gold text only on `brand`, never on the page or a card (too light) |
| `chart-1` to `chart-5` | Fills in the timetable grid and charts. Never put text directly on them: use `bg-chart-1/15` with `text-foreground`. |

**KIT brand.** The palette comes from the school logo (`public/kit-logo.png`): KIT green `#025E51` is `primary`, KIT gold `#D6B544` is `gold`, on a warm ivory page. Two utilities in `globals.css` add texture to `brand` and `sidebar` surfaces: `kit-glow` (soft gold and green light in the corners) and `kit-rule` (the short gold line under display headings). They are not named `bg-*` on purpose: `cn()` would otherwise drop the background colour next to them.

Tints: write `bg-success/10 text-success`. The 10% tint is contrast-tested for `destructive`, `success`, `warning` and `info`. Do not use other opacities for text backgrounds.

**Changing a colour.** Edit `globals.css` and run `npm test`. `tests/design-contrast.test.ts` checks every text pair at 4.5:1 and every focus ring and input border at 3:1, in both themes, including the hover and tint states buttons and badges use. If it fails, the colour does not ship. Only A changes tokens.

### Type, space, shape

- Fonts (loaded in the root layout with `next/font`, no package): Geist for text, Fraunces (`font-heading`) for page titles, card titles, greetings and big numbers. Do not add more fonts.
- Scale: page title `font-heading text-3xl font-semibold tracking-tight` with a `kit-rule` under it (`PageHeader` does both; one `h1` per page); section title `text-lg font-semibold` (`h2`); body `text-base`; tables, helper text and buttons `text-sm`; captions `text-xs`. Do not skip heading levels.
- Spacing is Tailwind's 4 px scale. Gaps inside a form or card: `gap-4`. Between page sections: `space-y-6`. Page padding: `p-4`, `sm:p-6`.
- Shape: `rounded-xl` for cards and panels (radius 0.75rem); components bring their own radius. Shadows: `shadow-sm`, and `shadow-lg` only on the welcome band.
- Motion: panels may fade in on load with `animate-in fade-in slide-in-from-bottom-3 fill-mode-both duration-500 motion-reduce:animate-none` and `delay-100` to `delay-300` (see `dashboard-views.tsx`). Always include `motion-reduce:animate-none`. Nothing else moves.
- Breakpoints are Tailwind's defaults (`sm` 640, `md` 768, `lg` 1024). Design for 375 and 1440, check 768 once.

## 3. Page anatomy

```
┌ app shell (D-01): top bar on phone with a menu button, left sidebar from `lg` up ┐
│ main  (mx-auto w-full max-w-6xl p-4 sm:p-6, space-y-6)                           │
│   <PageHeader title description action />    one h1, one primary action          │
│   content: cards, forms, tables, each with loading / empty / error state         │
└──────────────────────────────────────────────────────────────────────────────────┘
```

- Use `PageHeader` from `src/components/patterns/page-header.tsx` for the title row. The primary action goes in its `action` slot; on a phone it drops under the title.
- Forms are one column, `max-w-md` for short forms (login, change password), up to `max-w-2xl` for longer ones. Wide data (tables, timetable) uses the full container.
- Auth pages (`/login`, `/logout`, `/change-password`) use the centred `(auth)` layout, without the shell.

### App shell contract (for D-01)

- The menu is built from each module's `nav.ts` (`NavItem`: `href`, `label`, `permission`) and filtered by `me.permissions` from `GET /api/v1/me`. Hiding is cosmetic; the server always checks.
- Phone: a top bar with the app name, a menu button that opens a `Sheet` with the links, and the user's name with a "Sign out" link to `/logout`. From `lg`: a fixed sidebar styled with the `sidebar*` tokens.
- Every link is a real `<a>` (Next `Link`), reachable by Tab, with a visible focus ring and `aria-current="page"` on the active one.
- Add a "Skip to content" link as the first focusable element; the `main` element carries the matching id.

## 4. Components

Use shadcn/ui components from `src/components/ui` only (installed list is in `CLAUDE.md`). Never edit those files: wrap them in your module, or ask A to add a component in its own PR.

| Need | Use |
| --- | --- |
| Main action | `Button` (default variant), one per screen |
| Other actions | `Button variant="outline"` or `"ghost"`; `link` for in-text links |
| Delete, deactivate, reset | `AlertDialog` that names the thing ("Delete room B201?"), then `Button variant="destructive"` |
| Form fields | `Field` + `FieldLabel` + control + `FieldError` / `FieldDescription` inside a `FieldGroup` |
| Lists of records | `Table` (section 5) |
| Short messages | `sonner` toast for success ("Room saved"); inline text for errors |
| Status | `Badge` with a token tint (section 5) |
| Overlays | `Dialog` for forms and details, `Sheet` for the phone menu and side panels |
| Tabs | `Tabs`, only for switching views of the same data (for example Student / Teacher / Room timetable) |

Touch targets: `Button` default height is 32 px, which meets WCAG 2.2 AA (24 px). On phones prefer `size="lg"` for the main action of a form.

## 5. Recipes

### Forms (golden pages: `/login`, `/change-password`)

- Look at `src/app/(auth)/login/login-form.tsx` and `src/app/(auth)/change-password/change-password-form.tsx` and copy their shape.
- `noValidate` on the `<form>`; validate with the module's Zod schema (`schemas.ts`) for instant field errors; the server validates again.
- Every input has a `FieldLabel` (`htmlFor` = input `id`), the right `autoComplete`, and `aria-invalid` plus `aria-describedby` pointing at its `FieldError`.
- Field errors from the API are in `error.details.fieldErrors` (a map from field name to messages); show the first under its field. Anything else is one `role="alert"` line above the submit button, in fixed words: never print a server message or the submitted values.
- The submit button is disabled while pending and says what is happening ("Saving…"). Never rely on a spinner alone.
- Passwords: never prefilled, never logged, never in a URL.

### Tables

- `Table` in a `Card`-like container, `text-sm`, header cells `text-muted-foreground`, numbers right-aligned, one row action menu at the end (`DropdownMenu`) or one link per row.
- Under `md`, do not scroll a wide table sideways: render each row as a stacked card (label on the left, value on the right) from the same data.
- Lists from the API are paged (`page`, `pageSize`, `total`); show "Page 2 of 5" with Previous and Next buttons, not infinite scroll.
- Always render the three states: `LoadingState` while fetching, `EmptyState` when `total` is 0, `ErrorState` with a "Try again" button on failure.

### Status badges

Colour plus a word, never colour alone:

| Meaning | Classes |
| --- | --- |
| Open, active, saved | `Badge variant="outline"` with `border-transparent bg-success/10 text-success` |
| Scheduled, info | `border-transparent bg-info/10 text-info` |
| Warning (for example over capacity) | `border-transparent bg-warning/10 text-warning` |
| Conflict, error, inactive | `Badge variant="destructive"` |
| Closed, neutral | `Badge variant="secondary"` |

### Dates, times, numbers

- Show times in `Asia/Phnom_Penh`; the API sends UTC. Class times are 24 hour `HH:mm`. Dates read "Mon 14 Dec 2026" (use `Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Phnom_Penh' })`, one helper per module, not per component).
- Show counts as digits ("3 of 5"), not words.

### Words

- All UI strings live in the module's `messages.ts`, never inline, and are never built by gluing sentence pieces together (Khmer will need whole sentences).
- Short, plain, polite. Say what happened and what to do: "Too many failed attempts. Please wait 15 minutes and try again."
- Error text for sign-in never says whether the email exists.
- Buttons are verbs ("Save room", "Sign in"). Destructive confirmations repeat the object ("Delete room B201?").

## 6. The three states (required on every page and panel)

Use the shared components in `src/components/patterns/`:

| State | Component | Example |
| --- | --- | --- |
| Loading | `LoadingState label="Loading rooms" rows={5}` (also for `loading.tsx`) | skeleton rows, announced as a status |
| Empty | `EmptyState title description action?` | "No rooms yet", with a "New room" button for admins |
| Error | `ErrorState title description? action?` | "Could not load rooms", with a "Try again" button |

`PageHeader title description? action?` is the matching title row. These render `data-testid` values (`loading-state`, `empty-state`, `error-state`, `page-header`) that the E2E tests rely on.

## 7. Accessibility checklist (WCAG 2.2 AA)

Run this before every UI PR:

- [ ] Every input has a visible label; errors are linked with `aria-describedby`; invalid fields have `aria-invalid`.
- [ ] Whole page works with the keyboard only: logical Tab order, no keyboard trap, `Enter` submits forms, `Esc` closes dialogs and sheets.
- [ ] Focus ring is visible on every interactive element (the components bring it; do not remove `outline` or `ring` classes).
- [ ] Contrast comes from tokens only, so it is already checked. If you add a colour combination that is not a pair in `tests/design-contrast.test.ts`, add the pair to the test.
- [ ] One `h1`, headings in order, landmarks present (`header`, `nav`, `main`).
- [ ] Icons that only decorate have `aria-hidden="true"`; icon-only buttons have an `aria-label`.
- [ ] Status and errors do not rely on colour alone.
- [ ] No horizontal scroll at 375 px; text still readable when the browser zoom is 200%.
- [ ] Images (if any) have `alt`; decorative ones have `alt=""`.
- [ ] Respect `prefers-reduced-motion`: use the animations the components already have, add none.

## 8. Test hooks

Main actions, form fields, tables and state blocks carry a `data-testid`, kebab-case, `<area>-<element>`: `login-submit`, `rooms-new-button`, `rooms-table`, `change-password-newPassword` (field names keep the API's casing). The E2E suite (D-09) selects by role and name first and `data-testid` second, so keep accessible names stable too.

## 9. Do not

- No hex colours, no arbitrary Tailwind values, no inline `style` for colour or size. One exception: a width that comes from data, such as a progress bar's `width: 42%`.
- No new colours, fonts, shadows or animations beyond the ones above. Ask A.
- No editing files in `src/components/ui`.
- No `div` or `span` with `onClick`: use `Button` or a link.
- No `dangerouslySetInnerHTML`. Announcement Markdown is rendered through a sanitiser (D-05).
- No placeholder text as the only label.
- No new layout for a page type that already has a golden page.

## 10. Golden pages and review

| Pattern | Golden page | Where |
| --- | --- | --- |
| Single form on a centred card | Sign in | `src/app/(auth)/login` |
| Form with field errors from the API | Change password | `src/app/(auth)/change-password` |
| Shell, page header, list with the three states | D's first two pages (app shell D-01 and the announcements list) | to be added; A reviews them against this file and lists them here once merged |

Review checklist for a UI PR (what A looks for): tokens only, one primary action, `PageHeader`, the three states, strings in `messages.ts`, labels and focus, 375 px and 1440 px screenshots (dummy data only), `data-testid` on main actions.
