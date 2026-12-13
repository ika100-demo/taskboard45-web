import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTaskAction } from "@/app/actions";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("API_URL", "http://api");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("createTaskAction", () => {
  it.each(["", "   ", "a".repeat(201)])("returns a title error without fetching for %j", async (title) => {
    expect(await createTaskAction({ title, due_date: null })).toEqual({ ok: false, error: "title" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("delegates a valid title to the API", async () => {
    const task = { id: "1", title: "Water plants", due_date: null };
    fetchMock.mockResolvedValue(new Response(JSON.stringify(task), { status: 201 }));
    expect(await createTaskAction({ title: " Water plants ", due_date: null })).toEqual({
      ok: true,
      task,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
