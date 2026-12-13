import { logger } from "@/lib/logger";
import { isTask } from "@/lib/tasks/types";
import type { CreateResult, ListResult, NewTask, Task } from "@/lib/tasks/types";

export const API_TIMEOUT_MS = 5000;

type Call = "GET /tasks" | "POST /tasks";

function tasksUrl(call: Call): string | null {
  const base = process.env.API_URL?.trim();
  if (!base) {
    logger.error("API_URL is not set", { call });
    return null;
  }
  return `${base.replace(/\/+$/, "")}/tasks`;
}

function fail(call: Call, fields: { status?: number; error?: string }): void {
  logger.warn("task api call failed", { call, ...fields });
}

function errorName(e: unknown): string {
  const name = (e as { name?: unknown } | null)?.name;
  return typeof name === "string" ? name : "unknown";
}

export async function listTasks(): Promise<ListResult> {
  const call: Call = "GET /tasks";
  const url = tasksUrl(call);
  if (!url) return { ok: false };
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(API_TIMEOUT_MS) });
    if (res.status !== 200) {
      fail(call, { status: res.status });
      return { ok: false };
    }
    const body: unknown = await res.json();
    if (!Array.isArray(body) || !body.every(isTask)) {
      fail(call, { status: res.status, error: "unexpected body" });
      return { ok: false };
    }
    return { ok: true, tasks: body as Task[] };
  } catch (e) {
    fail(call, { error: errorName(e) });
    return { ok: false };
  }
}

function namesTitle(loc: unknown): boolean {
  if (Array.isArray(loc)) return loc[loc.length - 1] === "title";
  if (typeof loc === "string") return loc.split(".").pop() === "title";
  return false;
}

function isTitleError(body: unknown): boolean {
  if (typeof body !== "object" || body === null) return false;
  const detail = (body as Record<string, unknown>).detail;
  if (!Array.isArray(detail)) return false;
  return detail.some(
    (d) => typeof d === "object" && d !== null && namesTitle((d as Record<string, unknown>).loc),
  );
}

export async function createTask(input: NewTask): Promise<CreateResult> {
  const call: Call = "POST /tasks";
  const url = tasksUrl(call);
  if (!url) return { ok: false, error: "save" };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: input.title, due_date: input.due_date }),
      cache: "no-store",
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
    if (res.status === 201) {
      const body: unknown = await res.json();
      if (isTask(body)) return { ok: true, task: body };
      fail(call, { status: res.status, error: "unexpected body" });
      return { ok: false, error: "save" };
    }
    if (res.status === 422) {
      let body: unknown = null;
      try {
        body = await res.json();
      } catch {
        body = null;
      }
      fail(call, { status: res.status });
      return { ok: false, error: isTitleError(body) ? "title" : "save" };
    }
    fail(call, { status: res.status });
    return { ok: false, error: "save" };
  } catch (e) {
    fail(call, { error: errorName(e) });
    return { ok: false, error: "save" };
  }
}
