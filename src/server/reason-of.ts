/**
 * The innermost reason for an error, in one line for the log. A failed query carries all its
 * values with it, such as a session token or an email address, and those must not be logged.
 */
export function reasonOf(error: unknown): string {
  let innermost = error;
  while (innermost instanceof Error && innermost.cause) innermost = innermost.cause;

  const { code, message } = (innermost ?? {}) as { code?: string; message?: string };
  return [code, message].filter(Boolean).join(": ") || "unknown reason";
}
