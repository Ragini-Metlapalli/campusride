import type { ZodError } from "zod";

/** What is wrong with a form: one message for each field, for example { seats: "Choose 2 to 6 seats." }. */
export type Problems = Partial<Record<string, string>>;

export function problemsOf(error: ZodError): Problems {
  const problems: Problems = {};
  // The first message of a field is the one that helps most. What follows is often a consequence.
  for (const { path, message } of error.issues) problems[String(path[0] ?? "form")] ??= message;
  return problems;
}
