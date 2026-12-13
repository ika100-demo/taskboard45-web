# Design — 001 Task list and create form on the start page

## Decisions

- The browser never calls the Task API. `app/page.tsx` is an async Server Component that calls `listTasks()` on every request (`export const dynamic = "force-dynamic"` plus `fetch(..., { cache: "no-store" })`) (AC-001.4). The create goes through the Server Action `createTaskAction` in `app/actions.ts`, which calls `POST /tasks` server-side. This follows the spec's "Notes for this repo".
- The Server Action is passed to the client component as a prop (`createTask`), and the form does not post itself. The client component checks the title first and sends no request when the title is invalid (AC-001.5). Its inputs are controlled, so they keep their values on every failure without any form-reset behaviour from React 19 `<form action>` (AC-001.5, AC-001.7). Unit tests, acceptance tests and the contract adapter can pass the real action (with `fetch` stubbed) or a fake.
- The list state lives in the one client component `TaskBoard`, seeded from the server-rendered list. A `201` appends the returned task locally (AC-001.3). There is no `revalidatePath` or `router.refresh()`, because a second `GET /tasks` after every create would add a failure mode the spec does not describe. The reload in AC-001.4 reads the list fresh anyway.
- Departs from ux.md "the form is the one client part": the list also renders inside the client `TaskBoard`, because a task saved by the form has to appear in the list without a reload. `TaskList` stays a pure presentational component.
- In the load-error state, a later successful save keeps the load-error text and shows only the status message "Task added: <title>" (ux.md States). The client never invents a partial list.
- Title validation is a single pure function `validateTask` in `lib/tasks/validate.ts`. The form, the Server Action (defence in depth, so it never calls the API with an invalid title) and `tests/contract/adapter.ts` all use it. Length is counted in Unicode code points (`[...title.trim()].length`) after `String.prototype.trim()`, to match the provider's Python `len(str.strip())`.
- 5 s timeout with `AbortSignal.timeout(5000)` on both calls. No retry, so a `POST /tasks` is never sent twice. The client also ignores submits while one is in flight (contract Timeouts, AC-001.6, AC-001.7).
- `/api/ready` does not depend on the Task API. When the API is down the page still renders its load-error text (AC-001.6). Taking the web pods out of rotation would replace that with a gateway error.
- No ADR: the server-side API client pattern is the platform's documented default for web-nextjs and is local to this feature here.

## Modules

| Module | Responsibility | New / changed |
|---|---|---|
| `lib/tasks/types.ts` | `Task`, `NewTask`, `ListResult`, `CreateResult`, `CreateTask` types; `isTask` guard | new |
| `lib/tasks/validate.ts` | `validateTask(body)`: the title rule and its fixed message | new |
| `lib/tasks/api.ts` | server-side Task API client: `listTasks()`, `createTask()`, reads `API_URL`, timeout, response mapping, logging | new |
| `app/actions.ts` | `"use server"` `createTaskAction(input)`: validates, then delegates to `createTask` | new |
| `app/_components/task-list.tsx` | presentational list / "No tasks yet" / load-error text | new |
| `app/_components/task-board.tsx` | `"use client"`: form state, submit, list state, focus and live regions | new |
| `app/page.tsx` | async Server Component: heading, calls `listTasks()`, renders `TaskBoard` | changed (template content replaced) |
| `app/globals.css` | panel, field, message and row styles, `--danger` token (light and dark) | changed |
| `app/_components/feature-card.tsx`, `app/_components/icons.tsx` | template-only, unused after the page change | deleted |
| `tests/contract/adapter.ts` | wires the contract check to `validateTask` and `TaskBoard` | changed |
| `docs/env-vars.md` | documents `API_URL` | changed |

## Contract

### Upstream (Task API, consumed server-side)

This is the spec's contract, unchanged: `GET /tasks` → `200 Task[]`; `POST /tasks` `{"title": string, "due_date": "YYYY-MM-DD" | null}` → `201 Task` | `422 {"detail": [{"loc": [...], "type": str, "msg": str}]}` | `503 {"detail": "Task storage unavailable"}`. Base URL from `API_URL` (in the cluster `http://taskboard45-api`). The URL is built as `${API_URL without trailing slashes}/tasks`.

### Types (`lib/tasks/types.ts`)

```ts
export interface Task { id: string; title: string; due_date: string | null }
export interface NewTask { title: string; due_date: string | null }
export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
export type CreateResult =
  | { ok: true; task: Task }
  | { ok: false; error: "title" }   // client check failed, or 422 naming title
  | { ok: false; error: "save" };   // anything else
export type CreateTask = (input: NewTask) => Promise<CreateResult>;
export function isTask(v: unknown): v is Task; // id non-empty string, title string, due_date string|null
```

### Validation (`lib/tasks/validate.ts`)

```ts
export const TITLE_MESSAGE = "Title must be 1 to 200 characters";
export function validateTask(body: Record<string, unknown>): Record<string, string>;
// {} when typeof body.title === "string" && 1 <= [...body.title.trim()].length <= 200
// { title: TITLE_MESSAGE } otherwise (missing, not a string, empty, whitespace only, > 200)
```

### Server-side client (`lib/tasks/api.ts`)

```ts
export const API_TIMEOUT_MS = 5000;
export async function listTasks(): Promise<ListResult>;
export async function createTask(input: NewTask): Promise<CreateResult>;
```

- `listTasks`: `GET` with `cache: "no-store"` and `signal: AbortSignal.timeout(5000)`. It returns `{ok: true, tasks}` only for `200` with a JSON array whose every element passes `isTask`, keeping the API's order. It returns `{ok: false}` in every other case: `API_URL` unset, connection error, timeout, any other status, a body that is not JSON or not that shape (AC-001.1, AC-001.2, AC-001.6).
- `createTask`: `POST` with JSON body `{"title": input.title, "due_date": input.due_date}` (title sent as typed, `null` for an empty date), `Content-Type: application/json`, same timeout, `cache: "no-store"`, no retry.
  - `201` whose body passes `isTask` → `{ok: true, task}`. The task is shown as returned, with the trimmed title (AC-001.3).
  - `422` whose `detail` is an array containing an entry whose `loc` names `title` → `{ok: false, error: "title"}`. `loc` names `title` when it is an array whose last element is `"title"`, or a string whose last dotted part is `"title"` (the contract check feeds the plain field name) (AC-001.5).
  - Everything else → `{ok: false, error: "save"}`. That includes `503`, other statuses, a `422` not naming `title`, a body that is not JSON or not the documented shape, a connection error, a timeout, and `API_URL` unset (AC-001.7).
- Logging: every failure logs one line through `@/lib/logger`, `logger.warn("task api call failed", { call: "GET /tasks" | "POST /tasks", status?: number, error?: string })`. An unset `API_URL` logs `logger.error("API_URL is not set", { call })`. Titles are not logged.

### Server Action (`app/actions.ts`)

```ts
"use server";
export async function createTaskAction(input: NewTask): Promise<CreateResult>;
// validateTask(input) has errors → { ok: false, error: "title" } without calling the API; else createTask(input)
```

### UI (`app/_components/task-board.tsx`, `"use client"`)

```ts
export function TaskBoard(props: { initialTasks: Task[]; loadFailed: boolean; createTask: CreateTask }): JSX.Element;
```

`app/page.tsx` renders `<main id="main-content">`, `<h1>Tasks</h1>`, then `<TaskBoard initialTasks={...} loadFailed={!result.ok} createTask={createTaskAction} />`. The DOM below is binding for tests:

| Element | Accessible name / text | Attributes |
|---|---|---|
| section "New task" | `h2` "New task" | `aria-labelledby` the `h2` |
| form | — | `noValidate` |
| title input | label "Title" | `id="task-title"`, `name="title"`, `type="text"`, no `required`, no `maxLength`; while invalid `aria-invalid="true"` and `aria-describedby="task-title-error"` |
| title message | "Title must be 1 to 200 characters" | `id="task-title-error"`, `role="alert"`, rendered only on a title error |
| due date input | label "Due date (optional)" | `id="task-due-date"`, `name="due_date"`, `type="date"` |
| save message | "The task could not be saved. Please try again." | `id="task-form-error"`, `role="alert"`, rendered only on a save error |
| submit button | "Add task", "Adding…" while in flight | `type="submit"`, `className="btn btn-primary"`, `aria-disabled="true"` while in flight (not `disabled`, so focus stays) |
| status region | "Task added: <title>" after a save | `id="task-status"`, `role="status"`, `aria-live="polite"`, visually hidden |
| section "All tasks" | `h2` "All tasks" | `aria-labelledby` the `h2` |
| list | `ul`, one `li` per task in order | title text; due date as `<time dateTime="YYYY-MM-DD">YYYY-MM-DD</time>` or the text "No due date" |
| empty text | "No tasks yet" | only when `!loadFailed` and the list is empty |
| load error text | "Tasks could not be loaded. Please try again later." | only when `loadFailed` (replaces list and empty text) |

Submit behaviour (pseudocode):

```
onSubmit(e): e.preventDefault(); if inFlight: return
  clear title error and save error
  if validateTask({title}).title: show title error; focus title; return          // no request (AC-001.5)
  inFlight = true
  result = await createTask({ title, due_date: dueDate === "" ? null : dueDate }) // a thrown action counts as "save"
  inFlight = false
  ok      → append result.task to tasks; title = ""; dueDate = ""; status = `Task added: ${result.task.title}`; focus title (AC-001.3)
  "title" → show title error; keep values; focus title (AC-001.5)
  "save"  → show save error; keep values; list unchanged; focus stays on the button (AC-001.7)
```

## Data

None in this repo. Tasks are held by `taskboard45-api`. The only config is `API_URL` (no default; in the cluster `http://taskboard45-api`, set by the system's gitops entry).

## Testing notes

- The API is called server-side, so acceptance tests run in Vitest: stub `globalThis.fetch` (and set `process.env.API_URL`), then `render(await HomePage())` for the page, or render `TaskBoard` with `createTask={createTaskAction}` for the form round-trip. With a fake `createTask` you can assert exactly what is sent.
- Playwright runs the app without a Task API, so `/` shows the load-error state there. The e2e specs only check the page's structure. The smoke tests check a deployed instance: a read-only check that "All tasks" renders a list or "No tasks yet" (never the load-error text), and a `@smoke @writes` check that adds `smoke-<uuid>` and finds it after a reload.
