import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomePage from "@/app/page";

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

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("HomePage", () => {
  it("owns the main landmark the skip link targets and keeps one h1 and ordered sections", async () => {
    fetchMock.mockResolvedValue(json([{ id: "1", title: "Buy milk", due_date: null }]));
    render(await HomePage());
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual(["Tasks"]);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["New task", "All tasks"]);
    expect(screen.getByText("Buy milk")).toBeInTheDocument();
  });

  it("shows the load error and still the form when the API fails", async () => {
    fetchMock.mockResolvedValue(json({}, 500));
    render(await HomePage());
    expect(screen.getByText("Tasks could not be loaded. Please try again later.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add task" })).toBeInTheDocument();
  });
});
