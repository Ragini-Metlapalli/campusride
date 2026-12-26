import { useEffect, useRef, useState } from "react";
import type { Problems } from "@/rules/problems";

/**
 * What is wrong with a form, with one message for each field. Showing it moves the focus to the first
 * wrong field. That brings the field into view, and a screen reader reads its message. "first" is what
 * is wrong from the start, for example because a link leads to a trip that is over.
 */
export function useProblems(first: Problems = {}) {
  const form = useRef<HTMLFormElement>(null);
  const [{ problems, shown }, setState] = useState({ problems: first, shown: Object.keys(first).length });

  useEffect(() => {
    if (shown > 0) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [shown]);

  return {
    form,
    problems,
    show: (problems: Problems) => setState((before) => ({ problems, shown: before.shown + 1 })),
    /** For a field that has just been changed. Its message may not be true any more. */
    clear: (field: string) => setState((before) => ({ ...before, problems: { ...before.problems, [field]: undefined } })),
  };
}
