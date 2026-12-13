"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { TaskList } from "@/app/_components/task-list";
import { TITLE_MESSAGE, validateTask } from "@/lib/tasks/validate";
import type { CreateResult, CreateTask, Task } from "@/lib/tasks/types";

const SAVE_MESSAGE = "The task could not be saved. Please try again.";

type FocusTarget = "title" | null;

export function TaskBoard({
  initialTasks,
  loadFailed,
  createTask,
}: {
  initialTasks: Task[];
  loadFailed: boolean;
  createTask: CreateTask;
}) {
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [titleError, setTitleError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const inFlight = useRef(false);
  const titleInput = useRef<HTMLInputElement>(null);
  const [focusRequest, setFocusRequest] = useState<{ target: FocusTarget; n: number }>({ target: null, n: 0 });

  // Focus moves after the state update has rendered, so it lands on the final DOM.
  useEffect(() => {
    if (focusRequest.target === "title") titleInput.current?.focus();
  }, [focusRequest]);

  function focusTitle() {
    setFocusRequest((r) => ({ target: "title", n: r.n + 1 }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;

    setTitleError(false);
    setSaveError(false);

    if (validateTask({ title }).title) {
      setTitleError(true);
      focusTitle();
      return;
    }

    inFlight.current = true;
    setBusy(true);
    let result: CreateResult;
    try {
      result = await createTask({ title, due_date: dueDate === "" ? null : dueDate });
    } catch {
      result = { ok: false, error: "save" };
    }
    inFlight.current = false;
    setBusy(false);

    if (result.ok) {
      setTasks((current) => [...current, result.task]);
      setTitle("");
      setDueDate("");
      setStatus(`Task added: ${result.task.title}`);
      focusTitle();
    } else if (result.error === "title") {
      setTitleError(true);
      focusTitle();
    } else {
      setSaveError(true);
    }
  }

  return (
    <>
      <section className="section" aria-labelledby="new-task-heading">
        <div className="section-head">
          <h2 className="section-title" id="new-task-heading">
            New task
          </h2>
        </div>
        <form className="panel" noValidate onSubmit={onSubmit}>
          <div className="field">
            <label className="field-label" htmlFor="task-title">
              Title
            </label>
            <input
              ref={titleInput}
              id="task-title"
              name="title"
              type="text"
              className="field-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-invalid={titleError ? "true" : undefined}
              aria-describedby={titleError ? "task-title-error" : undefined}
            />
            {titleError ? (
              <p className="field-message" id="task-title-error" role="alert">
                {TITLE_MESSAGE}
              </p>
            ) : null}
          </div>
          <div className="field">
            <label className="field-label" htmlFor="task-due-date">
              Due date (optional)
            </label>
            <input
              id="task-due-date"
              name="due_date"
              type="date"
              className="field-input"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
          {saveError ? (
            <p className="form-message" id="task-form-error" role="alert">
              {SAVE_MESSAGE}
            </p>
          ) : null}
          <div>
            <button type="submit" className="btn btn-primary" aria-disabled={busy ? "true" : undefined}>
              {busy ? "Adding…" : "Add task"}
            </button>
          </div>
          <p className="visually-hidden" id="task-status" role="status" aria-live="polite">
            {status}
          </p>
        </form>
      </section>

      <section className="section" aria-labelledby="all-tasks-heading">
        <div className="section-head">
          <h2 className="section-title" id="all-tasks-heading">
            All tasks
          </h2>
        </div>
        <div className="panel">
          <TaskList tasks={tasks} loadFailed={loadFailed} />
        </div>
      </section>
    </>
  );
}
