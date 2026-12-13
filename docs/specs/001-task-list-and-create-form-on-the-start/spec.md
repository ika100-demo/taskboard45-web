---
spec_id: 001-task-list-and-create-form-on-the-start
title: Task list and create form on the start page
status: done
priority: P1
shape: web-nextjs
parent: ika100-demo/taskboard45-gitops:001-persistent-tasks-in-postgres-with-web-ui
---

# 001 — Task list and create form on the start page

## Problem

The Task API of taskboard45 keeps tasks in the memory of one running instance: every restart or redeploy loses all tasks, and two instances would each show a different list. The web site is still an empty template, so people can only reach tasks by calling the API directly. Until tasks survive a deploy and people can see and add them in a browser, taskboard45 is not usable as a task board.

## System context

Slice of the system plan `001-persistent-tasks-in-postgres-with-web-ui` in `ika100-demo/taskboard45-gitops` for `taskboard45-web` (web-nextjs). The system criteria and the contract below are binding: every criterion of this spec implements one of them and names it: `(system AC-<NNN>.<n>)`.

### System criteria

- **AC-001.4** Given the tasks "Buy milk" (due 2027-01-15) and then "Call Anna" (no due date) exist, when a person opens the web UI's start page, then the page lists both tasks, "Buy milk" first, each with its title and its due date shown as `2027-01-15` or as "No due date".
- **AC-001.5** Given no task exists, when a person opens the web UI's start page, then it shows the text "No tasks yet" and the create form.
- **AC-001.6** Given the web UI's start page, when a person enters the title "Water plants" and the due date 2027-02-01 in the create form and submits it, then "Water plants" with `2027-02-01` appears at the end of the list without the person reloading, the form is emptied, and the task is still listed after a page reload and in `GET /tasks`.
- **AC-001.7** Given the web UI's create form, when a person submits it with an empty or whitespace-only title, or a title longer than 200 characters, then the form shows the message "Title must be 1 to 200 characters" at the title field, keeps the entered values, and no task is created.
- **AC-001.8** Given the Task API cannot be reached or answers with an error, when a person opens the start page, then it shows "Tasks could not be loaded. Please try again later." instead of the list; and when a person submits the create form, then the form shows "The task could not be saved. Please try again." and keeps the entered values.

### Contract

Provider: `taskboard45-api`, reached in the cluster at `http://taskboard45-api` (the web UI reads it from `API_URL`).
Consumer: `taskboard45-web`, server-side only. No authentication (A9). All bodies are JSON (`Content-Type: application/json`).

Task object:

| Field | Type | Notes |
|---|---|---|
| `id` | string | server-assigned, opaque, non-empty, unique; never chosen by the client |
| `title` | string | 1 to 200 characters, stored trimmed |
| `due_date` | string or `null` | calendar date `YYYY-MM-DD`; past dates accepted |

### `GET /tasks`

- `200` with a JSON array of task objects, every task, oldest created first (no paging). `[]` when there is none.
- `503` with `{"detail": "Task storage unavailable"}` when the database is unreachable or does not answer in time.

### `POST /tasks`

Request: `{"title": "<string>", "due_date": "<YYYY-MM-DD>" | null}`; `due_date` may be left out (same as `null`); unknown
fields are ignored.

- `201` with the created task object (title trimmed).
- `422` with FastAPI's native validation body (see Errors) when `title` or `due_date` breaks a rule; nothing is stored.
- `503` with `{"detail": "Task storage unavailable"}` when the database is unreachable or does not answer in time; nothing is
  stored (the create is one transaction, rolled back or never committed).

The web UI sends `due_date` as the value of a date input (`YYYY-MM-DD`) or `null` when the input is empty (A4).

### Rules

```yaml
rules:
  - id: title-required
    endpoint: POST /tasks
    field: title
    kind: required
    value: true
    code: missing
    provider: taskboard45-api
    consumers: [taskboard45-web]
  - id: title-min
    endpoint: POST /tasks
    field: title
    kind: min_length
    value: 1
    code: string_too_short
    provider: taskboard45-api
    consumers: [taskboard45-web]
  - id: title-max
    endpoint: POST /tasks
    field: title
    kind: max_length
    value: 200
    code: string_too_long
    provider: taskboard45-api
    consumers: [taskboard45-web]
```

Lengths count characters after trimming leading and trailing whitespace on both sides: a whitespace-only title breaks
`title-min`. A `title` that is not a string is answered `422` with type `string_type`. `due_date` must be `null`, absent or a
real calendar date written `YYYY-MM-DD` (`"tomorrow"`, `"2027-02-30"` and `"2027-01-15T10:00:00"` are `422` naming
`due_date`); the web UI cannot send a malformed date because it uses a date input, so this rule has no consumer.

### Errors

`service-python` provider:

```yaml
errors:
  status: 422
  body: {list: detail, field: loc, rule: type, message: msg}
  unlisted: {message: "The task could not be saved. Please try again."}
  shown: {taskboard45-web: fixed}
```

A `422` is FastAPI's native body: `detail` is a list of entries with `loc` (for example `["body", "title"]`), `type` (the rule
code above) and `msg`. The web UI maps an entry whose `loc` ends in `title` to its fixed text "Title must be 1 to 200
characters" at the title field (A5).

Storage failure is the one other listed error: `503` with exactly `{"detail": "Task storage unavailable"}` (A6). The web UI
treats it like any unlisted response.

Unlisted responses (any other status, a `422` not naming `title`, a body that is not JSON or not the documented shape, a
connection error or a timeout): on `GET /tasks` the start page shows "Tasks could not be loaded. Please try again later."
instead of the list; on `POST /tasks` the form shows "The task could not be saved. Please try again." and keeps the entered
values. The web UI logs the status and call through its logger; it never retries a `POST /tasks` by itself, so a create is
never sent twice.

### Timeouts

- Web UI to Task API, `GET /tasks`: 5 seconds per call, no retry; on timeout or connection error the page shows the load
  failure text.
- Web UI to Task API, `POST /tasks`: 5 seconds per call, no retry; on timeout or connection error the form shows the save
  failure text and keeps its values.
- Task API to Postgres: connect timeout 2 seconds, statement timeout 3 seconds, so the API answers `503` well inside the web
  UI's 5 seconds. A pooled connection that fails is dropped and the next request connects anew; once the database is back
  the next request succeeds without a restart.
- When Postgres is down the Task API keeps running and stays ready (`/health`, `/ready` answer `200`), so clients get the
  contract's `503` body rather than a gateway error.

### Contract rules

Copy: `contract/001-persistent-tasks-in-postgres-with-web-ui.json`, from plan `001-persistent-tasks-in-postgres-with-web-ui` at `ika100-demo/taskboard45-gitops@fef997e`. The repo's contract check reads it.

| Rule | Endpoint | Field | Kind | Value | Status | Code | Role |
|---|---|---|---|---|---|---|---|
| title-max | POST /tasks | title | max_length | 200 | 422 | string_too_long | consumer |
| title-min | POST /tasks | title | min_length | 1 | 422 | string_too_short | consumer |
| title-required | POST /tasks | title | required | True | 422 | missing | consumer |

Errors: status 422; body `detail[]` of objects with `loc`, `type`, `msg`; the message shown: the repo's own message at the field; responses the contract does not list: show "The task could not be saved. Please try again.".

### Provided by the system

The gitops part of this plan wires these for this repo; rely on them, do not ask for them again:

- env `API_URL=http://taskboard45-api`

### Notes for this repo

The browser never calls the Task API: the page is a Server Component that fetches the list server-side, and the form
submits through a Server Action (or a route handler of this app) that calls the API server-side. API_URL is set by the
gitops entry (http://taskboard45-api); document it in docs/env-vars.md. Replace the template's start page content.

## Stories

<!-- As a <persona>, I want <goal>, so that <benefit>. -->

## Acceptance criteria

- **AC-001.1** Given the Task API at `API_URL` answers `GET /tasks` with "Buy milk" (`due_date` `2027-01-15`) and then "Call Anna" (`due_date` `null`), when a person opens the start page `/`, then the page lists both tasks in that order, each with its title, "Buy milk" with `2027-01-15` and "Call Anna" with "No due date" (system AC-001.4)
- **AC-001.2** Given `GET /tasks` answers `200` with `[]`, when a person opens `/`, then the page shows "No tasks yet" and the create form with a title field and a date input for the due date (system AC-001.5)
- **AC-001.3** Given the start page, when a person enters the title "Water plants" and the due date 2027-02-01 and submits the form, then the web server sends `POST /tasks` `{"title": "Water plants", "due_date": "2027-02-01"}` to `API_URL` (an empty date input sends `"due_date": null`), and on `201` the returned task appears at the end of the list with `2027-02-01` without a page reload and both fields are emptied (system AC-001.6)
- **AC-001.4** Given a task was created through the form, when the person reloads `/`, then the task is still listed, because the list is read from `GET /tasks` on every request to `/` and never cached (system AC-001.6)
- **AC-001.5** Given the create form, when a person submits it with an empty or whitespace-only title or a title longer than 200 characters after trimming, then the form shows "Title must be 1 to 200 characters" at the title field, keeps the entered values and sends no request; when the Task API answers `422` naming `title`, the form shows the same message at the title field and keeps the values (system AC-001.7)
- **AC-001.6** Given `GET /tasks` cannot be reached, does not answer within 5 seconds, or answers anything but `200` with a JSON array, when a person opens `/`, then the page shows "Tasks could not be loaded. Please try again later." instead of the list, and the create form is still shown (system AC-001.8)
- **AC-001.7** Given `POST /tasks` cannot be reached, does not answer within 5 seconds, or answers anything but `201` or a `422` naming `title` (for example `503`), when a person submits the create form, then the form shows "The task could not be saved. Please try again.", keeps the entered values and adds nothing to the list (system AC-001.8)

## Non-goals

## Assumptions

<!-- Spec 149: decisions taken by default, approved with the spec. One bullet each: - **A1** <the decision> (other option: <…>; affects AC-…). A revised one is struck through (~~…~~), never deleted. -->

## Open questions

<!-- Only what may not be decided by default (spec 149): security or access, money, destroying or migrating data, or a request too ambiguous to build. Approval is refused while any is open. Strike answered ones (~~…~~) and fold the answer into the criteria. -->

<!-- Priority levels (spec 196) for the product-manager's PRIORITY line: P0 an outage, data loss, a security problem, or something that blocks all other work; P1 a normal bug or feature; the fallback when nothing signals urgency; P2 cosmetic, a convenience, or something with an easy workaround. A reason is "P<n>: <phrase>", one of: P0: outage, data loss, security problem, blocks all other work; P1: normal bug or feature; P2: cosmetic, convenience, easy workaround. -->

## Changelog

- 2026-12-13 created from the system plan, with its criteria (spec 147)
- 2026-12-13 approved
- 2026-12-13 building
- 2026-12-13 done
