---
spec_id: 001-task-list-and-create-form-on-the-start
spec_hash: 4aa8da5ace91
---

# UX — 001 Task list and create form on the start page

One screen: the start page `/` replaces the template's hero, feature grid and "Get started" steps with a page heading, the create form and the task list. The root layout (skip link, `SiteHeader` with Health / Ready / Metrics, `SiteFooter`, `HydrationMarker`) stays unchanged. The spec has no stories, so the flows below are grouped by the person's goal and name the criteria they serve.

## Flows

### F1 — See my tasks

1. The person opens `/`. The server reads `GET /tasks` on this request, never from a cache (AC-001.4).
2. The page shows the heading "Tasks", the create form, then the list under "All tasks" (AC-001.1, AC-001.2).
3. Outcome, one of:
   - tasks exist: one row per task in the order the API returned them, oldest first, each with its title and either its due date written `YYYY-MM-DD` or "No due date" (AC-001.1);
   - no task exists: the text "No tasks yet" in place of the list, form still shown (AC-001.2);
   - the API cannot be reached, takes longer than 5 s or answers anything but `200` with an array: the text "Tasks could not be loaded. Please try again later." in place of the list, form still shown (AC-001.6).

### F2 — Add a task

1. On `/`, the person moves to the "Title" field and types "Water plants" (AC-001.3).
2. Optionally picks a date in "Due date (optional)", e.g. 2027-02-01; leaving it empty means no due date (AC-001.3).
3. Activates "Add task" (button or Enter in a field). The button shows "Adding…" and further submits are ignored until the answer, so a create is never sent twice (AC-001.3, AC-001.7).
4. Outcome, one of:
   - saved (`201`): the returned task appears as the last row of the list with its due date (or "No due date"), "No tasks yet" disappears if it was shown, both fields are emptied, focus returns to "Title" for the next task, a screen reader hears "Task added: Water plants" (AC-001.3);
   - title invalid before sending (empty, whitespace only, or longer than 200 characters after trimming): no request is sent, "Title must be 1 to 200 characters" appears under the title field, both values stay, focus moves to "Title" (AC-001.5);
   - API answers `422` naming `title`: same as the line above (AC-001.5);
   - any other failure (no connection, timeout after 5 s, `503`, other status or body): "The task could not be saved. Please try again." appears above the button, both values stay, the list is unchanged, focus stays on "Add task" (AC-001.7).
5. The person reloads `/`: the new task is still listed at the end, because the list is read again from `GET /tasks` (AC-001.4).

### F3 — Correct and retry

1. After a title error or a save error, the person edits the values (or leaves them) and activates "Add task" again (AC-001.5, AC-001.7).
2. On that submit both previous messages are removed first; the new result is shown as in F2 step 4 (AC-001.5, AC-001.7).

## Screens

### S1 — Start page

- Route: `/` (`app/page.tsx`, Server Component; the form is the one client part).
- Purpose: see every task and add a new one without leaving the page.
- Criteria: AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7.

Elements in order (inside `<main id="main-content">`):

1. `h1` "Tasks".
2. Section "New task" (`h2`), the create form, `noValidate` so the app's own message is shown instead of the browser bubble:
   1. Label "Title", text input `name="title"`. No `required` and no `maxLength` attribute: the 1 to 200 rule is checked by the form on submit so the exact message appears and a too-long value stays as typed (AC-001.5).
   2. Title message slot, directly under the input: empty, or "Title must be 1 to 200 characters" (AC-001.5).
   3. Label "Due date (optional)", date input `name="due_date"` (`type="date"`, value `YYYY-MM-DD`; empty sends `null`) (AC-001.2, AC-001.3).
   4. Form message slot: empty, or "The task could not be saved. Please try again." (AC-001.7).
   5. Primary button "Add task" (`btn btn-primary`); reads "Adding…" while a submit is in flight (AC-001.3).
   6. Visually hidden polite status region: "Task added: <title>" after a save (AC-001.3).
3. Section "All tasks" (`h2`), exactly one of:
   - `ul` of task rows; each `li` shows the title (wrapping, never truncated) and, right of it on wide screens or under it on narrow ones, the due date as `<time dateTime="2027-01-15">2027-01-15</time>` or the muted text "No due date" (AC-001.1, AC-001.3);
   - the text "No tasks yet" (AC-001.2);
   - the text "Tasks could not be loaded. Please try again later." (AC-001.6).

```
+--------------------------------------------------------------+
| [T] taskboard45-web                  Health  Ready  Metrics  |  SiteHeader (unchanged)
+--------------------------------------------------------------+
|  Tasks                                                 (h1)  |
|                                                              |
|  New task                                              (h2)  |
|  +--------------------------------------------------------+  |
|  | Title                                                  |  |
|  | [______________________________________________]       |  |
|  | Title must be 1 to 200 characters      (only on error) |  |
|  | Due date (optional)                                    |  |
|  | [ yyyy-mm-dd    v ]                                    |  |
|  | The task could not be saved. Please try again. (error) |  |
|  | [ Add task ]                                           |  |
|  +--------------------------------------------------------+  |
|                                                              |
|  All tasks                                             (h2)  |
|  +--------------------------------------------------------+  |
|  | Buy milk                                    2027-01-15 |  |
|  |--------------------------------------------------------|  |
|  | Call Anna                                  No due date |  |
|  +--------------------------------------------------------+  |
+--------------------------------------------------------------+
| SiteFooter (unchanged)                                       |
+--------------------------------------------------------------+
```

Reuses: root layout with `SiteHeader`, `SiteFooter`, `HydrationMarker`, skip link; CSS tokens and classes in `app/globals.css` (`.section`, `.section-head`, `.section-title`, `.btn`, `.btn-primary`, `--surface`, `--border`, `--radius`, `--muted`, `:focus-visible` ring). `FeatureCard`, the icons and `.hero` are no longer used on this page. New styles go in `globals.css` next to the existing ones: a bordered surface panel for the form and the list (like `.card`, without the hover lift), field / label / message styles, list rows, and a `--danger` colour token (light and dark) for message text and the invalid input border.

## States

### S1 — Start page, list area

| State | What the person sees |
|---|---|
| Loading | No separate loading screen: the page is rendered on the server after `GET /tasks` answers or times out (at most 5 s); the browser's own page-load indicator shows progress. |
| Empty | "No tasks yet" under "All tasks"; form shown above (AC-001.2). |
| Error | "Tasks could not be loaded. Please try again later." under "All tasks" instead of the list; form shown above (AC-001.6). After a later successful save on this same page view the message stays (no partial list is invented), the form empties and the status region says "Task added: <title>"; a reload then shows the list. |
| Success | The list of rows, oldest first, each title with `YYYY-MM-DD` or "No due date" (AC-001.1). |

### S1 — Start page, create form

| State | What the person sees |
|---|---|
| Empty (idle) | Empty "Title", empty "Due date (optional)", "Add task" button, no messages. |
| Loading (submitting) | Button reads "Adding…" and has `aria-disabled="true"`; inputs keep their values; another submit is ignored (AC-001.3). |
| Error, title | "Title must be 1 to 200 characters" under the title field, input marked invalid, both values kept, list unchanged (AC-001.5). |
| Error, save | "The task could not be saved. Please try again." above the button, both values kept, list unchanged (AC-001.7). |
| Success | New row at the end of the list with its due date or "No due date"; "No tasks yet" gone; both fields empty; no visible message; status region "Task added: <title>" (AC-001.3). |

## Accessibility

- Headings: one `h1` "Tasks"; `h2` "New task" and `h2` "All tasks", each section `aria-labelledby` its heading. The list is a real `ul`/`li` so screen readers announce its length.
- Keyboard order: skip link, header brand and nav links (unchanged), "Title", "Due date (optional)", "Add task". The list has no interactive elements. Enter in either field submits the form.
- Labels: visible `<label for>` on both inputs: "Title" and "Due date (optional)". The button's name is its text ("Add task", "Adding…").
- Focus after each action:
  - saved: focus moves to "Title" (now empty) for the next entry;
  - title error (client check or `422`): focus moves to "Title";
  - save error: focus stays on "Add task"; the message is announced by its `role="alert"`;
  - page load: browser default, nothing is focused by script.
- Messages:
  - title message: `id` referenced by the title input's `aria-describedby`, input gets `aria-invalid="true"` while it shows; the message has `role="alert"` so it is read even though focus is already near it;
  - save message: `role="alert"` in the form message slot;
  - success: visually hidden `role="status"` (`aria-live="polite"`) region with "Task added: <title>";
  - load error and "No tasks yet": plain text in the list section, read in normal page order (no alert on load).
- Colour independence: every message is its full text; the `--danger` colour and the invalid border only add to it. "No due date" is words, not just a muted dash. Text and the `--danger` token meet 4.5:1 contrast on `--surface` in light and dark themes.
- Dates: shown as `YYYY-MM-DD` inside `<time dateTime>`; the date input uses the browser's native, keyboard-operable picker.
- Motion: no animation on new rows beyond what `prefers-reduced-motion` already allows in `globals.css`.
