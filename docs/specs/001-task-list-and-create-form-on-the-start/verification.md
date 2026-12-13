# Verification — 001 Task list and create form on the start page

**Result:** pass
**Commit:** c3c1a69 · **Base:** b1a8e24 · **Trace:** 7/7 criteria named by tests (cycle 2)

| Criterion | Verdict | Tests | Implementation | Notes |
|---|---|---|---|---|
| AC-001.1 | met | `tests/task-page.test.tsx::AC-001.1 lists both tasks in API order with title and due date or 'No due date'` | `lib/tasks/api.ts:27-47`, `app/_components/task-list.tsx:13-27`, `app/page.tsx:9,17` | The order, both titles, `2027-01-15` and "No due date" are asserted on the real page with `fetch` stubbed. |
| AC-001.2 | met | `tests/task-page.test.tsx::AC-001.2 shows 'No tasks yet' and the create form when the list is empty`, `e2e/smoke-tasks.spec.ts::AC-001.2 ... @smoke` | `app/_components/task-list.tsx:10-12`, `app/_components/task-board.tsx:90-124` | The title field and `type="date"` are asserted. |
| AC-001.3 | met | `tests/task-board.test.tsx::AC-001.3 sends POST /tasks ...`, `::AC-001.3 sends due_date null ...`, `::AC-001.3 passes the typed values ...`, `e2e/smoke-tasks.spec.ts::AC-001.3 AC-001.4 ... @smoke @writes` | `lib/tasks/api.ts:64-81`, `app/_components/task-board.tsx:61,68-73`, `app/actions.ts:7-12` | Asserted: the exact URL and parsed body (an empty date sends `null`), the new last row with `2027-02-01`, and both fields emptied, all without a reload. |
| AC-001.4 | met | `tests/task-page.test.tsx::AC-001.4 reads GET /tasks from API_URL uncached on every render of the page`, `e2e/smoke-tasks.spec.ts::AC-001.3 AC-001.4 ...` | `app/page.tsx:6,9`, `lib/tasks/api.ts:32` | Asserted: `force-dynamic`, two renders make two GETs, `cache: "no-store"`. The smoke test reloads the page and finds the task. |
| AC-001.5 | met | `tests/task-board.test.tsx::AC-001.5 ...` (empty, whitespace-only, 201 chars, 200 and 201 chars with padding, 422 naming title), `e2e/task-board.spec.ts::AC-001.5 an empty title ...` | `lib/tasks/validate.ts:4-11`, `app/_components/task-board.tsx:51-55,74-76,103-110`, `lib/tasks/api.ts:49-62,82-90` | Asserted: the message, both values kept, no fetch and no `createTask` call, the list unchanged. "At the title field" is covered by `aria-invalid` in e2e and by `#task-title-error` in `tests/contract.test.ts`. |
| AC-001.6 | met | `tests/task-page.test.tsx::AC-001.6 shows the load error and still the form on %s` (connection error, timeout, 503, 500, non-array, non-JSON), `::AC-001.6 gives the call a timeout signal`, `tests/task-board.test.tsx::AC-001.6 ...`, `e2e/task-board.spec.ts::AC-001.6 ...` | `lib/tasks/api.ts:5,32-46`, `app/_components/task-list.tsx:7-9` | Fixed in cycle 2: `AbortSignal.timeout` is now expected to be called with `5000` (`tests/task-page.test.tsx:101,104`). The `TimeoutError` case then shows the load text with the form still present. Together these tests pin "within 5 seconds". |
| AC-001.7 | met | `tests/task-board.test.tsx::AC-001.7 shows the save message, keeps the values and the list on %s` (connection error, timeout, 503, 200, 422 on due_date), `::AC-001.7 does not send the POST a second time after a failure` | `lib/tasks/api.ts:5,74,82-97`, `app/_components/task-board.tsx:62-64,77-79,125-129` | Fixed in cycle 2: the POST path now has to call `AbortSignal.timeout(5000)` (`tests/task-board.test.tsx:191,200`). Also asserted: the message, both values kept, the list unchanged, exactly one POST. |

Minor point, not a failure: the tests check that `AbortSignal.timeout(5000)` is called and that `fetch` gets an `AbortSignal`. They do not check that `fetch` gets that same signal. In the code it is created inline in the `fetch` call (`lib/tasks/api.ts:32,74`). The spies are never restored, but they only watch the calls and let them through, so later tests are not affected.

## Non-goals

The spec lists no non-goals. No template-owned layout was changed: `SiteHeader`, `SiteFooter`, the skip link and `HydrationMarker` are untouched. `globals.css` only adds new classes and the `--danger` token. ✔

## Deviations from the plan

- `app/page.tsx:12-16` keeps the template's `<section className="hero" aria-labelledby="hero-title">` around `<h1>Tasks</h1>`, but design.md asks for a plain `h1` and ux.md says `.hero` is no longer used. Acceptable: cosmetic only, and the heading structure holds.
- `tests/task-page.test.tsx`, `tests/task-board.test.tsx`, `e2e/task-board.spec.ts` and `e2e/smoke-tasks.spec.ts` are in no task's `files`. They are the acceptance tests from the test phase. Acceptable.
- `tests/task-board-ui.test.tsx` is in no task's `files`. It holds t2's unit tests, because the acceptance tests already use the planned name. Acceptable.
- `contract/001-persistent-tasks-in-postgres-with-web-ui.json`, `docs/backlog.md` and `docs/specs/001-*/*.md` come from the spec, plan and index tooling. Acceptable.
- `e2e/smoke.spec.ts` (t3) largely duplicates `e2e/smoke-tasks.spec.ts`. Acceptable, but redundant.
- Cycle 2 (`c3c1a69`) changes only `tests/task-board.test.tsx`, `tests/task-page.test.tsx` and `tests/tasks-api.test.ts`, with added assertions only. No production code changed.
- Tasks t1 to t3 are all `done: true`. The files planned for deletion (`feature-card.tsx`, `icons.tsx`) are gone.

## Contract

Matches design.md: `lib/tasks/types.ts`, `lib/tasks/validate.ts` (`validateTask`, `TITLE_MESSAGE`), `lib/tasks/api.ts` (`API_TIMEOUT_MS = 5000`, `no-store`, timeout signal), `app/actions.ts` (validates before it delegates), and the DOM ids and `aria-*` in `app/_components/task-board.tsx`. Every ux.md state is present (empty, error, success, submitting, title error, save error). `API_URL` is documented in `docs/env-vars.md`. ✔

## Tightened acceptance tests

| File | Reason | Asserts the criterion as written |
|---|---|---|
| `tests/task-page.test.tsx` | AC-001.6: cycle 1 found the 5 s limit unpinned. The test now expects `AbortSignal.timeout` to be called with `5000`. | yes: with the `TimeoutError` case, it covers "does not answer within 5 seconds" |
| `tests/task-board.test.tsx` | AC-001.7: same reason, for the POST path. | yes |

## Mutation check (report only)

Skipped: no mutation check for shape web-nextjs yet.
