import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import { gotoHydrated } from "./hydration";

test.skip(!process.env.SMOKE_BASE_URL, "SMOKE_BASE_URL not set");

test("AC-001.2 the start page shows the task list or 'No tasks yet', never the load error @smoke", async ({ page }) => {
  await gotoHydrated(page, "/");
  await expect(page.getByRole("heading", { level: 2, name: "All tasks" })).toBeVisible();
  await expect(page.getByText("Tasks could not be loaded. Please try again later.")).toHaveCount(0);
  const region = page.getByRole("region", { name: "All tasks" });
  await expect(region.getByText("No tasks yet").or(region.getByRole("list")).first()).toBeVisible();
});

test("AC-001.3 AC-001.4 a created task appears and is still listed after a reload @smoke @writes", async ({ page }) => {
  const title = `smoke-${randomUUID()}`;
  await gotoHydrated(page, "/");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Due date (optional)").fill("2027-02-01");
  await page.getByRole("button", { name: "Add task" }).click();
  const item = page.getByRole("listitem").filter({ hasText: title });
  await expect(item).toBeVisible();
  await expect(item).toHaveText(/2027-02-01/);
  await expect(page.getByLabel("Title")).toHaveValue("");

  await page.reload();
  await expect(item).toBeVisible();
  await expect(item).toHaveText(/2027-02-01/);
});
