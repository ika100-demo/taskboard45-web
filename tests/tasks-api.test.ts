import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTask, listTasks } from "@/lib/tasks/api";
import { logger } from "@/lib/logger";

const fetchMock = vi.fn();
const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));
const task = { id: "1", title: "Water plants", due_date: null };
const input = { title: "  Water plants ", due_date: null };

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("API_URL", "http://api///");
  vi.spyOn(logger, "warn").mockImplementation(() => {});
  vi.spyOn(logger, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("listTasks", () => {
  it("returns tasks in order and sends the exact request", async () => {
    const tasks = [task, { id: "2", title: "b", due_date: "2026-01-02" }];
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    fetchMock.mockReturnValue(json(200, tasks));
    expect(await listTasks()).toEqual({ ok: true, tasks });
    expect(timeoutSpy).toHaveBeenCalledWith(5000);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://api/tasks");
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.method).toBeUndefined();
  });

  it("accepts an empty list", async () => {
    fetchMock.mockReturnValue(json(200, []));
    expect(await listTasks()).toEqual({ ok: true, tasks: [] });
  });

  it.each([
    ["not an array", { tasks: [] }],
    ["bad element", [{ id: "", title: "x", due_date: null }]],
    ["bad due date", [{ id: "1", title: "x", due_date: 3 }]],
  ])("fails on %s", async (_n, body) => {
    fetchMock.mockReturnValue(json(200, body));
    expect(await listTasks()).toEqual({ ok: false });
    expect(logger.warn).toHaveBeenCalled();
  });

  it("fails on non-JSON", async () => {
    fetchMock.mockResolvedValue(new Response("<html>", { status: 200 }));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("fails on 503", async () => {
    fetchMock.mockReturnValue(json(503, { detail: "Task storage unavailable" }));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("fails on a timeout", async () => {
    fetchMock.mockRejectedValue(new DOMException("timed out", "AbortError"));
    expect(await listTasks()).toEqual({ ok: false });
    expect(logger.warn).toHaveBeenCalledWith("task api call failed", {
      call: "GET /tasks",
      error: "AbortError",
    });
  });

  it("fails without API_URL and does not fetch", async () => {
    vi.stubEnv("API_URL", "");
    expect(await listTasks()).toEqual({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith("API_URL is not set", { call: "GET /tasks" });
  });
});

describe("createTask", () => {
  it("posts the exact request and returns the task on 201", async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    fetchMock.mockReturnValue(json(201, task));
    expect(await createTask(input)).toEqual({ ok: true, task });
    expect(timeoutSpy).toHaveBeenCalledWith(5000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://api/tasks");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(init.body)).toEqual({ title: "  Water plants ", due_date: null });
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("sends a due date", async () => {
    fetchMock.mockReturnValue(json(201, { ...task, due_date: "2026-05-01" }));
    await createTask({ title: "a", due_date: "2026-05-01" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      title: "a",
      due_date: "2026-05-01",
    });
  });

  it("maps a 201 with a bad body to save", async () => {
    fetchMock.mockReturnValue(json(201, { nope: true }));
    expect(await createTask(input)).toEqual({ ok: false, error: "save" });
  });

  it("maps a 422 with an array loc on title to title", async () => {
    fetchMock.mockReturnValue(
      json(422, { detail: [{ loc: ["body", "title"], type: "x", msg: "m" }] }),
    );
    expect(await createTask(input)).toEqual({ ok: false, error: "title" });
  });

  it("maps a 422 with a string loc on title to title", async () => {
    fetchMock.mockReturnValue(json(422, { detail: [{ loc: "body.title", type: "x", msg: "m" }] }));
    expect(await createTask(input)).toEqual({ ok: false, error: "title" });
    fetchMock.mockReturnValue(json(422, { detail: [{ loc: "title", type: "x", msg: "m" }] }));
    expect(await createTask(input)).toEqual({ ok: false, error: "title" });
  });

  it.each([
    ["due_date", { detail: [{ loc: ["body", "due_date"], type: "x", msg: "m" }] }],
    ["a non-array detail", { detail: "boom" }],
    ["a null body", null],
  ])("maps a 422 on %s to save", async (_n, body) => {
    fetchMock.mockReturnValue(json(422, body));
    expect(await createTask(input)).toEqual({ ok: false, error: "save" });
  });

  it("maps a non-JSON 422 to save", async () => {
    fetchMock.mockResolvedValue(new Response("x", { status: 422 }));
    expect(await createTask(input)).toEqual({ ok: false, error: "save" });
  });

  it("maps 503 to save", async () => {
    fetchMock.mockReturnValue(json(503, { detail: "Task storage unavailable" }));
    expect(await createTask(input)).toEqual({ ok: false, error: "save" });
  });

  it("maps a timeout to save without retrying or logging the title", async () => {
    fetchMock.mockRejectedValue(new DOMException("timed out", "AbortError"));
    expect(await createTask(input)).toEqual({ ok: false, error: "save" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(vi.mocked(logger.warn).mock.calls)).not.toContain("Water");
  });

  it("maps an unset API_URL to save without fetching", async () => {
    vi.stubEnv("API_URL", "");
    expect(await createTask(input)).toEqual({ ok: false, error: "save" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
