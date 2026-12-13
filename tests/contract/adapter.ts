// Project-owned: wires the task form to the contract check (tests/contract.test.ts, spec 110).
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { vi } from "vitest";

import { createTaskAction } from "@/app/actions";
import { TaskBoard } from "@/app/_components/task-board";
import type { ContractAdapter } from "@/lib/contract/engine";
import { validateTask } from "@/lib/tasks/validate";

export const adapter: ContractAdapter = {
  base: () => ({ title: "Water plants", due_date: null }),
  validate: (_endpoint, body) => validateTask(body),
  showResponse: async (_endpoint, response) => {
    const previousApiUrl = process.env.API_URL;
    process.env.API_URL = "http://taskboard45-api";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify(response.body), {
          status: response.status,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    try {
      render(createElement(TaskBoard, { initialTasks: [], loadFailed: false, createTask: createTaskAction }));
      fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Water plants" } });
      fireEvent.click(screen.getByRole("button", { name: "Add task" }));
      await screen.findByRole("alert");
      const title = document.getElementById("task-title-error")?.textContent ?? "";
      const form = document.getElementById("task-form-error")?.textContent ?? "";
      const fields: Record<string, string> = title ? { title } : {};
      return form ? { fields, form } : { fields };
    } finally {
      cleanup();
      vi.unstubAllGlobals();
      if (previousApiUrl === undefined) delete process.env.API_URL;
      else process.env.API_URL = previousApiUrl;
    }
  },
};
