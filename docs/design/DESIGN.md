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
| `sidebar*` | The app shell navigation (D-01): white, with the current page on a soft green tint (`sidebar-primary`) |
| `brand` / `brand-foreground` / `brand-muted-foreground` | Deep KIT green surfaces: the dashboard welcome band and the login panel only |
| `gold` / `gold-foreground` | The logo's gold. Defined and contrast-tested, but **not used by components**: gold next to green competes for attention |
| `chart-1` to `chart-5` | Fills in the timetable grid and charts. Never put text directly on them: use `bg-chart-1/15` with `text-foreground`. |

**KIT brand.** The palette comes from the school logo (`public/kit-logo.png`): KIT green `#025E51` is `primary`, KIT gold `#D6B544` is `gold`. **Colour budget (60-30-10):** most of the screen is the neutral page and white cards; borders and grey text make up the middle; KIT green is the one accent, used only for what is active or clickable (current menu item, buttons, links, progress) and for the dashboard welcome band. Gold appears only inside the logo. Red only for problems (errors, "Needs attention"). The login panel is plain solid green: no texture, no pattern. The only gradient is the dashboard welcome band (`bg-linear-to-br from-brand to-primary`). Headings have no underline or divider; spacing separates them from the content.

Tints: write `bg-success/10 text-success`. The 10% tint is contrast-tested for `destructive`, `success`, `warning` and `info`. Do not use other opacities for text backgrounds.

**Changing a colour.** Edit `globals.css` and run `npm test`. `tests/design-contrast.test.ts` checks every text pair at 4.5:1 and every focus ring and input border at 3:1, in both themes, including the hover and tint states buttons and badges use. If it fails, the colour does not ship. Only A changes tokens.

### Typography

One typeface, a slightly larger scale than Tailwind's defaults, and generous line height. People read this app on phones between classes, often in a hurry, and many read English as a second language, so legibility comes first.

**Font.** Inter for everything (headings, text, numbers), loaded once in `src/app/layout.tsx` with `next/font` (self-hosted, no package). A plain screen font with a normal zero and clear numerals. We tried Atkinson Hyperlegible first (more distinct look-alike characters), but its slashed zero looked odd in IDs and times, so we use Inter. Do not add a second font. `font-heading` is the same face; use weight and size for hierarchy, not a different family. When Khmer is added, put Noto Sans Khmer after it in the font stack (both are on Google Fonts and load the same way).

**Scale** (set in `globals.css`, `@theme`; Tailwind classes keep their names):

| Class | Size | Line height | Use |
| --- | --- | --- | --- |
| `text-xs` | 13 px | 1.5 | Captions, dates under a title, badges. Never a sentence longer than one line. |
| `text-sm` | 15 px | 1.55 | Buttons, inputs, tables, helper text, list items |
| `text-base` | 16 px | 1.65 | Body text, announcement text, descriptions |
| `text-lg` | 18 px | 1.5 | Small section titles |
| `text-xl` | 20 px | 1.4 | Card and panel titles (`h2`) |
| `text-3xl` | 30 px | 1.2 | Page title (`h1`, `PageHeader`) |
| `text-4xl` | 36 px | 1.15 | Greeting on the dashboard, big numbers |

**Rules.**

1. **Nothing smaller than 13 px.** Tailwind's default 12 px is gone. Do not use arbitrary sizes.
2. **Line height 1.5 or more for anything read as sentences.** The scale already does this; do not add `leading-tight` or `leading-none` to paragraphs (headings and single numbers may).
3. **Lines of about 65 characters for reading text.** Put `max-w-prose` on paragraphs, announcement bodies and page descriptions. Comfortable reading is 50 to 75 characters per line; full-width text on a laptop is well over 100.
4. **Sentence case, never ALL CAPS** for labels, dates or names. Capitals read slower and lose word shape; letter spacing (`tracking-wide`, `tracking-widest`) is not used on small text.
5. **Weights:** 400 for text, 500 (`font-medium`) for labels and item titles, 600 (`font-semibold`) for headings and big numbers. Avoid 300 or lighter: thin strokes disappear on cheap screens.
6. **Muted text is for secondary information only** (dates, hints). It is never the only place an important fact appears, and it is never smaller than 13 px.
7. **Numbers:** `tabular-nums` only where numbers sit in a column and must line up (tables, timetable). Elsewhere the proportional figures read better.
8. **Wrapping:** headings use `text-wrap: balance` and paragraphs `text-wrap: pretty` (set globally in `globals.css`), so there are no single orphan words.

Why: WCAG 2.2 SC 1.4.12 (line height 1.5, paragraph spacing 2x) and technique C21 (1.5 to 2 helps people with cognitive disabilities track lines); line-length research summarised by Baymard Institute (50 to 75 characters) and Nanavati and Bias (about 70 or fewer); all-caps reading-speed findings summarised by NN/g ("Glanceable fonts") and Stanford UIT.

### Space and shape

See "Typography" below for the font, sizes and reading rules.
- Spacing is Tailwind's 4 px scale. Gaps inside a form or card: `gap-4`. Between page sections: `space-y-6`. Page padding: `p-4`, `sm:p-6`.
- Shape: `rounded-xl` for cards and panels (radius 0.75rem); components bring their own radius. No shadows on cards (the card ring is enough); popovers and menus bring their own.
- Sections (dashboard, see `dashboard-views.tsx` `Section`): the heading sits on the page, not in a box: a small icon, the title (`text-sm font-medium text-muted-foreground`) and an optional "· count". **The heading is the link to the full page and uses the same word as the sidebar** ("Announcements", "Feedback"), so there is one name per place and no separate "View all" link. Only the content is boxed, once: a list of rows goes in one `rounded-xl border bg-card` box split by `divide-y` (rows `px-6 py-5`); separate items (today's classes) are each their own card with no box around the group. Never a box inside a box. Boxes fit their content; sections side by side line up at their headings.
- Show only what the reader does not already know: never their own name or role on their own data. A class card shows time and room, the course, and the other side of the class (the teacher to a student, the section to a teacher). Before adding a line to a card, ask who needs it.
- Clickable cards: the whole card is the click target, with one link inside (the title) stretched over it (`after:absolute after:inset-0`, card `relative`) and `has-[a:focus-visible]` for the focus ring. Never wrap a card in a second link, and never put another link or button inside such a card.
- Unread (announcements, PRT-13): an unread item has a small green dot (`UnreadDot`, with the word "Unread" for screen readers) and a semibold title; a read one has a normal-weight title and no dot. The menu shows the count next to the link, and the dashboard heading says "· 2 new". An item counts as read when its page is opened. Reuse `UnreadDot` for any future "new" marker instead of a new colour.
- Dashboard: **one column**, `max-w-3xl` (the same width as the announcements pages), read top to bottom: welcome band, today's classes, announcements, feedback. Admin: a uniform grid of stat tiles, each one the link to the page where that number is handled (no "shortcuts" row that repeats the sidebar). Spacing is generous: `space-y-12` between sections, `gap-4` between cards, `gap-4` from a heading to its content, `p-5` inside a card.
- Motion: panels may fade in on load with `animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-500 motion-reduce:animate-none` and `delay-75` to `delay-200` (see `dashboard-views.tsx`). Always include `motion-reduce:animate-none`. Nothing else moves.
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
- Phone: a white top bar with the menu button and the logo row; the button opens a `Sheet` with the same menu. From `lg`: a fixed white sidebar (`w-64`, `border-r`) styled with the `sidebar*` tokens: logo row, menu, account row pinned to the bottom.
- Logo row: the logo and "KIT School System" on one line (`BrandMark`). No tagline, no second colour.
- Menu items: an icon (lucide, `src/components/layout/nav-icons.ts`) plus a short noun label, `h-10`. Admin pages sit under an "Administration" heading. Add an icon for every new page; every label is **one word** ("Timetable", "Results", "Forms", not "My timetable" or "Feedback results"); the heading it sits under supplies the context.
- Account row: avatar initials, name and role; clicking it opens a menu with "Change password" and "Sign out".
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
