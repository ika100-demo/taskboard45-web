import { expect, test } from "@playwright/test";

import { gotoHydrated } from "./hydration";

// Playwright runs the app without a Task API, so the page is in its load-error state here.

test("AC-001.6 the start page shows the load error and still the create form without a Task API", async ({ page }) => {
  await gotoHydrated(page, "/");
  await expect(page.getByRole("heading", { level: 1, name: "Tasks" })).toBeVisible();
  await expect(page.getByText("Tasks could not be loaded. Please try again later.")).toBeVisible();
  await expect(page.getByLabel("Title")).toBeVisible();
  await expect(page.getByLabel("Due date (optional)")).toBeVisible();
});

test("AC-001.5 an empty title shows the message at the title field without leaving the page", async ({ page }) => {
  await gotoHydrated(page, "/");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Title must be 1 to 200 characters")).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveAttribute("aria-invalid", "true");
});
