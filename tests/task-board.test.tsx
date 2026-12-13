import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTaskAction } from "@/app/actions";
import { TaskBoard } from "@/app/_components/task-board";

const TITLE_MESSAGE = "Title must be 1 to 200 characters";
const SAVE_MESSAGE = "The task could not be saved. Please try again.";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  process.env.API_URL = "http://taskboard45-api";
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete process.env.API_URL;
});

function fill(title: string, due = "") {
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: title } });
  if (due) fireEvent.change(screen.getByLabelText("Due date (optional)"), { target: { value: due } });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Add task" }));
}

function board(createTask = createTaskAction, initialTasks = [{ id: "1", title: "Buy milk", due_date: "2027-01-15" }]) {
  render(<TaskBoard initialTasks={initialTasks} loadFailed={false} createTask={createTask} />);
}

function postCalls() {
  return fetchMock.mock.calls.filter((c) => ((c[1] ?? {}) as RequestInit).method === "POST");
}

describe("create form", () => {
  it("AC-001.3 sends POST /tasks with title and due_date, appends the task and empties both fields", async () => {
    fetchMock.mockResolvedValue(json({ id: "9", title: "Water plants", due_date: "2027-02-01" }, 201));
    board();

    fill("Water plants", "2027-02-01");
    submit();

    const list = screen.getByRole("list");
    await waitFor(() => expect(within(list).getAllByRole("listitem")).toHaveLength(2));
    const items = within(list).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Buy milk");
    expect(items[1]).toHaveTextContent("Water plants");
    expect(items[1]).toHaveTextContent("2027-02-01");
    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue(""));
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("");

    expect(postCalls()).toHaveLength(1);
    const [url, init] = postCalls()[0] as [string, RequestInit];
    expect(String(url)).toBe("http://taskboard45-api/tasks");
    expect(JSON.parse(String(init.body))).toEqual({ title: "Water plants", due_date: "2027-02-01" });
  });

  it("AC-001.3 sends due_date null when the date input is empty", async () => {
    fetchMock.mockResolvedValue(json({ id: "9", title: "Water plants", due_date: null }, 201));
    board();

    fill("Water plants");
    submit();

    await waitFor(() => expect(postCalls()).toHaveLength(1));
    const init = postCalls()[0][1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({ title: "Water plants", due_date: null });
    expect(await screen.findByText("No due date")).toBeInTheDocument();
  });

  it("AC-001.3 passes the typed values to the createTask prop", async () => {
    const createTask = vi.fn().mockResolvedValue({ ok: true, task: { id: "9", title: "Water plants", due_date: "2027-02-01" } });
    board(createTask);

    fill("Water plants", "2027-02-01");
    submit();

    await waitFor(() => expect(createTask).toHaveBeenCalledTimes(1));
    expect(createTask).toHaveBeenCalledWith({ title: "Water plants", due_date: "2027-02-01" });
  });

  it.each([
    ["empty", ""],
    ["whitespace-only", "   "],
    ["longer than 200 characters", "x".repeat(201)],
  ])("AC-001.5 shows the title message, keeps the values and sends no request for a %s title", async (_n, title) => {
    const createTask = vi.fn();
    board(createTask);

    fill(title, "2027-02-01");
    submit();

    const message = await screen.findByText(TITLE_MESSAGE);
    expect(message).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue(title);
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2027-02-01");
    expect(createTask).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("AC-001.5 accepts a title of exactly 200 characters", async () => {
    const title = "x".repeat(200);
    fetchMock.mockResolvedValue(json({ id: "9", title, due_date: null }, 201));
    board();

    fill(title);
    submit();

    await waitFor(() => expect(postCalls()).toHaveLength(1));
    expect(screen.queryByText(TITLE_MESSAGE)).not.toBeInTheDocument();
  });

  it("AC-001.5 accepts a 200 character title padded with whitespace", async () => {
    const title = "x".repeat(200);
    fetchMock.mockResolvedValue(json({ id: "9", title, due_date: null }, 201));
    board();

    fill(`  ${title}  `);
    submit();

    await waitFor(() => expect(postCalls()).toHaveLength(1));
    expect(screen.queryByText(TITLE_MESSAGE)).not.toBeInTheDocument();
  });

  it("AC-001.5 rejects a 201 character title padded with whitespace", async () => {
    const createTask = vi.fn();
    board(createTask);

    fill(`  ${"x".repeat(201)}  `);
    submit();

    expect(await screen.findByText(TITLE_MESSAGE)).toBeInTheDocument();
    expect(createTask).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.5 shows the same message at the title field when the API answers 422 naming title", async () => {
    fetchMock.mockResolvedValue(
      json({ detail: [{ loc: ["body", "title"], type: "string_too_short", msg: "String should have at least 1 character" }] }, 422),
    );
    board();

    fill("Water plants", "2027-02-01");
    submit();

    expect(await screen.findByText(TITLE_MESSAGE)).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Water plants");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2027-02-01");
    expect(screen.queryByText(SAVE_MESSAGE)).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  const saveFailures: Array<[string, () => void]> = [
    ["connection error", () => fetchMock.mockRejectedValue(new TypeError("fetch failed"))],
    ["timeout", () => fetchMock.mockRejectedValue(new DOMException("timed out", "TimeoutError"))],
    ["status 503", () => fetchMock.mockResolvedValue(json({ detail: "Task storage unavailable" }, 503))],
    ["status 200 instead of 201", () => fetchMock.mockResolvedValue(json({ id: "9", title: "Water plants", due_date: null }, 200))],
    [
      "422 not naming title",
      () => fetchMock.mockResolvedValue(json({ detail: [{ loc: ["body", "due_date"], type: "date_parsing", msg: "bad" }] }, 422)),
    ],
  ];

  it.each(saveFailures)("AC-001.7 shows the save message, keeps the values and the list on %s", async (_n, arrange) => {
    arrange();
    board();

    fill("Water plants", "2027-02-01");
    submit();

    expect(await screen.findByText(SAVE_MESSAGE)).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Water plants");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2027-02-01");
    expect(screen.queryByText(TITLE_MESSAGE)).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(postCalls()).toHaveLength(1);
  });

  it("AC-001.7 does not send the POST a second time after a failure", async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    fetchMock.mockResolvedValue(json({ detail: "Task storage unavailable" }, 503));
    board();

    fill("Water plants");
    submit();

    await screen.findByText(SAVE_MESSAGE);
    expect(postCalls()).toHaveLength(1);
    expect(timeoutSpy).toHaveBeenCalledWith(5000);
    const init = postCalls()[0][1] as RequestInit;
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("AC-001.6 shows the load error instead of the list and keeps the form when loadFailed", async () => {
    render(<TaskBoard initialTasks={[]} loadFailed={true} createTask={vi.fn()} />);

    expect(await screen.findByText("Tasks could not be loaded. Please try again later.")).toBeInTheDocument();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
  });
});
