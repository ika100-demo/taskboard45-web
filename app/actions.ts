"use server";

import { createTask } from "@/lib/tasks/api";
import type { CreateResult, NewTask } from "@/lib/tasks/types";
import { validateTask } from "@/lib/tasks/validate";

export async function createTaskAction(input: NewTask): Promise<CreateResult> {
  if (Object.keys(validateTask({ title: input?.title })).length > 0) {
    return { ok: false, error: "title" };
  }
  return createTask(input);
}
