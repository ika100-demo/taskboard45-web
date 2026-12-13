export interface Task {
  id: string;
  title: string;
  due_date: string | null;
}
export interface NewTask {
  title: string;
  due_date: string | null;
}
export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
export type CreateResult =
  | { ok: true; task: Task }
  | { ok: false; error: "title" } // client check failed, or 422 naming title
  | { ok: false; error: "save" }; // anything else
export type CreateTask = (input: NewTask) => Promise<CreateResult>;

export function isTask(v: unknown): v is Task {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.id === "string" &&
    o.id !== "" &&
    typeof o.title === "string" &&
    (o.due_date === null || typeof o.due_date === "string")
  );
}
