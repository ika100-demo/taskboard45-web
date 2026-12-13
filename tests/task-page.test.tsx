import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomePage, * as pageModule from "@/app/page";

const LOAD_ERROR = "Tasks could not be loaded. Please try again later.";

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

async function renderPage() {
  render(await HomePage());
}

describe("start page list", () => {
  it("AC-001.1 lists both tasks in API order with title and due date or 'No due date'", async () => {
    fetchMock.mockResolvedValue(
      json([
        { id: "1", title: "Buy milk", due_date: "2027-01-15" },
        { id: "2", title: "Call Anna", due_date: null },
      ]),
    );
    await renderPage();

    const list = within(await screen.findByRole("region", { name: "All tasks" })).getByRole("list");
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Buy milk");
    expect(items[0]).toHaveTextContent("2027-01-15");
    expect(items[0]).not.toHaveTextContent("No due date");
    expect(items[1]).toHaveTextContent("Call Anna");
    expect(items[1]).toHaveTextContent("No due date");
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
  });

  it("AC-001.2 shows 'No tasks yet' and the create form when the list is empty", async () => {
    fetchMock.mockResolvedValue(json([]));
    await renderPage();

    expect(await screen.findByText("No tasks yet")).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
    expect(screen.getByLabelText("Due date (optional)")).toHaveAttribute("type", "date");
    expect(screen.getByRole("button", { name: "Add task" })).toBeInTheDocument();
  });

  it("AC-001.4 reads GET /tasks from API_URL uncached on every render of the page", async () => {
    fetchMock.mockImplementation(async () => json([]));
    expect(pageModule.dynamic).toBe("force-dynamic");

    await renderPage();
    cleanup();
    await renderPage();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const call of fetchMock.mock.calls) {
      expect(String(call[0])).toBe("http://taskboard45-api/tasks");
      const init = (call[1] ?? {}) as RequestInit;
      expect(init.method ?? "GET").toBe("GET");
      expect(init.cache).toBe("no-store");
    }
  });
});

describe("start page load failures", () => {
  const failures: Array<[string, () => void]> = [
    ["connection error", () => fetchMock.mockRejectedValue(new TypeError("fetch failed"))],
    ["timeout", () => fetchMock.mockRejectedValue(new DOMException("timed out", "TimeoutError"))],
    ["status 503", () => fetchMock.mockResolvedValue(json({ detail: "Task storage unavailable" }, 503))],
    ["status 500", () => fetchMock.mockResolvedValue(json([], 500))],
    ["non-array body", () => fetchMock.mockResolvedValue(json({ tasks: [] }))],
    ["body that is not JSON", () => fetchMock.mockResolvedValue(new Response("<html>", { status: 200 }))],
  ];

  it.each(failures)("AC-001.6 shows the load error and still the form on %s", async (_name, arrange) => {
    arrange();
    await renderPage();

    expect(await screen.findByText(LOAD_ERROR)).toBeInTheDocument();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
    expect(screen.getByLabelText("Due date (optional)")).toBeInTheDocument();
  });

  it("AC-001.6 gives the call a timeout signal", async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    fetchMock.mockResolvedValue(json([]));
    await renderPage();
    expect(timeoutSpy).toHaveBeenCalledWith(5000);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
});
