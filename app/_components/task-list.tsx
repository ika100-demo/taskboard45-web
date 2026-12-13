import type { Task } from "@/lib/tasks/types";

export const LOAD_ERROR_TEXT = "Tasks could not be loaded. Please try again later.";

/** Presentational list of tasks: exactly one of the load error, the empty text or the rows. */
export function TaskList({ tasks, loadFailed }: { tasks: Task[]; loadFailed: boolean }) {
  if (loadFailed) {
    return <p className="list-message">{LOAD_ERROR_TEXT}</p>;
  }
  if (tasks.length === 0) {
    return <p className="list-message">No tasks yet</p>;
  }
  return (
    <ul className="task-list">
      {tasks.map((task) => (
        <li key={task.id} className="task-row">
          <span className="task-title">{task.title}</span>
          {task.due_date ? (
            <time className="task-due" dateTime={task.due_date}>
              {task.due_date}
            </time>
          ) : (
            <span className="task-due task-due-none">No due date</span>
          )}
        </li>
      ))}
    </ul>
  );
}
