import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TaskBoard } from "@/app/_components/task-board";
import type { CreateResult, Task } from "@/lib/tasks/types";

afterEach(cleanup);

const SAVE_MESSAGE = "The task could not be saved. Please try again.";
const TITLE_MESSAGE = "Title must be 1 to 200 characters";
const NEW_TASK: Task = { id: "9", title: "Water plants", due_date: "2027-02-01" };

function setup(createTask = vi.fn(), initialTasks: Task[] = [], loadFailed = false) {
  render(<TaskBoard initialTasks={initialTasks} loadFailed={loadFailed} createTask={createTask} />);
  return createTask;
}

function type(title: string, due = "") {
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: title } });
  if (due) fireEvent.change(screen.getByLabelText("Due date (optional)"), { target: { value: due } });
}

const add = () => fireEvent.click(screen.getByRole("button", { name: /Add task|Adding/ }));

describe("TaskBoard list rendering", () => {
  it("renders rows in order with a time element or 'No due date'", () => {
    setup(vi.fn(), [
      { id: "1", title: "Buy milk", due_date: "2027-01-15" },
      { id: "2", title: "Call Anna", due_date: null },
    ]);
    const items = screen.getAllByRole("listitem");
    expect(items.map((i) => i.textContent)).toEqual(["Buy milk2027-01-15", "Call AnnaNo due date"]);
    expect(items[0].querySelector("time")).toHaveAttribute("datetime", "2027-01-15");
  });

  it("shows the empty text only when the list is empty", () => {
    setup();
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("labels both sections by their headings", () => {
    setup();
    expect(screen.getByRole("region", { name: "New task" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "All tasks" })).toBeInTheDocument();
  });
});

describe("TaskBoard submit flow", () => {
  it("marks the title invalid and focuses it on a title error", async () => {
    setup();
    type("   ");
    add();
    const input = screen.getByLabelText("Title");
    await waitFor(() => expect(input).toHaveFocus());
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", "task-title-error");
    expect(screen.getByRole("alert")).toHaveTextContent(TITLE_MESSAGE);
  });

  it("sends the trimmed-free typed title and focuses the emptied title after a save", async () => {
    const createTask = setup(vi.fn().mockResolvedValue({ ok: true, task: NEW_TASK }));
    type("Water plants", "2027-02-01");
    add();
    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveFocus());
    expect(createTask).toHaveBeenCalledWith({ title: "Water plants", due_date: "2027-02-01" });
    expect(screen.getByRole("status")).toHaveTextContent("Task added: Water plants");
    expect(screen.getByLabelText("Title")).not.toHaveAttribute("aria-invalid");
  });

  it("treats a rejected createTask as a save error and keeps focus on the button", async () => {
    setup(vi.fn().mockRejectedValue(new Error("boom")));
    type("Water plants");
    screen.getByRole("button", { name: "Add task" }).focus();
    add();
    expect(await screen.findByText(SAVE_MESSAGE)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add task" })).toHaveFocus();
    expect(screen.getByLabelText("Title")).toHaveValue("Water plants");
  });

  it("maps a title result to the title message and removes old messages on retry", async () => {
    const createTask = vi
      .fn<(i: unknown) => Promise<CreateResult>>()
      .mockResolvedValueOnce({ ok: false, error: "save" })
      .mockResolvedValueOnce({ ok: false, error: "title" });
    setup(createTask);
    type("Water plants");
    add();
    expect(await screen.findByText(SAVE_MESSAGE)).toBeInTheDocument();
    add();
    expect(await screen.findByText(TITLE_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByText(SAVE_MESSAGE)).not.toBeInTheDocument();
  });

  it("ignores a second submit while one is in flight and shows Adding…", async () => {
    let resolve: (r: CreateResult) => void = () => {};
    const createTask = vi.fn(() => new Promise<CreateResult>((r) => (resolve = r)));
    setup(createTask);
    type("Water plants");
    add();
    const button = await screen.findByRole("button", { name: "Adding…" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    add();
    resolve({ ok: true, task: NEW_TASK });
    await screen.findByRole("button", { name: "Add task" });
    expect(createTask).toHaveBeenCalledTimes(1);
  });

  it("keeps the load error after a later save and announces the new task", async () => {
    setup(vi.fn().mockResolvedValue({ ok: true, task: NEW_TASK }), [], true);
    type("Water plants");
    add();
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Task added: Water plants"));
    expect(screen.getByText("Tasks could not be loaded. Please try again later.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});
