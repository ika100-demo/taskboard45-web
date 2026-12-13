---
spec_id: 001-task-list-and-create-form-on-the-start
shape: web-nextjs
spec_hash: 4aa8da5ace91
summary: Start page lists tasks from the Task API server-side and adds new ones through a Server Action
tasks:
  - id: t1
    title: Server-side Task API client, title validation and Server Action
    files: [lib/tasks/types.ts, lib/tasks/validate.ts, lib/tasks/api.ts, app/actions.ts, tests/tasks-validate.test.ts, tests/tasks-api.test.ts, tests/actions.test.ts, docs/env-vars.md]
    covers: [AC-001.1, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7]
    parallel_safe: true
    depends_on: []
    done: true
  - id: t2
    title: TaskBoard client component (create form and task list) with styles
    files: [app/_components/task-list.tsx, app/_components/task-board.tsx, app/globals.css, tests/task-board.test.tsx]
    covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.5, AC-001.6, AC-001.7]
    parallel_safe: true
    depends_on: [t1]
    done: true
  - id: t3
    title: Replace the start page, wire the contract adapter and smoke tests
    files: [app/page.tsx, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, tests/contract/adapter.ts, e2e/home.spec.ts, e2e/smoke.spec.ts]
    covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7]
    parallel_safe: true
    depends_on: [t1, t2]
    done: true
---

# Plan — 001 Task list and create form on the start page

See [design.md](design.md) for the binding contract (types, function signatures, DOM ids and texts) and [ux.md](ux.md) for layout, states and accessibility. Levels: t1 → t2 → t3. No new packages, no gitops change (`API_URL` is provided by the system).

## t1 — Server-side Task API client, title validation and Server Action

**Files:** lib/tasks/types.ts, lib/tasks/validate.ts, lib/tasks/api.ts, app/actions.ts, tests/tasks-validate.test.ts, tests/tasks-api.test.ts, tests/actions.test.ts, docs/env-vars.md
**Covers:** AC-001.1, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7
**Goal:** Everything server-side. A typed client for `GET /tasks` and `POST /tasks` that reads `API_URL`, never caches, times out after 5 s, never retries, and maps every response to the design's `ListResult` and `CreateResult`. The pure title rule is shared by form, action and contract check. The `"use server"` action `createTaskAction` validates and then delegates.

**Implementation notes:**
- `types.ts`: `Task`, `NewTask`, `ListResult`, `CreateResult`, `CreateTask`, `isTask` exactly as in design.md.
- `validate.ts`: `TITLE_MESSAGE` and `validateTask(body)`. The title must be a string with `1 <= [...title.trim()].length <= 200`; missing or non-string is an error too.
- `api.ts`: read `process.env.API_URL` per call (not at module load, so tests can set it). Strip trailing slashes and append `/tasks`. Pass `cache: "no-store"` and `signal: AbortSignal.timeout(API_TIMEOUT_MS)` on both calls.
- `listTasks`: `{ok: true}` only for `200` and an array of `isTask` items. Everything else, including a thrown fetch or an `res.json()` failure, is `{ok: false}`.
- `createTask`: send `{"title", "due_date"}` with `Content-Type: application/json`. The result is `201` + `isTask` → ok, a `422` naming `title` (array `loc` ending in `"title"`, or string `loc` whose last dotted part is `"title"`) → `"title"`, anything else → `"save"`.
- Log each failure with `logger.warn("task api call failed", { call, status | error })`. An unset `API_URL` logs `logger.error`. Never log titles.
- `app/actions.ts`: `"use server"`; `createTaskAction(input)` returns `{ok: false, error: "title"}` without a fetch when `validateTask` fails, else `createTask(input)`.
- `docs/env-vars.md`: new "Task API" section with `API_URL`, no default, and the in-cluster value `http://taskboard45-api`, set by the system's gitops entry. Server-side only, never `NEXT_PUBLIC_`.
- Unit tests stub `globalThis.fetch`. They cover each mapping branch (200 good and bad shapes, non-JSON, 503, 201, 201 bad body, 422 with array and string `loc`, 422 on `due_date`, timeout via a rejected `AbortError`, unset `API_URL`), the exact request (URL, method, body, `cache`, `signal` present), the boundaries of `validateTask` (0, 1, 200, 201 characters, whitespace only, padded 200) and the action's no-fetch path.

**Done when:** the unit tests pass and `devbox run quality` is clean. The acceptance tests that drive `listTasks`, `createTask` or `createTaskAction` directly pass.

## t2 — TaskBoard client component (create form and task list) with styles

**Files:** app/_components/task-list.tsx, app/_components/task-board.tsx, app/globals.css, tests/task-board.test.tsx
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.5, AC-001.6, AC-001.7
**Goal:** The `"use client"` `TaskBoard({ initialTasks, loadFailed, createTask })` renders both sections ("New task" form, "All tasks" list) with the DOM, texts, ids, focus moves and live regions in design.md and ux.md. `TaskList` is presentational.

**Implementation notes:**
- `task-list.tsx`: props `{ tasks: Task[]; loadFailed: boolean }`. It renders exactly one of: the load-error text (when `loadFailed`), "No tasks yet", or a `ul` of `li` with the title and `<time dateTime={d}>{d}</time>` or "No due date". No `"use client"` directive (it is rendered inside the client board).
- `task-board.tsx`: controlled `title` and `dueDate` state, `tasks` state seeded from `initialTasks`, an in-flight ref that ignores re-submits, `titleError`/`saveError`/`status` state. The submit flow follows the design's pseudocode. A rejected `createTask` promise counts as `"save"`.
- Inputs and messages: label/`htmlFor`, `aria-invalid` and `aria-describedby="task-title-error"` only while the title error shows. Both messages use `role="alert"`. The button uses `aria-disabled="true"` and the text "Adding…" while in flight. The status region is `role="status"` and visually hidden.
- Focus: title input after a save and after a title error, via a ref in an effect after the state update. The button keeps focus after a save error.
- Each section is `aria-labelledby` its `h2` (`"New task"`, `"All tasks"`). Reuse `.section`, `.section-head`, `.section-title`, `.btn`, `.btn-primary`.
- `globals.css`: `--danger` token in `:root` and the dark block (4.5:1 on `--surface`), a `.panel` (bordered surface like `.card`, no hover lift), `.field`, `.field-label`, `.field-message`, `.form-message`, `[aria-invalid="true"]` border, `.task-row` (title wraps, the due date sits right on wide screens and below on narrow ones), `.visually-hidden`. No horizontal overflow at 375 px.
- Unit tests with a fake `createTask` cover: the rendered list order and dates, empty and load-error states, the exact `NewTask` sent (with an empty date sending `null`), append and clear on ok, the title error with no call for empty, whitespace and 201 characters, the `"title"` and `"save"` results keeping values, a double submit sending once, and focus targets. Use `findBy`/`waitFor` for effect-driven state.

**Done when:** the unit tests pass and `devbox run quality` is clean. The acceptance tests that render `TaskBoard` with a fake or real `createTask` pass.

## t3 — Replace the start page, wire the contract adapter and smoke tests

**Files:** app/page.tsx, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, tests/contract/adapter.ts, e2e/home.spec.ts, e2e/smoke.spec.ts
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7
**Goal:** `/` becomes the task board: an async Server Component that reads the list on every request and hands it, with the Server Action, to `TaskBoard`. The template's start page content and its now-unused components go. The contract check, the template's page and e2e tests and the smoke tests now match the new page.

**Implementation notes:**
- `app/page.tsx`: `export const dynamic = "force-dynamic"`. `export default async function HomePage()` calls `listTasks()` and renders `<main id="main-content">`, `<h1>Tasks</h1>`, then `<TaskBoard initialTasks={r.ok ? r.tasks : []} loadFailed={!r.ok} createTask={createTaskAction} />`.
- Delete `app/_components/feature-card.tsx` and `app/_components/icons.tsx`. Nothing else imports them, and as untested files under `app/` they would lower coverage. Leave the template's unused CSS classes alone.
- `tests/page.test.tsx`: replace the template assertions. Stub `fetch` and set `API_URL`, then `render(await HomePage())`. Assert the `main` landmark id, the single `h1` "Tasks", the `h2`s ["New task", "All tasks"], one list case and one load-failure case.
- `tests/contract/adapter.ts`: `base` returns `{ title: "Water plants", due_date: null }` and `validate` returns `validateTask(body)`. `showResponse` sets `API_URL`, stubs `fetch` to answer with `response.status` and the JSON body, renders `TaskBoard` with `createTask={createTaskAction}`, types a valid title and clicks "Add task". It then awaits a message and returns `{ fields: { title: <#task-title-error text> } }` when shown and `form: <#task-form-error text>` when shown. Restore `fetch` and clean up afterwards.
- `e2e/home.spec.ts`: the `h1` is "Tasks" now and the "Check health" link is gone. Check the header's Health link (`/api/health`) instead and keep the landmark, 404 and 375 px tests. The page renders without an API (load-error state), so do not assert list contents here.
- `e2e/smoke.spec.ts`: keep the root check. Add a read-only `@smoke` test: "All tasks" shows a list or "No tasks yet" and never the load-error text. Add a `@smoke @writes` test: `gotoHydrated`, add `smoke-<uuid>` with a due date, see it as the last row, reload and see it still listed.

**Done when:** `devbox run test` passes with coverage at or above thresholds, including the contract check (`tests/contract.test.ts`) and every acceptance test for AC-001.1 to AC-001.7. `devbox run quality` is clean and `devbox run e2e` passes.
