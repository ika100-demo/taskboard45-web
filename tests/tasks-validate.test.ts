import { describe, expect, it } from "vitest";
import { TITLE_MESSAGE, validateTask } from "@/lib/tasks/validate";

describe("validateTask", () => {
  it.each([
    ["empty", ""],
    ["whitespace only", "   \t "],
    ["201 characters", "a".repeat(201)],
    ["201 code points", "😀".repeat(201)],
  ])("rejects %s", (_n, title) => {
    expect(validateTask({ title })).toEqual({ title: TITLE_MESSAGE });
  });

  it.each([undefined, null, 5, {}])("rejects a non-string title %j", (title) => {
    expect(validateTask({ title })).toEqual({ title: TITLE_MESSAGE });
  });

  it("rejects a missing title", () => {
    expect(validateTask({})).toEqual({ title: TITLE_MESSAGE });
  });

  it.each([
    ["1 character", "a"],
    ["200 characters", "a".repeat(200)],
    ["200 code points", "😀".repeat(200)],
    ["200 padded with spaces", `  ${"a".repeat(200)}  `],
  ])("accepts %s", (_n, title) => {
    expect(validateTask({ title })).toEqual({});
  });
});
