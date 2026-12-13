export const TITLE_MESSAGE = "Title must be 1 to 200 characters";

/** Returns {} when the title is valid, else { title: TITLE_MESSAGE }. Length counts code points after trim. */
export function validateTask(body: Record<string, unknown>): Record<string, string> {
  const title = body.title;
  if (typeof title === "string") {
    const length = [...title.trim()].length;
    if (length >= 1 && length <= 200) return {};
  }
  return { title: TITLE_MESSAGE };
}
